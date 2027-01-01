import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {generateKeyPairSync,sign,randomUUID} from 'node:crypto'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as pause} from 'node:timers/promises'

test('GPU polling requires the pinned key, consumes a request once and returns its PCM',async t=>{
  const {privateKey,publicKey}=generateKeyPairSync('ed25519')
  const pass=randomUUID()
  const app=spawn(process.execPath,['server.mjs'],{cwd:new URL('.',import.meta.url),env:{
    DASHBOARD_PASSWORD:pass, PORT:'0',
    JARVIS_WORKER_PUBLIC:publicKey.export({format:'der',type:'spki'}).subarray(-32).toString('hex')
  }})
  t.after(()=>app.kill())
  const port=Number((await once(app.stdout,'data'))[0].toString().trim().split(' ').at(-1))
  const origin='http://127.0.0.1:'+port,path='/api/gpu/voice'
  const auth={authorization:'Basic '+Buffer.from('max:'+pass).toString('base64')}
  const make=(msg,key=privateKey)=>{
    const body=JSON.stringify({profile:'da278cfe',name:'Jarvis PT - teste 5s',...msg})
    const time=String(Math.floor(Date.now()/1000)),nonce=randomUUID()
    const raw=['JARVIS-GPU-1',time,nonce,'POST',path,body].join('\n')
    return {method:'POST',body,headers:{'x-caju-time':time,'x-caju-nonce':nonce,
      'x-caju-signature':sign(null,Buffer.from(raw),key).toString('base64')}}
  }
  const call=req=>fetch(origin+path,req)
  const poll={op:'poll',ready:true,device:'cuda'}
  assert.equal((await call(make(poll,generateKeyPairSync('ed25519').privateKey))).status,403)
  assert.equal((await call(make({...poll,profile:'other'}))).status,409)
  const request=make(poll)
  assert.equal((await call(request)).status,200)
  assert.equal((await call(request)).status,403)
  assert.equal((await fetch(origin+'/api/voice/status')).status,401)
  assert.equal((await (await fetch(origin+'/api/voice/status',{headers:auth})).json()).device,'cuda')
  const response=fetch(origin+'/api/voice',{method:'POST',headers:auth,body:JSON.stringify({text:'Teste'})})
  let job
  for(let i=0;i<30&&!job;i++){
    await pause(15)
    job=(await (await call(make(poll))).json()).job
  }
  assert.equal(job.text,'Teste')
  assert.equal((await (await call(make(poll))).json()).job,null)
  const pcm=Buffer.alloc(7200,1)
  const result={op:'result',id:job.id,done:true,pcm:pcm.toString('base64'),rate:24000}
  assert.equal((await call(make({...result,id:'wrong'}))).status,409)
  assert.equal((await call(make(result))).status,200)
  assert.equal((await call(make(result))).status,409)
  const wav=Buffer.from(await (await response).arrayBuffer())
  assert.equal(wav.toString('ascii',0,4),'RIFF')
  assert.deepEqual(wav.subarray(44),pcm)
  // The V15 polling implementation rejects any job longer than 500 characters.
  const sentence = 'a'.repeat(480)+'. '+'b'.repeat(468)
  const playback=fetch(origin+'/api/voice',{method:'POST',
    headers:{...auth,accept:'application/x-ndjson'},body:JSON.stringify({text:sentence})})
  for (const [index,phrase] of sentence.split(' ').entries()){
    let segment
    for (let i=0; i<30 && !segment; i++){
      await pause(12)
      segment=(await (await call(make(poll))).json()).job
    }
    assert.equal(segment.text,phrase)
    const next={...result,id:segment.id,pcm:Buffer.alloc(7200,index+1).toString('base64')}
    assert.equal((await call(make(next))).status,200)
  }
  const stream=await playback
  const frames=(await stream.text()).trim().split('\n').map(line=>JSON.parse(line))
  assert.equal(frames.length,3)
  assert.equal(Buffer.from(frames[0].pcm,'base64')[0],1)
  assert.equal(Buffer.from(frames[1].pcm,'base64')[0],2)
  assert.deepEqual(frames[2],{type:'done',samples:7200})
  // A stopped listener cannot take down the signed polling notebook.
  const ctrl=new AbortController()
  const interrupted=fetch(origin+'/api/voice',{method:'POST',signal:ctrl.signal,
    headers:auth,body:JSON.stringify({text:'Pare'})})
  let cancelled
  for(let i=0;i<30&&!cancelled;i++){
    await pause(12)
    cancelled=(await (await call(make(poll))).json()).job
  }
  assert.equal(cancelled.text,'Pare')
  ctrl.abort()
  await assert.rejects(interrupted,{name:'AbortError'})
  await pause(40)
  const late=await call(make({...result,id:cancelled.id}))
  assert.equal(late.status,200)
  assert.deepEqual(await late.json(),{discarded:true})
  assert.equal((await call(make({...result,id:cancelled.id}))).status,409)
  assert.equal((await call(make({op:'offline'}))).status,200)
})
