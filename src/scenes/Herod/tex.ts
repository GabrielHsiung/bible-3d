/**
 * 程序貼圖：希律式琢邊方石（石塊四周鑿一圈平邊、中間微凸）、外院的彩色鋪石、灰泥、希臘文警告石碑。
 * 全部用 canvas 在執行時產生；每張貼圖對應世界座標 4 m（見 Jerusalem/builders.ts 的 UV）。
 */
import * as THREE from 'three'

const N = 512
const cache = new Map<string, unknown>()

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function canvas(n = N) {
  const c = document.createElement('canvas')
  c.width = n
  c.height = n
  return c
}

/** 由高度圖算法線貼圖（可重複） */
function normalFrom(h: Float32Array, n: number, strength: number) {
  const c = canvas(n)
  const g = c.getContext('2d')!
  const img = g.createImageData(n, n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const l = h[y * n + ((x - 1 + n) % n)]
      const r = h[y * n + ((x + 1) % n)]
      const u = h[((y - 1 + n) % n) * n + x]
      const d = h[((y + 1) % n) * n + x]
      const nx = (l - r) * strength
      const ny = (d - u) * strength
      const len = Math.hypot(nx, ny, 1)
      const k = (y * n + x) * 4
      img.data[k] = (nx / len) * 127 + 128
      img.data[k + 1] = (ny / len) * 127 + 128
      img.data[k + 2] = (1 / len) * 127 + 128
      img.data[k + 3] = 255
    }
  g.putImageData(img, 0, 0)
  return c
}

function tex(c: HTMLCanvasElement, srgb: boolean) {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

function grain(r: () => number, n: number) {
  // 簡單的多層值噪聲（石面的細紋）
  const out = new Float32Array(n * n)
  for (const [cell, amp] of [
    [64, 0.5],
    [16, 0.3],
    [4, 0.2],
  ] as const) {
    const m = n / cell
    const grid = new Float32Array((m + 1) * (m + 1)).map(() => r())
    for (let i = 0; i <= m; i++) grid[m * (m + 1) + i] = grid[i] // 環繞
    for (let j = 0; j <= m; j++) grid[j * (m + 1) + m] = grid[j * (m + 1)]
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const gx = x / cell
        const gy = y / cell
        const ix = Math.floor(gx)
        const iy = Math.floor(gy)
        const fx = gx - ix
        const fy = gy - iy
        const a = grid[iy * (m + 1) + ix]
        const b = grid[iy * (m + 1) + ix + 1]
        const c = grid[(iy + 1) * (m + 1) + ix]
        const d = grid[(iy + 1) * (m + 1) + ix + 1]
        const ux = fx * fx * (3 - 2 * fx)
        const uy = fy * fy * (3 - 2 * fy)
        out[y * n + x] += (a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy) * amp
      }
  }
  return out
}

export interface Maps {
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
}

/**
 * 方石：4 m 見方的貼圖裡 4 層石塊（每層 1 m），長 1.3–4 m 交錯；
 * 四周 8 cm 寬、2 cm 深的琢邊（考古所見的希律式琢邊石）。
 */
