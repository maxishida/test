// Gera os ícones PNG do PWA no build (sem binário no repositório).
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}
function png(size, maskable) {
  const raw = Buffer.alloc(size * (size * 3 + 1))
  const cx = size / 2
  const R = size * (maskable ? 0.3 : 0.36)
  const rings = [
    [1.0, [255, 45, 149]],
    [0.78, [124, 58, 237]],
    [0.56, [255, 214, 0]],
  ]
  for (let y = 0; y < size; y++) {
    const row = y * (size * 3 + 1)
    raw[row] = 0
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - cx, y - cx)
      let rgb = [10, 4, 16]
      for (const [k, col] of rings) if (Math.abs(d - R * k) < size * 0.022) rgb = col
      if (d < R * 0.16) rgb = [255, 45, 149]
      const i = row + 1 + x * 3
      raw[i] = rgb[0]
      raw[i + 1] = rgb[1]
      raw[i + 2] = rgb[2]
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
mkdirSync(new URL('../public/icons/', import.meta.url), { recursive: true })
const out = (name, size, maskable = false) =>
  writeFileSync(new URL(`../public/icons/${name}`, import.meta.url), png(size, maskable))
out('icon-192.png', 192)
out('icon-512.png', 512)
out('icon-maskable-512.png', 512, true)
out('apple-touch-icon.png', 180)
console.log('icons generated')
