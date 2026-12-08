/**
 * C-4 大祭司的衣服（出 28、39；利 16:4）。由 body.ts 的 buildPerson 在 P.highPriest 時呼叫（不改骨架與動畫）。
 *
 * 華美的衣服（「榮耀華美」出 28:2）：
 * - 藍色的以弗得外袍（出 28:31–35）：領口有織成的領邊；下襬一個金鈴鐺一個石榴（藍、紫、朱紅線）
 * - 以弗得（出 28:6–8）：金線、藍紫朱紅線與撚的細麻織成，前後兩片，以弗得上巧工織的帶子束腰
 * - 肩帶上兩塊紅瑪瑙，各刻六個支派的名字，鑲在金槽中（出 28:9–12）
 * - 決斷的胸牌（出 28:15–29）：一虎口見方、四行十二顆寶石鑲在金槽中；上角用精金擰成的鍊子連到肩帶，
 *   下角用藍細帶子繫在以弗得的環上（出 28:28）
 * - 雜色細麻內袍、繡花腰帶（出 28:39）、細麻冠冕與「歸耶和華為聖」的精金牌（出 28:36–38）由 body.ts 原本的部分畫
 * 細麻聖衣（利 16:4）：全白細麻內袍、細麻腰帶、細麻冠冕，沒有金飾——由 styles.ts 的 highPriestLinen 指定，不經過這裡。
 *
 * 寶石的顏色：和合本的名稱對照現代寶石屬學者推測（各譯本不一），只用來讓四行看得出不同。
 */
import { Builder, MAT_CLOTH, MAT_GOLD, lerp, mulc, rgb, v3, type Infl, type RGB, type V3 } from './geo'

/** 胸牌四行寶石（出 28:17–20，和合本名稱；顏色為推測） */
export const BREASTPLATE_GEMS: { name: string; color: string }[] = [
  { name: '紅寶石', color: '#b3182c' },
  { name: '紅璧璽', color: '#e0a336' },
  { name: '紅玉', color: '#3f8a3a' },
  { name: '綠寶石', color: '#1a8a5a' },
  { name: '藍寶石', color: '#2346b0' },
  { name: '金鋼石', color: '#e9eef4' },
  { name: '紫瑪瑙', color: '#c8642c' },
  { name: '白瑪瑙', color: '#cfc6b8' },
  { name: '紫晶', color: '#7a34a8' },
  { name: '水蒼玉', color: '#3fb0b0' },
  { name: '紅瑪瑙', color: '#9a3a26' },
  { name: '碧玉', color: '#2f6a4a' },
]

export interface VestCtx {
  b: Builder
  q: (n: number) => number
  ys: number[]
  nT: number
  sd: number
  /** 軀幹表面：phi = 0 是正前方 */
  torsoAt: (phi: number, y: number, off: number) => V3
  torsoW: (p: V3, legMax?: number, armAmt?: number) => Infl
  tunicFold: (phi: number, y: number) => number
  chest: number
}

const BLUE = rgb('#1c3878')
const PURPLE = rgb('#5a2675')
const SCARLET = rgb('#a8221c')
const LINEN = rgb('#efe8d8')
const GOLD = rgb('#d9a441')
const THREAD_GOLD = rgb('#c99a3a')

/**
 * 以弗得的織紋：金線、藍、紫、朱紅與細麻（出 28:6；39:3 把金子錘成薄片、剪出線來）。
 * 頂點顏色的解析度有限，用幾公分寬的橫條表現，金色為主。
 */
const EPHOD_BANDS = [THREAD_GOLD, BLUE, THREAD_GOLD, PURPLE, THREAD_GOLD, SCARLET, LINEN]
function ephodWeave(_u: number, y: number, _phi: number): RGB {
  const k = Math.floor(y / 0.028)
  const c = EPHOD_BANDS[((k % EPHOD_BANDS.length) + EPHOD_BANDS.length) % EPHOD_BANDS.length]
  return mulc(c, 0.95 + 0.05 * Math.sin(y * 400))
}

