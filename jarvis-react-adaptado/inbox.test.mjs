import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { generateKeyPairSync, sign, randomUUID } from 'node:crypto'
import { test } from 'node:test'
import assert from 'node:assert/strict'

test('fila autenticada, isolamento, replay e resposta idempotente',async t=>{
  const {publicKey,privateKey}=generateKeyPairSync('ed25519')

  const password=randomUUID()
  const app=spawn(process.execPath,['server.mjs'],{cwd:new URL('.',import.meta.url),env:{
    DASHBOARD_PASSWORD:password,PORT:'0',
    CAJU_INBOX_PUBLIC:publicKey.export({format:'der',type:'spki'}).toString('base64')
  }})
  t.after(()=>app.kill())
  const port=Number((await once(app.stdout,'data'))[0].toString().trim().split(' ').at(-1))
  const call=(path,options)=>fetch('http://127.0.0.1:'+port+'/api/caju/'+path,options)
  const request=(body='',offset=0)=>{
    const method=body?'POST':'GET', time=String(Math.floor(Date.now()/1000)+offset), nonce=randomUUID()
    const raw=['CAJU-PWA-1',time,nonce,method,'/api/caju/'+(body?'responses':'messages'),body].join('\n')
    return {method,body:body||undefined,headers:{'x-caju-time':time,'x-caju-nonce':nonce,
      'x-caju-signature':sign(null,Buffer.from(raw),privateKey).toString('base64')}}
  }
  const auth={authorization:'Basic '+Buffer.from('max:'+password).toString('base64')}
  assert.equal((await call('messages')).status,401)
  const enqueue=async text=>(await (await call('messages',{method:'POST',headers:auth,body:JSON.stringify({text})})).json()).message.id
  const first=await enqueue('Olá'),second=await enqueue('Segundo')
  const signal=await (await call('signal')).json()
  assert.deepEqual(Object.keys(signal),['revision'])
  assert.ok(signal.revision)
  const get=request()
  assert.equal((await (await call('messages',get)).json()).messages.length,2)
  assert.equal((await call('messages',get)).status,401)
  assert.equal((await call('messages',request('',-150))).status,401)
  const reply=JSON.stringify({respondeA:first,text:'Recebi sua mensagem.'})
  assert.equal((await call('responses',{...request(reply),body:reply+' '})).status,403)
  assert.equal((await call('responses',request(reply))).status,201)
  assert.equal((await call('responses',request(reply))).status,200)
  const pending=await (await call('messages',request())).json()
  assert.deepEqual(pending.messages.map(m=>m.id),[second])
  assert.equal(pending.responses.length,0)
  assert.equal((await call('responses',request(JSON.stringify({respondeA:second,text:'OK'})))).status,201)
  assert.equal((await (await call('signal')).json()).revision,null)
  assert.equal((await (await call('messages',{headers:auth})).json()).responses.length,2)
})