export function ashlarMaps(kind: 'wall' | 'fine' = 'wall'): Maps {
  const key = 'ashlar' + kind
  if (cache.has(key)) return cache.get(key) as Maps
  const r = rng(kind === 'wall' ? 11 : 23)
  const px = N / 4 // 每公尺幾個像素
  const h = new Float32Array(N * N)
  const col = canvas()
  const g = col.getContext('2d')!
  const img = g.createImageData(N, N)
  const gr = grain(r, N)
  const courses = kind === 'wall' ? 4 : 8
  const ch = N / courses
  const margin = kind === 'wall' ? 0.09 * px : 0.03 * px
  const blockId = new Int32Array(N * N)
  const tones: number[][] = []
  for (let c = 0; c < courses; c++) {
    // 這一層的石塊長度（像素），總和剛好一圈
    const lens: number[] = []
    let left = N
    while (left > 0) {
      let L = Math.round((kind === 'wall' ? 1.3 + r() * 2.7 : 0.6 + r() * 0.9) * px)
      if (left - L < 0.9 * px) L = left
      lens.push(L)
      left -= L
    }
    let x0 = Math.floor(r() * N)
    for (const L of lens) {
      const id = tones.length
      const warm = r()
      const k = kind === 'wall' ? 1 : 0.4 // 殿用的細石：顏色差異小
      tones.push([0.9 + (warm * 0.08 + r() * 0.04 - 0.06) * k, 0.84 + (warm * 0.06 + r() * 0.04 - 0.05) * k, 0.72 + (r() * 0.06 - 0.03) * k, r()])
      for (let y = c * ch; y < (c + 1) * ch; y++)
        for (let k = 0; k < L; k++) {
          const x = (x0 + k) % N
          const i = y * N + x
          blockId[i] = id
          // 距離石塊邊緣
          const dx = Math.min(k, L - 1 - k)
          const dy = Math.min(y - c * ch, (c + 1) * ch - 1 - y)
          const d = Math.min(dx, dy)
          const joint = d < 1.2 ? 1 : 0
          const inMargin = d < margin
          const boss = inMargin ? 0 : Math.min(1, (d - margin) / (0.06 * px))
          h[i] = joint ? -1 : inMargin ? -0.35 + gr[i] * 0.05 : boss * 0.25 + gr[i] * (kind === 'wall' ? 0.55 : 0.25)
        }
      x0 = (x0 + L) % N
    }
  }
  const rough = canvas()
  const rg = rough.getContext('2d')!
  const rimg = rg.createImageData(N, N)
  for (let i = 0; i < N * N; i++) {
    const t = tones[blockId[i]]
    const v = (kind === 'wall' ? 0.88 + gr[i] * 0.22 : 0.95 + gr[i] * 0.08) + (h[i] < -0.9 ? (kind === 'wall' ? -0.35 : -0.18) : h[i] < -0.2 ? 0.04 : 0)
    // 少數石塊帶一點鐵鏽色或灰色
    const rust = t[3] > 0.86 ? 0.06 : 0
    img.data[i * 4] = Math.min(255, (t[0] + rust) * v * 255)
    img.data[i * 4 + 1] = Math.min(255, t[1] * v * 255)
    img.data[i * 4 + 2] = Math.min(255, (t[2] - rust) * v * 255)
    img.data[i * 4 + 3] = 255
    const rv = h[i] < -0.2 ? 0.95 : 0.78 + gr[i] * 0.15
    rimg.data[i * 4] = rimg.data[i * 4 + 1] = rimg.data[i * 4 + 2] = rv * 255
    rimg.data[i * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0)
  rg.putImageData(rimg, 0, 0)
  const out = { map: tex(col, true), normalMap: tex(normalFrom(h, N, kind === 'wall' ? 2.2 : 1.6), false), roughnessMap: tex(rough, false) }
  cache.set(key, out)
  return out
}

/** 外院鋪石（約瑟夫：「用各色的石頭鋪成」）：0.8–2 m 的石板 */
export function pavingMaps(): Maps {
  const key = 'paving'
  if (cache.has(key)) return cache.get(key) as Maps
  const r = rng(77)
  const px = N / 4
  const h = new Float32Array(N * N)
  const gr = grain(r, N)
  const col = canvas()
  const g = col.getContext('2d')!
  const img = g.createImageData(N, N)
  const PAL = [
    [0.86, 0.8, 0.68],
    [0.83, 0.77, 0.66],
    [0.82, 0.73, 0.62],
    [0.8, 0.77, 0.7],
    [0.88, 0.83, 0.74],
  ]
  const rows = 4
  const rh = N / rows
  const tone = new Float32Array(N * N * 3)
  for (let c = 0; c < rows; c++) {
    let x0 = Math.floor(r() * N)
    let left = N
    while (left > 0) {
      let L = Math.round((0.8 + r() * 1.2) * px)
      if (left - L < 0.6 * px) L = left
      const p = PAL[Math.floor(r() * PAL.length)]
      const k0 = 0.95 + r() * 0.06
      for (let y = c * rh; y < (c + 1) * rh; y++)
        for (let k = 0; k < L; k++) {
          const x = (x0 + k) % N
          const i = y * N + x
          const d = Math.min(k, L - 1 - k, y - c * rh, (c + 1) * rh - 1 - y)
          h[i] = d < 1.5 ? -1 : gr[i] * 0.3 + Math.min(1, d / 6) * 0.1
          tone[i * 3] = p[0] * k0
          tone[i * 3 + 1] = p[1] * k0
          tone[i * 3 + 2] = p[2] * k0
        }
      x0 = (x0 + L) % N
      left -= L
    }
  }
  const rough = canvas()
  const rg = rough.getContext('2d')!
  const rimg = rg.createImageData(N, N)
  for (let i = 0; i < N * N; i++) {
    const v = (0.88 + gr[i] * 0.18) * (h[i] < -0.9 ? 0.62 : 1)
    img.data[i * 4] = tone[i * 3] * v * 255
    img.data[i * 4 + 1] = tone[i * 3 + 1] * v * 255
    img.data[i * 4 + 2] = tone[i * 3 + 2] * v * 255
    img.data[i * 4 + 3] = 255
    // 常被踩的石面比較光滑
    const rv = h[i] < -0.9 ? 1 : 0.8 + gr[i] * 0.18
    rimg.data[i * 4] = rimg.data[i * 4 + 1] = rimg.data[i * 4 + 2] = rv * 255
    rimg.data[i * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0)
  rg.putImageData(rimg, 0, 0)
  const out = { map: tex(col, true), normalMap: tex(normalFrom(h, N, 1.4), false), roughnessMap: tex(rough, false) }
  cache.set(key, out)
  return out
}

/** 灰泥牆（民房）：大片斑駁 */
export function plasterMaps(): Maps {
  const key = 'plaster'
  if (cache.has(key)) return cache.get(key) as Maps
  const r = rng(5)
  const n = 256
  const gr = grain(r, n)
  const col = canvas(n)
  const g = col.getContext('2d')!
  const img = g.createImageData(n, n)
  const h = new Float32Array(n * n)
  for (let i = 0; i < n * n; i++) {
    const v = 0.8 + gr[i] * 0.3
    h[i] = gr[i]
    img.data[i * 4] = 236 * v
    img.data[i * 4 + 1] = 222 * v
    img.data[i * 4 + 2] = 196 * v
    img.data[i * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0)
  const rough = canvas(n)
  rough.getContext('2d')!.fillStyle = '#e8e8e8'
  rough.getContext('2d')!.fillRect(0, 0, n, n)
  const out = { map: tex(col, true), normalMap: tex(normalFrom(h, n, 1.2), false), roughnessMap: tex(rough, false) }
  cache.set(key, out)
  return out
}

/**
 * 祭壇的石頭（米多特 3:4）：沒有被鐵器碰過的整塊田石（不規則、圓鈍的邊），外面刷了石灰。
 * 每張貼圖 4 m 見方，約 6 × 6 塊石頭（每塊約 0.7 m）；石灰在凸面厚、在石縫裡積成較暗的線，
 * 有些地方石灰剝落露出灰褐色的石頭。
 */
export function fieldstoneMaps(): Maps {
  const key = 'fieldstone'
  if (cache.has(key)) return cache.get(key) as Maps
  const r = rng(17)
  const n = 512
  const cells = 6
  const cs = n / cells
  const pts: [number, number, number][] = []
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push([(i + 0.15 + r() * 0.7) * cs, (j + 0.15 + r() * 0.7) * cs, r()])
  const gr = grain(r, n)
  const h = new Float32Array(n * n)
  const col = canvas(n)
  const g = col.getContext('2d')!
  const img = g.createImageData(n, n)
  const rough = canvas(n)
  const rg = rough.getContext('2d')!
  const rimg = rg.createImageData(n, n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const ci = Math.floor(x / cs)
      const cj = Math.floor(y / cs)
      let d1 = 1e9
      let d2 = 1e9
      let id = 0
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          const ii = (ci + di + cells) % cells
          const jj = (cj + dj + cells) % cells
          const q = pts[jj * cells + ii]
          // 環繞：把鄰格的點平移到這一側
          const px = q[0] + (ci + di - ii) * cs
          const py = q[1] + (cj + dj - jj) * cs
          // 稍微壓扁成橫躺的石頭
          const dd = Math.hypot((x - px) * 0.85, (y - py) * 1.15)
          if (dd < d1) {
            d2 = d1
            d1 = dd
            id = jj * cells + ii
          } else if (dd < d2) d2 = dd
        }
      const edge = d2 - d1
      const k = y * n + x
      // 圓鈍的石頭：離石縫越遠越高（飽和），加上石面的起伏
      const dome = Math.min(1, edge / 22)
      const bulge = dome * dome * (3 - 2 * dome)
      const sv = pts[id][2]
      h[k] = bulge * (0.75 + sv * 0.25) + gr[k] * 0.35
      // 石灰：大部分覆蓋；凸出又被磨到的地方偶爾剝落
      const peel = gr[k] > 0.78 && bulge > 0.7 && sv > 0.45 ? Math.min(1, (gr[k] - 0.78) * 9) : 0
      const joint = 1 - bulge
      // 石灰把石縫填得很滿，只留下淺淺的陰影線
      const jl = joint * joint
      let R = 246 - jl * 22 - (1 - gr[k]) * 12
      let G = 240 - jl * 25 - (1 - gr[k]) * 13
      let B = 226 - jl * 30 - (1 - gr[k]) * 15
      // 露出的石頭：灰褐色的石灰岩
      R = R * (1 - peel) + (168 + sv * 30) * peel
      G = G * (1 - peel) + (156 + sv * 26) * peel
      B = B * (1 - peel) + (136 + sv * 20) * peel
      img.data[k * 4] = R
      img.data[k * 4 + 1] = G
      img.data[k * 4 + 2] = B
      img.data[k * 4 + 3] = 255
      const ro = 225 + joint * 25 - peel * 20
      rimg.data[k * 4] = rimg.data[k * 4 + 1] = rimg.data[k * 4 + 2] = ro
      rimg.data[k * 4 + 3] = 255
    }
  g.putImageData(img, 0, 0)
  rg.putImageData(rimg, 0, 0)
  const out = { map: tex(col, true), normalMap: tex(normalFrom(h, n, 2.2), false), roughnessMap: tex(rough, false) }
  cache.set(key, out)
  return out
}

/**
 * 警告石碑上的希臘文（1871 年 Clermont-Ganneau 發現，今藏伊斯坦堡考古博物館；7 行大寫字母）。
 */
export const WARNING_GREEK = [
  'ΜΗΘΕΝΑ ΑΛΛΟΓΕΝΗ ΕΙΣΠΟ',
  'ΡΕΥΕΣΘΑΙ ΕΝΤΟΣ ΤΟΥ ΠΕ',
  'ΡΙ ΤΟ ΙΕΡΟΝ ΤΡΥΦΑΚΤΟΥ ΚΑΙ',
  'ΠΕΡΙΒΟΛΟΥ ΟΣ Δ ΑΝ ΛΗ',
  'ΦΘΗ ΕΑΥΤΩΙ ΑΙΤΙΟΣ ΕΣ',
  'ΤΑΙ ΔΙΑ ΤΟ ΕΞΑΚΟΛΟΥ',
  'ΘΕΙΝ ΘΑΝΑΤΟΝ',
]

export function inscriptionTex() {
  const key = 'inscr'
  if (cache.has(key)) return cache.get(key) as THREE.Texture
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 384
  const g = c.getContext('2d')!
  g.fillStyle = '#e9dfc9'
  g.fillRect(0, 0, 512, 384)
  const r = rng(3)
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = `rgba(${120 + r() * 60},${100 + r() * 50},${80 + r() * 40},${r() * 0.15})`
    g.fillRect(r() * 512, r() * 384, 1 + r() * 4, 1 + r() * 4)
  }
  g.fillStyle = 'rgba(60,40,25,0.85)'
  g.font = 'bold 34px "Times New Roman", serif'
  g.textBaseline = 'top'
  WARNING_GREEK.forEach((l, i) => g.fillText(l, 22, 26 + i * 48, 468))
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  cache.set(key, t)
  return t
}
