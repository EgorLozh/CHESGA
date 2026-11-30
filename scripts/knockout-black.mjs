import fs from 'node:fs'
import path from 'node:path'
import { PNG } from 'pngjs'

const roots = [
  path.resolve('assets/White Pieces'),
  path.resolve('assets/Black Pieces'),
  path.resolve('public/assets/White Pieces'),
  path.resolve('public/assets/Black Pieces'),
]

/** Near-black / dark-gray RGB threshold (inclusive). Sprites use ~19,19,19. */
const THRESHOLD = 40

function processFile(file) {
  const buf = fs.readFileSync(file)
  const png = PNG.sync.read(buf)
  let knocked = 0
  for (let i = 0; i < png.data.length; i += 4) {
    const r = png.data[i]
    const g = png.data[i + 1]
    const b = png.data[i + 2]
    if (r <= THRESHOLD && g <= THRESHOLD && b <= THRESHOLD) {
      png.data[i + 3] = 0
      knocked++
    }
  }
  fs.writeFileSync(file, PNG.sync.write(png))
  console.log(path.basename(file), 'cleared', knocked, 'px')
}

for (const dir of roots) {
  if (!fs.existsSync(dir)) continue
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.png')) continue
    processFile(path.join(dir, name))
  }
}
