import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {generateKeyPairSync,sign,randomUUID} from 'node:crypto'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import WebSocket from 'ws'

test('VoiceStudio handshake, wrong key rejection and single-job PCM playback',async t=>{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519')
 const pass=randomUUID()
 const app=spawn(process.execPath,['server.mjs'],{cwd:new URL('.',import.meta.url),env:{
   DASHBOARD_PASSWORD:pass, PORT:'0',
   JARVIS_WORKER_PUBLIC:publicKey.export({format:'der',type:'spki'}).subarray(-32).toString('hex')
 }})
 t.after(()=>app.kill())
 const port=Number((await once(app.stdout,'data'))[0].toString().trim().split(' ').at(-1))
 const headers={authorization:'Basic '+Buffer.from('max:'+pass).toString('base64')}
 const origin='http://127.0.0.1:'+port
 const connect=async key=>{
   const ws=new WebSocket('ws://127.0.0.1:'+port+'/_studio/worker')
   const [challenge]=await once(ws,'message')
   assert.match(challenge.toString(),/^VoiceStudio session /)
   ws.send(sign(null,challenge,key).toString('hex'))
   return ws
 }
 const bad=await connect(generateKeyPairSync('ed25519').privateKey)
 await once(bad,'close')
 const good=await connect(privateKey)
 t.after(()=>good.terminate())
 assert.equal((await once(good,'message'))[0].toString(),'ready')
 const status=await (await fetch(origin+'/api/voice/status',{headers})).json()
 assert.equal(status.jarvis,true)
 let id
 good.on('message',buf=>{
   const p=JSON.parse(buf)
   if (p.path) {assert.equal(p.path,'/ws/tts');id=p.id;return}
   assert.equal(id,p.id)
   assert.equal(JSON.parse(p.data).voice,'da278cfe')
   const frame=e=>good.send(JSON.stringify({id,data:JSON.stringify(e)}))
   frame({type:'ready'})
   frame({type:'start',engine:'omnivoice',sample_rate:24000,channels:1,format:'pcm16'})
   good.send(JSON.stringify({id,audio:Buffer.alloc(9600,2).toString('base64')}))
   frame({type:'done',samples:4800,sample_rate:24000})
   good.send(JSON.stringify({id,close:true}))
 })
 const res=await fetch(origin+'/api/voice',{headers,method:'POST',body:JSON.stringify({text:'teste'})})
 const wav=Buffer.from(await res.arrayBuffer())
 assert.equal(res.status,200)
 assert.equal(wav.length,9644)
 assert.equal(wav.readUInt32LE(24),24000)
})
