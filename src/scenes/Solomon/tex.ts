/**
 * 所羅門聖殿的程序貼圖（canvas 繪製，不載入外部檔案）。
 * - 鑿好的石頭（王上 5:17「又大又寶貴的石頭」、6:7 在石場鑿好）：有琢邊（drafted margin）與粗面凸塊（腓尼基石工常見）
 * - 鋪石地（王下 16:17）
 * - 抹灰的泥磚牆（俄斐勒的房屋）
 * - 雕刻的香柏木板：基路伯、棕樹、初開的花、野瓜（王上 6:18、29），雕刻處貼金（6:35）；至聖所全貼精金（6:20）
 */
import * as THREE from 'three'

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d', { willReadFrequently: true })!] as const
}
function rnd(seed: number) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}
function tex(c: HTMLCanvasElement, srgb: boolean, repeat = 1) {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat, repeat)
  t.anisotropy = 8
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}
/** 高度圖 → 法線圖（Sobel） */
function normalFrom(h: HTMLCanvasElement, strength: number) {
  const w = h.width
  const H = h.height
  const src = h.getContext('2d')!.getImageData(0, 0, w, H).data
  const [c, ctx] = canvas(w, H)
  const out = ctx.createImageData(w, H)
  const at = (x: number, y: number) => src[(((y + H) % H) * w + ((x + w) % w)) * 4] / 255
  for (let y = 0; y < H; y++)
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength
      const l = Math.hypot(dx, dy, 1)
      const i = (y * w + x) * 4
      out.data[i] = (-dx / l) * 127 + 128
      out.data[i + 1] = (dy / l) * 127 + 128
      out.data[i + 2] = (1 / l) * 127 + 128
      out.data[i + 3] = 255
    }
  ctx.putImageData(out, 0, 0)
  return c
}
/** 細顆粒雜訊 */
function grain(ctx: CanvasRenderingContext2D, w: number, h: number, amt: number, seed: number) {
  const r = rnd(seed)
  const d = ctx.getImageData(0, 0, w, h)
  for (let i = 0; i < d.data.length; i += 4) {
    const n = (r() - 0.5) * amt
    d.data[i] += n
    d.data[i + 1] += n
    d.data[i + 2] += n
  }
  ctx.putImageData(d, 0, 0)
}

export interface Maps {
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
  metalnessMap?: THREE.Texture
}

/** 鑿成的石頭：一張貼圖 = 4 m × 4 m（GB 的世界 UV），四層、每層 1 m */
export function ashlarMaps(): Maps {
  const S = 512
  const px = S / 4
  const [cc, c] = canvas(S, S)
  const [hc, h] = canvas(S, S)
  const [rc, r] = canvas(S, S)
  const R = rnd(11)
  c.fillStyle = '#9b8f7a'
  c.fillRect(0, 0, S, S)
  h.fillStyle = '#000'
  h.fillRect(0, 0, S, S)
  r.fillStyle = '#e8e8e8'
  r.fillRect(0, 0, S, S)
  for (let row = 0; row < 4; row++) {
    let x = -R() * px
    while (x < S) {
      const len = (1.3 + R() * 1.2) * px
      const y0 = row * px
      const tone = 196 + R() * 30
      const warm = R() * 10
      const m = 3
      // 石塊（含琢邊）
      c.fillStyle = `rgb(${tone + warm},${tone - 4},${tone - 22 - warm})`
      h.fillStyle = '#7a7a7a'
      for (const dx of [0, -S, S]) {
        c.fillRect(x + dx + m, y0 + m, len - m * 2, px - m * 2)
        h.fillRect(x + dx + m, y0 + m, len - m * 2, px - m * 2)
      }
      // 中間的粗面凸塊
      const d = 9
      for (const dx of [0, -S, S]) {
        h.fillStyle = '#a8a8a8'
        h.fillRect(x + dx + d, y0 + d, len - d * 2, px - d * 2)
        c.fillStyle = `rgba(120,100,80,0.10)`
        c.fillRect(x + dx + d, y0 + d, len - d * 2, px - d * 2)
        r.fillStyle = '#ffffff'
        r.fillRect(x + dx + d, y0 + d, len - d * 2, px - d * 2)
      }
      // 凸塊上的鑿痕
      for (let k = 0; k < 60; k++) {
        const sx = x + d + R() * (len - d * 2)
        const sy = y0 + d + R() * (px - d * 2)
        h.fillStyle = R() < 0.5 ? '#8c8c8c' : '#c0c0c0'
        h.fillRect(sx, sy, 2 + R() * 5, 2 + R() * 3)
        c.fillStyle = `rgba(${R() < 0.5 ? '90,80,70' : '255,250,235'},0.12)`
        c.fillRect(sx, sy, 2 + R() * 5, 2 + R() * 3)
      }
      x += len
    }
  }
  h.filter = 'blur(1.2px)'
  h.drawImage(hc, 0, 0)
  h.filter = 'none'
  grain(c, S, S, 14, 3)
  return { map: tex(cc, true), normalMap: tex(normalFrom(hc, 3.2), false), roughnessMap: tex(rc, false) }
}

