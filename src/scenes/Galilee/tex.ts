/**
 * 加利利的程序貼圖（canvas 繪製，不載入外部檔案）。GB 的世界 UV：一張貼圖 = 4 m × 4 m。
 * - 玄武岩亂石牆（迦百農）：黑灰色、有氣孔的石塊，泥土勾縫
 * - 蘆葦泥土屋頂：泥土抹面、露出的草稈
 * - 石灰抹面（會堂牆身）、石灰岩（柱子、拿撒勒的房屋）、石灰岩崖（層理）
 * - 湖面的法線（可無縫重複的波紋）、晨霧、漁網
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
function tex(c: HTMLCanvasElement, srgb: boolean) {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}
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
/** 在兩張 canvas 上畫同一個形狀（顏色圖、高度圖），左右上下各畫一次確保無縫 */
function wrapDraw(S: number, x: number, y: number, w: number, h: number, draw: (ox: number, oy: number) => void) {
  for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) if (x + ox + w > 0 && x + ox - w < S && y + oy + h > 0 && y + oy - h < S) draw(ox, oy)
}

export interface Maps {
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap?: THREE.Texture
}

/** 玄武岩亂石牆：一層約 0.35–0.5 m，石塊不規則，泥土勾縫 */
export function basaltMaps(light = false): Maps {
  const S = 512
  const px = S / 4
  const [cc, c] = canvas(S, S)
  const [hc, h] = canvas(S, S)
  const R = rnd(light ? 37 : 31)
  c.fillStyle = light ? '#a89878' : '#4c463e' // 泥土勾縫
  c.fillRect(0, 0, S, S)
  h.fillStyle = '#202020'
  h.fillRect(0, 0, S, S)
  let y = 0
  while (y < S) {
    const ch = px * (0.3 + R() * 0.16)
    let x = R() * px * 0.4
    while (x < S + px * 0.2) {
      const w = px * (0.3 + R() * 0.5)
      const cx = x + w / 2
      const cy = y + ch / 2
      const g = light ? 175 + R() * 45 : 50 + R() * 42
      const tint = light ? 6 + R() * 10 : (R() - 0.3) * 12
      const pts: [number, number][] = []
      const n = 7
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + R() * 0.4
        const rr = 0.9 + R() * 0.1
        const sq = Math.pow(Math.abs(Math.cos(a)), 0.45) * Math.sign(Math.cos(a))
        const sq2 = Math.pow(Math.abs(Math.sin(a)), 0.45) * Math.sign(Math.sin(a))
        pts.push([sq * (w / 2 - 1.5) * rr, sq2 * (ch / 2 - 1.5) * rr])
      }
      wrapDraw(S, cx, cy, w, ch, (ox, oy) => {
        c.beginPath()
        h.beginPath()
        pts.forEach(([px2, py2], k) => {
          const f = k ? 'lineTo' : 'moveTo'
          c[f](cx + ox + px2, cy + oy + py2)
          h[f](cx + ox + px2, cy + oy + py2)
        })
        c.closePath()
        h.closePath()
        const sg = c.createLinearGradient(cx + ox - w / 2, cy + oy - ch / 2, cx + ox + w / 2, cy + oy + ch / 2)
        sg.addColorStop(0, `rgb(${g + tint + 14},${g + tint * 0.6 + 14},${g + 14})`)
        sg.addColorStop(1, `rgb(${g + tint - 12},${g + tint * 0.6 - 12},${g - 10})`)
        c.fillStyle = sg
        c.fill()
        const hg = c.createRadialGradient(cx + ox - w * 0.1, cy + oy - ch * 0.15, 1, cx + ox, cy + oy, Math.max(w, ch) * 0.6)
        hg.addColorStop(0, '#e0e0e0')
        hg.addColorStop(1, '#707070')
        h.fillStyle = hg
        h.fill()
      })
      x += w + px * 0.012
    }
    y += ch + px * 0.01
  }
  // 氣孔（玄武岩特有）與風化的淺色斑
  for (let i = 0; i < 2600; i++) {
    const x = R() * S
    const yy = R() * S
    const r = 0.5 + R() * 1.1
    c.fillStyle = light ? `rgba(120,108,90,${0.15 + R() * 0.2})` : `rgba(20,19,18,${0.2 + R() * 0.3})`
    c.beginPath()
    c.arc(x, yy, r, 0, 7)
    c.fill()
    h.fillStyle = 'rgba(0,0,0,0.5)'
    h.beginPath()
    h.arc(x, yy, r, 0, 7)
    h.fill()
  }
  for (let i = 0; i < 160; i++) {
    c.fillStyle = `rgba(170,165,150,${R() * 0.08})`
    c.beginPath()
    c.arc(R() * S, R() * S, 3 + R() * 14, 0, 7)
    c.fill()
  }
  grain(c, S, S, 16, 5)
  const [rc, r] = canvas(S, S)
  r.drawImage(cc, 0, 0)
  r.globalCompositeOperation = 'difference'
  r.fillStyle = '#ffffff'
  r.fillRect(0, 0, S, S)
  r.globalCompositeOperation = 'source-over'
  r.fillStyle = 'rgba(230,230,230,0.55)'
  r.fillRect(0, 0, S, S)
  return { map: tex(cc, true), normalMap: tex(normalFrom(hc, 5), false), roughnessMap: tex(rc, false) }
}

