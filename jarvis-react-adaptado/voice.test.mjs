import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { sign, generateKeyPairSync, randomUUID } from 'node:crypto'

const src = readFileSync(new URL('./server.mjs', import.meta.url), 'utf8')
function fixture(mode) {
  let logins=0, streams=0, checks=0
  const mock = async (path, opts) => {
    assert(opts.signal)
    if(path.endsWith('challenge')) return Response.json({challenge:'abc'})
    if(path.endsWith('/agent')) return new Response(null,{headers:{'set-cookie':'__Host-studio='+(++logins)}})
    if(path.endsWith('/mcp/')){
      const {method,id}=JSON.parse(opts.body)
      if(method.startsWith('notifications/')){
        assert.equal(id,undefined)
        return new Response(null,{status:202})
      }
      if(method==='initialize')return Response.json({id,result:{}})
      checks++
      if(mode==='expired' && checks===1)return new Response(null,{status:401})
      const profile={name:'fixture',id:'123'}
      const list=mode==='missing'?[]:mode==='duplicate'?[profile,profile]:[profile]
      const result={structuredContent:list,content:[{text:JSON.stringify(list)}],isError:mode==='error'}
      return new Response('data: '+JSON.stringify({id,result})+'\n\ndata: {}\n')
    }
    assert(path.endsWith('/stream/tts'))
    streams++
    if(mode==='denied')return new Response(null,{status:403})
    return new Response(new ReadableStream({start(c){
      for(const part of ['{"type":"au','dio","pcm":"AAA="}\n',mode==='partial'?'':'{"type":"done"}'])
        c.enqueue(new TextEncoder().encode(part))
      c.close()
    }}))
  }
  const api=Function('fetch','keyPair','sign','randomUUID',
    "const STUDIO='',VOICE_NAME='fixture',VOICE_ID='123';\n"+
    src.slice(src.indexOf('let studioSession'),src.indexOf('const json = (res'))+
    '\nreturn {voiceStatus,jarvisSpeak}')(mock,generateKeyPairSync('ed25519'),sign,randomUUID)
  return {...api,counts:()=>[logins,checks,streams]}
}
for(const mode of ['success','expired','missing','duplicate','error','partial','denied','concurrent']){
  test(mode,async()=>{
    const f=fixture(mode)
    if(mode==='concurrent'){
      const list=await Promise.all([f.voiceStatus(),f.voiceStatus()])
      assert(list.every(s=>s.jarvis))
      assert.deepEqual(f.counts(),[1,1,0])
    }else if(['success','expired'].includes(mode)){
      assert.equal((await f.jarvisSpeak('teste')).length,46)
      assert.deepEqual(f.counts(),mode==='expired'?[2,2,1]:[1,1,1])
    }else{
      await assert.rejects(f.jarvisSpeak('teste'))
      assert.equal(f.counts()[2],['partial','denied'].includes(mode)?1:0)
    }
  })
}
test('deadline remains active after fetch resolves', async()=>{
  const request=Function('fetch', "const STUDIO='';"+
    src.slice(src.indexOf('async function studioFetch'),src.indexOf('let checking'))+
    ';return studioFetch')((_,{signal})=>new Response(new ReadableStream({
      start(c){signal.addEventListener('abort',()=>c.error(signal.reason))}
    })))
  const timer=setTimeout(()=>{},500)
  try {
    const res=await request('/slow',{timeoutMs:25})
    await assert.rejects(res.text(),{name:'TimeoutError'})
  } finally {clearTimeout(timer)}
})