/** 鋪石地：4 m × 4 m */
export function pavingMaps(): Maps {
  const S = 512
  const [cc, c] = canvas(S, S)
  const [hc, h] = canvas(S, S)
  const R = rnd(21)
  c.fillStyle = '#8c826f'
  c.fillRect(0, 0, S, S)
  h.fillStyle = '#000'
  h.fillRect(0, 0, S, S)
  const rows = 5
  const rh = S / rows
  for (let row = 0; row < rows; row++) {
    let x = -R() * 60
    while (x < S) {
      const len = 70 + R() * 90
      const t = 188 + R() * 34
      c.fillStyle = `rgb(${t + 4},${t - 2},${t - 18})`
      h.fillStyle = `rgb(${150 + R() * 40},0,0)`
      for (const dx of [0, -S, S]) {
        c.fillRect(x + dx + 2, row * rh + 2, len - 4, rh - 4)
        h.fillRect(x + dx + 2, row * rh + 2, len - 4, rh - 4)
      }
      x += len
    }
  }
  for (let k = 0; k < 900; k++) {
    c.fillStyle = `rgba(${R() < 0.5 ? '70,60,50' : '255,250,240'},0.08)`
    c.beginPath()
    c.arc(R() * S, R() * S, 1 + R() * 4, 0, 7)
    c.fill()
  }
  h.filter = 'blur(1.5px)'
  h.drawImage(hc, 0, 0)
  grain(c, S, S, 12, 5)
  const [rc, r] = canvas(8, 8)
  r.fillStyle = '#dcdcdc'
  r.fillRect(0, 0, 8, 8)
  return { map: tex(cc, true), normalMap: tex(normalFrom(hc, 1.6), false), roughnessMap: tex(rc, false) }
}

