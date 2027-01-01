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