/** 蘆葦泥土屋頂：泥土抹面、乾裂、草稈 */
export function mudMaps(): Maps {
  const S = 256
  const [cc, c] = canvas(S, S)
  const [hc, h] = canvas(S, S)
  const R = rnd(7)
  c.fillStyle = '#a08a6c'
  c.fillRect(0, 0, S, S)
  h.fillStyle = '#808080'
  h.fillRect(0, 0, S, S)
  for (let i = 0; i < 500; i++) {
    const x = R() * S
    const y = R() * S
    const rr = 4 + R() * 18
    const v = R()
    c.fillStyle = `rgba(${120 + v * 60},${100 + v * 50},${76 + v * 40},0.25)`
    c.beginPath()
    c.arc(x, y, rr, 0, 7)
    c.fill()
    h.fillStyle = `rgba(${v * 255},${v * 255},${v * 255},0.2)`
    h.beginPath()
    h.arc(x, y, rr, 0, 7)
    h.fill()
  }
  // 草稈
  for (let i = 0; i < 900; i++) {
    const x = R() * S
    const y = R() * S
    const a = R() * Math.PI
    const l = 3 + R() * 9
    c.strokeStyle = `rgba(${190 + R() * 40},${160 + R() * 40},${90 + R() * 30},0.55)`
    c.lineWidth = 0.7
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
    c.stroke()
    h.strokeStyle = 'rgba(255,255,255,0.5)'
    h.beginPath()
    h.moveTo(x, y)
    h.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
    h.stroke()
  }
  // 乾裂
  for (let i = 0; i < 40; i++) {
    let x = R() * S
    let y = R() * S
    c.strokeStyle = 'rgba(60,48,36,0.5)'
    h.strokeStyle = 'rgba(0,0,0,0.7)'
    c.lineWidth = h.lineWidth = 0.8
    c.beginPath()
    h.beginPath()
    c.moveTo(x, y)
    h.moveTo(x, y)
    for (let k = 0; k < 6; k++) {
      x += (R() - 0.5) * 14
      y += (R() - 0.5) * 14
      c.lineTo(x, y)
      h.lineTo(x, y)
    }
    c.stroke()
    h.stroke()
  }
  grain(c, S, S, 14, 3)
  return { map: tex(cc, true), normalMap: tex(normalFrom(hc, 2.5), false) }
}