/** 抹灰的泥磚牆 */
export function plasterMaps(): Maps {
  const S = 256
  const [cc, c] = canvas(S, S)
  const [hc, h] = canvas(S, S)
  const R = rnd(31)
  c.fillStyle = '#c9b89a'
  c.fillRect(0, 0, S, S)
  h.fillStyle = '#808080'
  h.fillRect(0, 0, S, S)
  for (let k = 0; k < 500; k++) {
    const x = R() * S
    const y = R() * S
    const rr = 2 + R() * 14
    c.fillStyle = `rgba(${R() < 0.5 ? '120,95,70' : '240,230,210'},${0.04 + R() * 0.06})`
    c.beginPath()
    c.arc(x, y, rr, 0, 7)
    c.fill()
    h.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},0.08)`
    h.beginPath()
    h.arc(x, y, rr, 0, 7)
    h.fill()
  }
  grain(c, S, S, 16, 7)
  const [rc, r] = canvas(4, 4)
  r.fillStyle = '#f4f4f4'
  r.fillRect(0, 0, 4, 4)
  return { map: tex(cc, true), normalMap: tex(normalFrom(hc, 1.5), false), roughnessMap: tex(rc, false) }
}

/* ---------------- 雕刻的香柏木板 ---------------- */

/** 一片「基路伯—棕樹—基路伯」的鑲板（結 41:18 的排法；王上 6:29 的題材），寬 4 肘、高 6 肘 */
function drawPanel(h: CanvasRenderingContext2D, W: number, H: number) {
  const g = (v: number) => `rgb(${v},${v},${v})`
  // 框
  h.fillStyle = g(0)
  h.fillRect(0, 0, W, H)
  h.fillStyle = g(150)
  const f = W * 0.035
  h.fillRect(0, 0, W, f)
  h.fillRect(0, H - f, W, f)
  h.fillRect(0, 0, f, H)
  h.fillRect(W - f, 0, f, H)
  h.fillStyle = g(60)
  h.fillRect(f, f, W - f * 2, H - f * 2)
  // 上方：一排初開的花（花環），下方：一排野瓜
  const band = H * 0.13
  h.fillStyle = g(110)
  h.fillRect(f, f, W - f * 2, band)
  h.fillRect(f, H - f - band * 0.75, W - f * 2, band * 0.75)
  const n = 4
  for (let i = 0; i < n; i++) {
    const cx = f + ((i + 0.5) * (W - f * 2)) / n
    const cy = f + band / 2
    const rr = band * 0.4
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2
      h.fillStyle = g(235)
      h.beginPath()
      h.ellipse(cx + Math.cos(a) * rr * 0.55, cy + Math.sin(a) * rr * 0.55, rr * 0.45, rr * 0.16, a, 0, 7)
      h.fill()
    }
    h.fillStyle = g(255)
    h.beginPath()
    h.arc(cx, cy, rr * 0.22, 0, 7)
    h.fill()
    // 野瓜
    const gy = H - f - band * 0.375
    for (let k = 0; k < 3; k++) {
      const gx = cx + (k - 1) * rr * 0.75
      h.fillStyle = g(220)
      h.beginPath()
      h.ellipse(gx, gy, rr * 0.3, rr * 0.22, 0, 0, 7)
      h.fill()
    }
  }
  // 中間的棕樹
  const midY0 = f + band + H * 0.03
  const midY1 = H - f - band * 0.75 - H * 0.03
  const cx = W / 2
  const tw = W * 0.045
  for (let y = midY1; y > midY0 + (midY1 - midY0) * 0.32; y -= tw * 0.8) {
    h.fillStyle = g(200)
    h.beginPath()
    h.moveTo(cx - tw, y)
    h.lineTo(cx, y - tw * 0.9)
    h.lineTo(cx + tw, y)
    h.lineTo(cx + tw * 0.8, y + tw * 0.15)
    h.lineTo(cx, y - tw * 0.5)
    h.lineTo(cx - tw * 0.8, y + tw * 0.15)
    h.closePath()
    h.fill()
  }
  const crownY = midY0 + (midY1 - midY0) * 0.3
  // 渦卷（原始愛奧尼亞式棕樹柱頭）
  for (const s of [-1, 1]) {
    h.strokeStyle = g(240)
    h.lineWidth = tw * 0.5
    h.beginPath()
    for (let k = 0; k <= 40; k++) {
      const t = k / 40
      const a = t * Math.PI * 2.4
      const rr = tw * 2.4 * (1 - t * 0.75)
      const x = cx + s * (tw * 2.2 + Math.cos(a) * rr * -1)
      const y = crownY + tw * 1.6 + Math.sin(a) * rr
      if (k === 0) h.moveTo(cx, crownY + tw * 3)
      h.lineTo(x, y)
    }
    h.stroke()
  }
  // 葉子
  for (let k = 0; k < 9; k++) {
    const a = -Math.PI / 2 + ((k - 4) / 4) * 1.25
    const L = (midY1 - midY0) * 0.26
    const ex = cx + Math.cos(a) * L
    const ey = crownY + Math.sin(a) * L * 0.9
    h.strokeStyle = g(230)
    h.lineWidth = tw * 0.32
    h.beginPath()
    h.moveTo(cx, crownY)
    h.quadraticCurveTo(cx + Math.cos(a) * L * 0.6, crownY + Math.sin(a) * L * 0.4 - L * 0.15, ex, ey + L * 0.25)
    h.stroke()
    for (let j = 1; j < 9; j++) {
      const t = j / 9
      const px = cx + (ex - cx) * t
      const py = crownY + (ey + L * 0.25 - crownY) * t - Math.sin(t * Math.PI) * L * 0.12
      h.lineWidth = tw * 0.14
      h.beginPath()
      h.moveTo(px, py)
      h.lineTo(px + Math.cos(a + 0.9) * tw * 1.2, py + Math.sin(a + 0.9) * tw * 1.2 + tw * 0.6)
      h.moveTo(px, py)
      h.lineTo(px + Math.cos(a - 0.9) * tw * 1.2, py + Math.sin(a - 0.9) * tw * 1.2 + tw * 0.6)
      h.stroke()
    }
  }
  // 兩旁的基路伯，臉向棕樹（結 41:18–19）
  for (const s of [-1, 1]) {
    const bx = cx + s * W * 0.27
    const fy = midY1
    const hh = (midY1 - midY0) * 0.78
    // 身體（長袍）
    h.fillStyle = g(200)
    h.beginPath()
    h.moveTo(bx - s * W * 0.07, fy)
    h.quadraticCurveTo(bx - s * W * 0.06, fy - hh * 0.5, bx - s * W * 0.02, fy - hh * 0.78)
    h.lineTo(bx + s * W * 0.04, fy - hh * 0.78)
    h.quadraticCurveTo(bx + s * W * 0.08, fy - hh * 0.4, bx + s * W * 0.09, fy)
    h.closePath()
    h.fill()
    // 衣褶
    h.strokeStyle = g(150)
    h.lineWidth = 1.5
    for (let k = 0; k < 5; k++) {
      h.beginPath()
      const x = bx - s * W * 0.04 + s * k * W * 0.025
      h.moveTo(x, fy - 2)
      h.lineTo(x - s * W * 0.005, fy - hh * 0.55)
      h.stroke()
    }
    // 頭（側面）
    h.fillStyle = g(230)
    h.beginPath()
    h.ellipse(bx + s * W * 0.01, fy - hh * 0.86, W * 0.04, hh * 0.075, 0, 0, 7)
    h.fill()
    h.beginPath()
    h.moveTo(bx + s * W * 0.04, fy - hh * 0.88)
    h.lineTo(bx + s * W * 0.065, fy - hh * 0.85)
    h.lineTo(bx + s * W * 0.04, fy - hh * 0.82)
    h.fill()
    // 向前高舉的翅膀（朝棕樹）
    const wx0 = bx - s * W * 0.01
    const wy0 = fy - hh * 0.72
    h.fillStyle = g(245)
    h.beginPath()
    h.moveTo(wx0, wy0)
    h.quadraticCurveTo(wx0 - s * W * 0.12, wy0 - hh * 0.35, wx0 + s * W * 0.12, fy - hh * 1.0)
    h.quadraticCurveTo(wx0 + s * W * 0.05, wy0 - hh * 0.08, wx0 + s * W * 0.02, wy0 + hh * 0.12)
    h.closePath()
    h.fill()
    // 羽毛
    h.strokeStyle = g(170)
    h.lineWidth = 1.6
    for (let k = 1; k < 8; k++) {
      const t = k / 8
      h.beginPath()
      const ax = wx0 - s * W * 0.04 * Math.sin(t * Math.PI) + s * W * 0.12 * t * t
      const ay = wy0 - (hh * 0.28) * t
      h.moveTo(ax, ay)
      h.lineTo(ax + s * W * 0.05, ay + hh * 0.06)
      h.stroke()
    }
    // 後面垂下的翅膀
    h.fillStyle = g(215)
    h.beginPath()
    h.moveTo(wx0, wy0 + hh * 0.05)
    h.quadraticCurveTo(wx0 - s * W * 0.12, wy0 + hh * 0.3, wx0 - s * W * 0.05, fy - hh * 0.12)
    h.lineTo(wx0 - s * W * 0.01, wy0 + hh * 0.3)
    h.closePath()
    h.fill()
  }
}

/**
 * 雕刻木板的貼圖組。kind = 'cedar'：香柏木底、雕刻貼金（聖所）；'gold'：全貼精金（至聖所、門扇）。
 * 一個 UV 單位 = 一片鑲板（4 × 6 肘）。
 */
export function carvedMaps(kind: 'cedar' | 'gold'): Maps & { metalnessMap: THREE.Texture } {
  const W = 384
  const H = 576
  const [hc, h] = canvas(W, H)
  drawPanel(h, W, H)
  // 柔化邊緣，像鑿刻的斜面
  const [bc, b] = canvas(W, H)
  b.filter = 'blur(1.6px)'
  b.drawImage(hc, 0, 0)
  const hd = b.getImageData(0, 0, W, H).data
  const raw = h.getImageData(0, 0, W, H).data
  const [cc, c] = canvas(W, H)
  const [mc, m] = canvas(W, H)
  const [rc, r] = canvas(W, H)
  const cd = c.createImageData(W, H)
  const md = m.createImageData(W, H)
  const rd = r.createImageData(W, H)
  const R = rnd(kind === 'gold' ? 41 : 43)
  for (let y = 0; y < H; y++) {
    // 香柏木的木紋（直紋，偶有波動）
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      const v = raw[i] / 255
      const carved = v > 0.5
      const grainV = 0.5 + 0.5 * Math.sin(x * 0.42 + Math.sin(y * 0.021 + x * 0.013) * 3.2 + Math.sin(y * 0.003) * 6)
      const nn = (R() - 0.5) * 0.06
      let rr: number, gg: number, bb: number, met: number, rough: number
      if (kind === 'cedar' && !carved) {
        const k = 0.78 + grainV * 0.22 + nn
        rr = 150 * k
        gg = 86 * k
        bb = 52 * k
        met = 0
        rough = 0.55 + grainV * 0.15
      } else {
        const k = 0.86 + v * 0.14 + nn * 0.8
        rr = 255 * k
        gg = 196 * k
        bb = 96 * k
        met = 1
        rough = carved ? 0.22 + (1 - v) * 0.25 + Math.abs(nn) * 2 : 0.38 + grainV * 0.08
      }
      cd.data[i] = rr
      cd.data[i + 1] = gg
      cd.data[i + 2] = bb
      cd.data[i + 3] = 255
      md.data[i] = md.data[i + 1] = md.data[i + 2] = met * 255
      md.data[i + 3] = 255
      rd.data[i] = rd.data[i + 1] = rd.data[i + 2] = Math.min(1, rough) * 255
      rd.data[i + 3] = 255
    }
  }
  c.putImageData(cd, 0, 0)
  m.putImageData(md, 0, 0)
  r.putImageData(rd, 0, 0)
  void hd
  return {
    map: tex(cc, true),
    normalMap: tex(normalFrom(bc, 5), false),
    roughnessMap: tex(rc, false),
    metalnessMap: tex(mc, false),
  }
}