export function buildHighPriestVestments(x: VestCtx) {
  const { b, q, ys, nT, sd, torsoAt, torsoW, tunicFold, chest: CH } = x

  /* --- 以弗得的外袍：全藍（出 28:31） --- */
  const hemR = 0.34
  const ysR = ys.filter((y) => y >= hemR + 0.01)
  ysR.unshift(hemR)
  const robeOff = (phi: number, y: number) => 0.012 + tunicFold(phi, y) * 0.6 + (y < 1.0 ? (1 - y) * 0.03 : 0)
  b.grid(
    MAT_CLOTH,
    nT,
    ysR.length - 1,
    (u, _v, _i, j) => {
      const phi = u * Math.PI * 2
      const y = ysR[j]
      const p = torsoAt(phi, y, robeOff(phi, y))
      // 領口織成的領邊（出 28:32）、下襬略深
      let c = mulc(BLUE, 0.9 + 0.1 * Math.sin(phi * 8 + sd))
      if (y > 1.48) c = mulc(BLUE, 0.7)
      if (y < hemR + 0.025) c = mulc(BLUE, 0.78)
      return { p, c, w: torsoW(p, 0.6, 0.35) }
    },
    v3(0, 0.9, 0),
  )
  // 下襬：一個金鈴鐺一個石榴（出 28:33–34）
  const pom = [BLUE, PURPLE, SCARLET]
  const nB = q(44)
  for (let i = 0; i < nB; i++) {
    const phi = (i / nB) * Math.PI * 2
    const bell = i % 2 === 1
    const c = torsoAt(phi, hemR - 0.016, robeOff(phi, hemR) + 0.006)
    const w = torsoW(c, 0.6)
    if (bell) {
      // 金鈴鐺：上窄下寬的鐘形，口朝下
      b.blob(
        MAT_GOLD,
        8,
        6,
        (d) => {
          const t = (1 - d.y) / 2 // 0 頂、1 口
          const r = lerp(0.005, 0.0125, Math.sqrt(t))
          return { p: c.clone().add(v3(d.x * r, d.y * 0.013 - 0.002, d.z * r)), c: mulc(GOLD, d.y < -0.8 ? 0.55 : 1), w }
        },
        c,
      )
    } else {
      // 石榴：圓果加上方的小冠
      const col = pom[(i >> 1) % 3]
      b.blob(
        MAT_CLOTH,
        8,
        6,
        (d) => {
          const crown = d.y < -0.75 ? 0.004 * Math.abs(Math.sin(Math.atan2(d.z, d.x) * 3)) : 0
          return { p: c.clone().add(v3(d.x * 0.0135, d.y * 0.016 - crown - 0.002, d.z * 0.0135)), c: mulc(col, 0.85 + 0.15 * d.y), w }
        },
        c,
      )
    }
  }

  /* --- 以弗得：前後兩片（出 28:6–8） --- */
  const yE0 = 0.7
  const yE1 = 1.4
  const ysE = ys.filter((y) => y > yE0 + 0.01 && y < yE1)
  ysE.unshift(yE0)
  const ephOff = (phi: number, y: number) => robeOff(phi, y) + 0.008 - tunicFold(phi, y) * 0.25
  b.grid(
    MAT_CLOTH,
    nT,
    ysE.length - 1,
    (u, _v, _i, j) => {
      const phi = u * Math.PI * 2
      const y = ysE[j]
      const p = torsoAt(phi, y, ephOff(phi, y))
      let c = ephodWeave(u, y, phi)
      if (y < yE0 + 0.02) c = mulc(THREAD_GOLD, 0.9)
      return { p, c, w: torsoW(p, 0.5, 0.2), uv: [u * 6, y * 6] }
    },
    v3(0, 1.0, 0),
    (i) => {
      const phi = ((i + 0.5) / nT) * Math.PI * 2
      return Math.abs(Math.sin(phi)) < 0.78
    },
  )
  // 以弗得上巧工織的帶子（出 28:8）：整圈束在腰上，上下緣是金線
  b.grid(
    MAT_CLOTH,
    q(48),
    3,
    (u, v) => {
      const phi = u * Math.PI * 2
      const y = lerp(0.975, 1.045, v)
      const p = torsoAt(phi, y, ephOff(phi, y) + 0.008)
      const k = Math.floor(u * 64) % 4
      const c = v === 0 || v === 1 ? THREAD_GOLD : [BLUE, PURPLE, SCARLET, THREAD_GOLD][k]
      return { p, c, w: torsoW(p) }
    },
    v3(0, 1.0, 0),
  )
  for (const y of [0.976, 1.044]) {
    b.grid(MAT_GOLD, q(48), 1, (u, v) => {
      const phi = u * Math.PI * 2
      const yy = y + (v - 0.5) * 0.004
      const p = torsoAt(phi, yy, ephOff(phi, yy) + 0.0105)
      return { p, c: GOLD, w: torsoW(p) }
    }, v3(0, 1.0, 0))
  }

  /* --- 肩帶與兩塊紅瑪瑙（出 28:7、9–12） --- */
  const onyx: V3[] = []
  for (const sx of [1, -1]) {
    const pts: V3[] = []
    const n = 10
    for (let i = 0; i <= n; i++) {
      // 從前胸經過肩頭到背後
      const t = i / n
      const a = lerp(-1, 1, t) // -1 前、1 後
      const y = 1.5 - 0.17 * a * a
      const front = torsoAt(sx * 0.42, y, ephOff(0, y) + 0.006)
      const back = torsoAt(Math.PI - sx * 0.42, y, ephOff(Math.PI, y) + 0.006)
      const top = v3(sx * 0.125 * CH, 1.515, -0.005)
      const p = a < 0 ? front.clone().lerp(top, 1 + a) : top.clone().lerp(back, a)
      if (Math.abs(a) < 0.5) p.y = Math.max(p.y, 1.505)
      pts.push(p)
    }
    b.tube(MAT_CLOTH, pts, pts.map(() => [0.026, 0.004] as [number, number]), 6, {
      color: (s) => ephodWeave(s * 3, 1.2 + s * 0.2, 0),
      weight: (_s, p) => (p.y > 1.48 ? [[B_CHEST, 0.6], [B_NECK, 0.4]] : [[B_CHEST, 1]]),
      up: v3(0, 1, 0),
    })
    // 紅瑪瑙鑲在金槽中，在肩頭前側
    const c = torsoAt(sx * 0.48, 1.47, ephOff(0, 1.47) + 0.012)
    c.y = 1.485
    onyx.push(c.clone())
    b.blob(MAT_GOLD, 10, 6, (d) => ({ p: c.clone().add(v3(d.x * 0.026, d.y * 0.009, d.z * 0.022)), c: GOLD, w: [[B_CHEST, 1]] }), c)
    const s = c.clone().add(v3(0, 0.005, 0.004))
    // 紅瑪瑙（onyx）：深色帶淺紋
    b.blob(MAT_GOLD, 10, 6, (d) => ({ p: s.clone().add(v3(d.x * 0.02, Math.max(d.y, -0.2) * 0.01, d.z * 0.017)), c: Math.sin(d.x * 9) > 0.6 ? rgb('#d8cfc4') : rgb('#2a1612'), w: [[B_CHEST, 1]] }), s)
  }

  /* --- 決斷的胸牌（出 28:15–29） --- */
  const yP = 1.27
  const front = torsoAt(0, yP, ephOff(0, yP) + 0.018)
  const P0 = v3(0, yP, front.z + 0.004)
  const W = 0.2 // 一虎口見方（出 28:16），約 22 公分
  const plateAt = (u: number, v: number, dz = 0) => P0.clone().add(v3((u - 0.5) * W, (0.5 - v) * W, dz - 0.012 * ((u - 0.5) * 2) ** 2))
  // 織成的底（和以弗得一樣的做法，出 28:15）
  b.grid(MAT_CLOTH, 8, 8, (u, v) => ({ p: plateAt(u, v), c: ephodWeave(u * 0.3, 1.2 + v * 0.07, 0), w: [[B_CHEST, 1]] }), P0.clone().add(v3(0, 0, -0.1)))
  // 金邊
  const rim: V3[] = []
  for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) rim.push(plateAt(u, v, 0.003))
  b.tube(MAT_GOLD, rim, rim.map(() => 0.0045), 5, { color: () => GOLD, weight: () => [[B_CHEST, 1]], closed: true, up: v3(0, 0, 1) })
  // 四行寶石，每行三顆，鑲在金槽中
  BREASTPLATE_GEMS.forEach((g, i) => {
    const r = Math.floor(i / 3)
    const col = i % 3
    const u = 0.2 + col * 0.3
    const v = 0.14 + r * 0.24
    const c = plateAt(u, v, 0.006)
    b.blob(MAT_GOLD, 8, 5, (d) => ({ p: c.clone().add(v3(d.x * 0.024, d.y * 0.02, Math.max(d.z, 0) * 0.006)), c: GOLD, w: [[B_CHEST, 1]] }), c)
    const s = c.clone().add(v3(0, 0, 0.006))
    const gc = rgb(g.color)
    b.blob(MAT_GOLD, 8, 6, (d) => ({ p: s.clone().add(v3(d.x * 0.018, d.y * 0.015, Math.max(d.z, -0.3) * 0.009)), c: mulc(gc, 0.7 + 0.45 * Math.max(0, d.z) + 0.15 * d.y), w: [[B_CHEST, 1]] }), s)
  })
  // 上角：精金擰成的鍊子連到肩上的金槽（出 28:14、24–25）
  for (const [k, sx] of [[0, 1], [1, -1]] as const) {
    const a = plateAt(sx > 0 ? 1 : 0, 0, 0.004)
    const o = onyx[k]
    const pts = [a, a.clone().lerp(o, 0.5).add(v3(0, 0, 0.012)), o.clone().add(v3(0, -0.006, 0.006))]
    b.tube(MAT_GOLD, pts, pts.map(() => 0.0032), 5, { color: (s) => mulc(GOLD, 0.85 + 0.15 * Math.sin(s * 160)), weight: () => [[B_CHEST, 1]], up: v3(0, 0, 1) })
    // 下角：藍細帶子繫在以弗得的帶子上（出 28:28）
    const lb = plateAt(sx > 0 ? 1 : 0, 1, 0.002)
    const band = torsoAt(sx * 0.3, 1.05, ephOff(0, 1.05) + 0.012)
    b.tube(MAT_CLOTH, [lb, lb.clone().lerp(band, 0.5).add(v3(0, 0, 0.006)), band], [0.0035, 0.0035, 0.0035], 5, { color: () => BLUE, weight: (_s, p) => (p.y > 1.1 ? [[B_CHEST, 1]] : [[B_SPINE, 1]]), up: v3(0, 0, 1) })
  }
}

/* 骨骼索引（和 body.ts 的 B 一致；這裡寫死避免循環引用） */
const B_SPINE = 1
const B_CHEST = 2
const B_NECK = 3
