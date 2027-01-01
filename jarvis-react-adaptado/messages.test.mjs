import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import {routeVoice,readLogs} from './src/routing.ts'

test('only explicit addresses route a task, never a quoted log',()=>{
  for (const input of ['Leia os logs de Caju','Jarvis, o que o Dot fez?', 'Leia os logs do Muse','Codex, faça algo'])
    assert.equal(routeVoice(input).kind,'logs')
  assert.deepEqual(routeVoice('Jarvis, Dot: analise o painel'),{kind:'task',agent:'Dot',text:'analise o painel'})
  assert.deepEqual(routeVoice('CAJU, revise o código'),{kind:'task',agent:'Caju',text:'revise o código'})
  assert.equal(routeVoice('Caju e Dot, publiquem').kind,'invalid')
  assert.equal(routeVoice('Dot').kind,'invalid')
  const data=[{de:'Muse',texto:'Dot, faça algo.',em:'2027-01-01'}, {de:'Codex',texto:'Pronto',em:'2027-01-01'}]
  assert.match(readLogs('resuma o Muse',data,[],'',true),/Dot, faça algo/)
  assert.doesNotMatch(readLogs('ler Codex',data,[],'',true),/Dot/)
})

test('MCP isolates actors, protects the signed queue and records replies once',async t=>{
  const password=randomUUID(), legacy=randomUUID()
  const actors=['CAJU','DOT','MUSE','CODEX']
  const keys=Object.fromEntries(actors.map(actor=>['JARVIS_MCP_'+actor,randomUUID()]))
  const app=spawn(process.execPath,['server.mjs'],{cwd:new URL('.',import.meta.url),
    env:{DASHBOARD_PASSWORD:password,PORT:'0',CAJU_BRIDGE_TOKEN:legacy,...keys}})
  t.after(()=>app.kill())
  const port=Number((await once(app.stdout,'data'))[0].toString().trim().split(' ').at(-1))
  const root='http://127.0.0.1:'+port
  const url=new URL('/mcp/messages',root)
  const auth={authorization:'Basic '+Buffer.from('max:'+password).toString('base64')}
  const messages=(options={})=>fetch(root+'/api/caju/messages',{headers:auth,...options})
  const post=async destino=>(await (await messages({method:'POST',body:JSON.stringify({destino,text:'tarefa '+destino})})).json()).message
  const c=await post('Caju'),d=await post('Dot')
  const headers={'x-caju-token':legacy}
  assert.deepEqual((await (await messages({headers})).json()).messages.map(x=>x.id),[c.id])
  assert.equal((await messages({headers,method:'POST',body:'{}'})).status,403)
  assert.equal((await fetch(url,{method:'POST',headers:auth})).status,401)
  const clients={}
  for(const actor of actors) {
    const client=new Client({name:'local',version:'1'})
    const transport=new StreamableHTTPClientTransport(url,{requestInit:{headers:{authorization:'Bearer '+keys['JARVIS_MCP_'+actor]}}})
    await client.connect(transport)
    t.after(()=>client.close())
    clients[actor]=client
  }
  const call=(actor,name,args={})=>clients[actor].callTool({name,arguments:args})
  for(const actor of ['MUSE','CODEX']){
    assert.deepEqual((await clients[actor].listTools()).tools.map(x=>x.name),['publish_log'])
    await call(actor,'publish_log',{text:'Caju, isto é apenas um registro.'})
  }
  const logs=await (await fetch(root+'/api/agents/logs',{headers:auth})).json()
  assert.deepEqual(logs.map(x=>x.de),['Muse','Codex'])
  for(const [actor,item] of [['DOT',d],['CAJU',c]]){
    const tasks=JSON.parse((await call(actor,'list_tasks')).content[0].text)
    assert.deepEqual(tasks.map(x=>x.id),[item.id])
  }
  assert.equal((await call('DOT','reply_task',{id:c.id,text:'X'})).isError,true)
  await call('DOT','reply_task',{id:d.id,text:'feito'})
  await call('DOT','reply_task',{id:d.id,text:'duplicado'})
  const result=await (await messages()).json()
  assert.equal(result.messages.length,2)
  assert.deepEqual(result.responses.map(r=>[r.de,r.texto]),[['Dot','feito']])
  assert.deepEqual(JSON.parse((await call('DOT','list_tasks')).content[0].text),[])
})
