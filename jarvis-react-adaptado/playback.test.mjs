import test from 'node:test'
import assert from 'node:assert/strict'
import {playSpeech} from './src/jarvis/playback.ts'

function fixture() {
  const nodes = []
  const ctx = {state:'running',currentTime:1, destination:{},
    createBuffer:(_,size,rate)=>({duration:size/rate,getChannelData:()=>new Float32Array(size)}),
    createBufferSource() {
      const node = {connect(){},disconnect(){},start(at){this.startAt=at},stop(){this.stopped=true}}
      nodes.push(node)
      return node
    }}
  let send, end
  const stream = new ReadableStream({start(c){
    send = line => c.enqueue(new TextEncoder().encode(line))
    end = () => c.close()
  }})
  return {ctx,nodes,stream,send,end}
}
const audio = '{"type":"audio","pcm":"AQD//w=="}\n'
const done = '{"type":"done","samples":4}\n'
test('starts before done, joins fragmented frames and waits for playback',async()=>{
  const {ctx,nodes,stream,send,end} = fixture()
  let resolve
  const start = new Promise(r=>resolve=r)
  const work = playSpeech(ctx,stream,new AbortController().signal,resolve)
  send(audio.slice(0,5))
  send(audio.slice(5))
  await start
  assert.equal(nodes.length,1)
  send(audio+done)
  end()
  await new Promise(r=>setImmediate(r))
  assert.equal(nodes[1].startAt,1+2/24000)
  for(const n of nodes) n.onended()
  await work
})
test('interruption stops scheduled nodes and rejects stale frames',async()=>{
  const {ctx,nodes,stream,send,end} = fixture()
  const controller = new AbortController()
  const work = playSpeech(ctx,stream,controller.signal,()=>controller.abort())
  send(audio+audio+done)
  end()
  await assert.rejects(work,{name:'AbortError'})
  assert.equal(nodes.length,1)
  assert(nodes[0].stopped)
})
test('rejects truncated streams',async()=>{
  const {ctx,nodes,stream,send,end}=fixture()
  const work=playSpeech(ctx,stream,new AbortController().signal,()=>{})
  send(audio)
  end()
  await assert.rejects(work,/incompleto/)
  assert(nodes[0].stopped)
})

test('abort finishes even when the audio device stops delivering onended', async()=>{
  const {ctx,nodes,stream,send,end}=fixture()
  const controller=new AbortController()
  const work=playSpeech(ctx,stream,controller.signal,()=>{})
  send(audio+audio+done)
  end()
  await new Promise(r=>setImmediate(r))
  controller.abort()
  await assert.rejects(work,{name:'AbortError'})
  assert(nodes.every(n=>n.stopped))
})

test('cancel releases a stalled PCM reader before any audio arrives', async()=>{
  const {ctx,stream}=fixture()
  const ctrl=new AbortController()
  const playing=playSpeech(ctx,stream,ctrl.signal,()=>assert.fail('unexpected audio'))
  ctrl.abort()
  await assert.rejects(playing,{name:'AbortError'})
  assert.equal(stream.locked,false)
})
