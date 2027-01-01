import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

test('health distinguishes valid authentication from GPU readiness and never forwards credentials',async t=>{
  const key=randomUUID()
  process.env.VOICE_STUDIO_URL='https://gateway.invalid'
  process.env.VOICE_STUDIO_KEY=key
  const {status}=await import('./studio.mjs')
  let response
  const request=t.mock.method(globalThis,'fetch',async()=>response)
  response=new Response('',{status:401})
  assert.equal((await status()).detail,'login 401')
  response=Response.json({connected:false,jarvis:false})
  const cold=await status()
  assert.equal(cold.authenticated,true)
  assert.equal(cold.jarvis,false)
  assert.equal(cold.detail,'GPU offline')
  const ready={connected:true,device:'cuda',source:'kaggle',jarvis:true,voice:'Jarvis PT - teste 5s',profile_id:'da278cfe'}
  response=Response.json({...ready,profile_id:'other'})
  assert.equal((await status()).jarvis,false)
  response=Response.json({...ready,private:key})
  const hot=await status()
  assert.equal(hot.jarvis,true)
  assert(!JSON.stringify(hot).includes(key))
  assert(request.mock.calls.every(c=>c.arguments[1].redirect==='error' &&
    c.arguments[1].headers.Authorization==='Bearer '+key))
})

test('retry a 502 probe, stream incrementally and post only once',async t=>{
  process.env.VOICE_STUDIO_URL='https://gateway.invalid'
  process.env.VOICE_STUDIO_KEY=randomUUID()
  const {relay}=await import('./studio.mjs')
  const {PassThrough}=await import('node:stream')
  const ready={connected:true,device:'cuda',source:'kaggle',jarvis:true,voice:'Jarvis PT - teste 5s',profile_id:'da278cfe'}
  let probes=0, posts=0
  const res=new PassThrough()
  res.writeHead=()=>{}
  let received=''
  res.on('data',data=>received+=data)
  let finish
  const first='{"type":"audio","pcm":"AQD//w=="}\n'
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(url.endsWith('/status')) return ++probes===1 ? new Response('',{status:502}) : Response.json(ready)
    posts++
    assert.deepEqual(JSON.parse(opts.body),{text:'teste',profile_id:'da278cfe',language:'pt'})
    return new Response(new ReadableStream({start(c){
      c.enqueue(Buffer.from(first))
      finish=()=>{c.enqueue(Buffer.from('{"type":"done","samples":2}\n')); c.close()}
    }}),{headers:{'Content-Type':'application/x-ndjson','X-Voice-Profile':'da278cfe'}})
  })
  const chunk=new Promise(resolve=>res.once('data',resolve))
  const work=relay(res,'teste',true)
  await Promise.race([chunk,work])
  assert.equal(received,first)
  finish()
  await work
  assert.equal(probes,2)
  ready.device='cpu'
  await assert.rejects(relay(new PassThrough(),'teste',true),/perfil/)
  assert.equal(posts,1)
})
