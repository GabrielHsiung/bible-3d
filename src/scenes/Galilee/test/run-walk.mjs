// 自動可走性測試的執行器：用 vite 把 walk.ts 打包成 Node 可跑的檔案，再執行。
// 用法（在專案根目錄）：node src/scenes/Galilee/test/run-walk.mjs
import { build } from 'vite'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import os from 'node:os'

const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(os.tmpdir(), 'galilee-walk')
await build({
  configFile: false,
  logLevel: 'warn',
  ssr: { noExternal: true },
  build: { ssr: path.join(here, 'walk.ts'), outDir: out, emptyOutDir: true, rollupOptions: { output: { entryFileNames: 'walk.mjs' } } },
})
const RAPIER = (await import('@dimforge/rapier3d-compat')).default
await RAPIER.init()
const { runWalk, checkSurfaces } = await import(pathToFileURL(path.join(out, 'walk.mjs')).href)
const res = runWalk(RAPIER)
let fail = 0
for (const r of res) {
  if (!r.ok) fail++
  console.log(`${r.ok ? '✔' : '✘'} ${r.name}  ${r.time}s  終點 (${r.end.join(', ')})${r.note ? '  ' + r.note : ''}`)
}
console.log('\n畫面與碰撞高度差（碰撞 − 畫面，公尺）：')
for (const r of checkSurfaces(RAPIER)) console.log(`  ${r.over15cm ? '△' : '✔'} ${r.name}：取樣 ${r.n}，最大差 ${r.maxDiff}，超過 15 cm 的點 ${r.over15cm}${r.worst ? '，最差處 (' + r.worst.join(', ') + ')' : ''}`)
console.log(fail ? `\n${fail} 段失敗` : '\n全部通過')
process.exit(fail ? 1 : 0)
