import {test} from 'node:test'
import assert from 'node:assert/strict'
import {segments} from './segments.mjs'

test('protects the notebook limit while preserving UTF-16 characters',()=>{
  for (const text of ['x'.repeat(499)+'😀'+'a'.repeat(499), 'ola. '.repeat(200).trim(), 'x'.repeat(1000)]) {
    const parts=segments(text)
    assert(parts.every(x=>x.length>0 && x.length<=500 && x.isWellFormed()))
    assert.equal(parts.join('').replaceAll(' ',''), text.replaceAll(' ',''))
  }
})
