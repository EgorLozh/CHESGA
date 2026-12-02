import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const root = process.cwd()
const require = createRequire(pathToFileURL(path.join(root, 'package.json')).href)
const { PNG } = require('pngjs')

const file = process.argv[2]
if (!file) {
  console.error('Usage: node inspect-sheet.mjs <sheet.png>')
  process.exit(1)
}

const png = PNG.sync.read(fs.readFileSync(file))
let opaque = 0
let nearBlackOpaque = 0
for (let i = 0; i < png.data.length; i += 4) {
  if (png.data[i + 3] <= 10) continue
  opaque++
  if (png.data[i] < 12 && png.data[i + 1] < 12 && png.data[i + 2] < 12) nearBlackOpaque++
}

console.log('file', file)
console.log('size', png.width, 'x', png.height)
console.log('opaque', opaque, 'nearBlackOpaque', nearBlackOpaque)

const candidates = []
for (const cell of [32, 48, 64, 96, 100, 128]) {
  if (png.width % cell === 0 && png.height % cell === 0) {
    candidates.push(cell)
  }
}

function inkAt(cell, col, row) {
  let ink = 0
  const x0 = col * cell
  const y0 = row * cell
  for (let y = y0; y < y0 + cell; y++) {
    for (let x = x0; x < x0 + cell; x++) {
      const i = (y * png.width + x) * 4
      const a = png.data[i + 3]
      if (a > 10 && (png.data[i] > 20 || png.data[i + 1] > 20 || png.data[i + 2] > 20)) ink++
    }
  }
  return ink
}

function brightest(cell, col, row) {
  let best = null
  const x0 = col * cell
  const y0 = row * cell
  for (let y = y0; y < y0 + cell; y += 2) {
    for (let x = x0; x < x0 + cell; x += 2) {
      const i = (y * png.width + x) * 4
      if (png.data[i + 3] < 20) continue
      const s = png.data[i] + png.data[i + 1] + png.data[i + 2]
      if (!best || s > best.s) best = { s, r: png.data[i], g: png.data[i + 1], b: png.data[i + 2] }
    }
  }
  return best
}

const cell = candidates.includes(64) ? 64 : candidates[candidates.length - 1]
if (!cell) {
  console.log('no even cell size in 32..128')
  process.exit(0)
}

const cols = png.width / cell
const rows = png.height / cell
console.log('cell', cell, 'cols', cols, 'rows', rows, 'candidates', candidates.join(','))

const row0 = Array.from({ length: cols }, (_, col) => inkAt(cell, col, 0))
const drawn = row0.filter((n) => n > 8).length
console.log('drawnFrames', drawn, 'inkRow1', row0.join(','))

const sampleCol = row0.indexOf(Math.max(...row0))
for (let row = 0; row < rows; row++) {
  const color = brightest(cell, Math.max(0, sampleCol), row)
  const rgb = color ? `${color.r},${color.g},${color.b}` : 'empty'
  console.log('row', row + 1, 'index', row, 'rgb', rgb)
}