/** 石灰抹面（白）或石灰岩（kind = 'stone'：有方石接縫） */
export function limeMaps(kind: 'plaster' | 'stone' | 'rock'): Maps {
  const S = 512
  const px = S / 4
  const [cc, c] = canvas(S, S)
  const [hc, h] = canvas(S, S)
  const R = rnd(kind === 'plaster' ? 41 : kind === 'stone' ? 43 : 47)
  c.fillStyle = kind === 'rock' ? '#c4b79c' : '#e9e2d2'
  c.fillRect(0, 0, S, S)
  h.fillStyle = '#808080'
  h.fillRect(0, 0, S, S)
  for (let i = 0; i < 900; i++) {
    const x = R() * S
    const y = R() * S
    const rr = 3 + R() * (kind === 'rock' ? 40 : 22)
    const v = R()
    c.fillStyle = kind === 'rock' ? `rgba(${150 + v * 70},${138 + v * 64},${110 + v * 60},0.18)` : `rgba(${200 + v * 50},${192 + v * 50},${172 + v * 50},0.14)`
    c.beginPath()
    c.ellipse(x, y, rr * (kind === 'rock' ? 1.8 : 1), rr * 0.6, 0, 0, 7)
    c.fill()
    h.fillStyle = `rgba(${v * 255},${v * 255},${v * 255},${kind === 'rock' ? 0.3 : 0.12})`
    h.beginPath()
    h.ellipse(x, y, rr * (kind === 'rock' ? 1.8 : 1), rr * 0.6, 0, 0, 7)
    h.fill()
  }
  if (kind === 'stone') {
    // 方石：每層 0.5 m
    c.strokeStyle = 'rgba(120,108,88,0.7)'
    h.strokeStyle = '#303030'
    c.lineWidth = h.lineWidth = 2
    for (let row = 0; row < 8; row++) {
      const y = row * px * 0.5
      c.beginPath()
      h.beginPath()
      c.moveTo(0, y)
      c.lineTo(S, y)
      h.moveTo(0, y)
      h.lineTo(S, y)
      let x = (row % 2) * px * 0.45 + R() * 10
      while (x < S) {
        c.moveTo(x, y)
        c.lineTo(x, y + px * 0.5)
        h.moveTo(x, y)
        h.lineTo(x, y + px * 0.5)
        x += px * (0.7 + R() * 0.5)
      }
      c.stroke()
      h.stroke()
    }
  }
  if (kind === 'rock') {
    // 層理與裂縫
    for (let i = 0; i < 26; i++) {
      const y = R() * S
      c.strokeStyle = `rgba(96,84,64,${0.35 + R() * 0.4})`
      h.strokeStyle = 'rgba(0,0,0,0.6)'
      c.lineWidth = h.lineWidth = 1 + R() * 2
      c.beginPath()
      h.beginPath()
      c.moveTo(0, y)
      h.moveTo(0, y)
      for (let x = 0; x <= S; x += 16) {
        const yy = y + Math.sin(x * 0.03 + i) * 4 + (R() - 0.5) * 3
        c.lineTo(x, yy)
        h.lineTo(x, yy)
      }
      c.stroke()
      h.stroke()
    }
  }
  if (kind === 'rock') {
    for (let i = 0; i < 18; i++) {
      let x = R() * S
      let y = R() * S
      c.strokeStyle = 'rgba(80,70,56,0.55)'
      h.strokeStyle = 'rgba(0,0,0,0.8)'
      c.lineWidth = h.lineWidth = 1.5
      c.beginPath()
      h.beginPath()
      c.moveTo(x, y)
      h.moveTo(x, y)
      for (let k = 0; k < 8; k++) {
        x += (R() - 0.5) * 12
        y += 8 + R() * 10
        c.lineTo(x, y)
        h.lineTo(x, y)
      }
      c.stroke()
      h.stroke()
    }
  }
  grain(c, S, S, kind === 'plaster' ? 8 : 14, 9)
  return { map: tex(cc, true), normalMap: tex(normalFrom(hc, kind === 'plaster' ? 1.2 : 3), false) }
}

/** 湖面的法線：幾組不同方向的正弦波疊加（整數週期，可無縫重複） */
export function waterNormal() {
  const S = 256
  const [hc, h] = canvas(S, S)
  const img = h.createImageData(S, S)
  const R = rnd(5)
  const waves: [number, number, number, number][] = []
  for (let i = 0; i < 14; i++) {
    const kx = Math.round((R() - 0.5) * 14)
    const ky = Math.round((R() - 0.5) * 14) || 1
    waves.push([kx, ky, R() * 6.28, 1 / (1 + Math.hypot(kx, ky) * 0.35)])
  }
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let v = 0
      for (const [kx, ky, ph, a] of waves) v += Math.sin(((kx * x + ky * y) / S) * Math.PI * 2 + ph) * a
      const g = 128 + v * 34
      const i = (y * S + x) * 4
      img.data[i] = img.data[i + 1] = img.data[i + 2] = g
      img.data[i + 3] = 255
    }
  h.putImageData(img, 0, 0)
  const t = tex(normalFrom(hc, 3), false)
  return t
}

/** 晨霧：柔和的雲狀透明度 */
export function mistTex() {
  const S = 256
  const [cc, c] = canvas(S, S)
  const R = rnd(13)
  c.clearRect(0, 0, S, S)
  for (let i = 0; i < 70; i++) {
    const x = S * 0.15 + R() * S * 0.7
    const y = S * 0.3 + R() * S * 0.4
    const r = 20 + R() * 50
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, 'rgba(255,255,255,0.18)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, S, S)
  }
  const t = new THREE.CanvasTexture(cc)
  t.needsUpdate = true
  return t
}

/** 漁網：亞麻線的網眼（透明背景） */
export function netTex() {
  const S = 128
  const [cc, c] = canvas(S, S)
  c.clearRect(0, 0, S, S)
  c.strokeStyle = 'rgba(214,200,170,1)'
  c.lineWidth = 1.6
  const n = 8
  for (let i = 0; i <= n; i++) {
    const p = (i / n) * S
    c.beginPath()
    c.moveTo(p, 0)
    c.lineTo(p + S / n / 2, S)
    c.stroke()
    c.beginPath()
    c.moveTo(0, p)
    c.lineTo(S, p + S / n / 3)
    c.stroke()
  }
  return tex(cc, true)
}
