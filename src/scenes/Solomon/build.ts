/**
 * 所羅門聖殿、內院、大院、王宮與俄斐勒城區的建築幾何（全部程序生成）。
 * 每種材質合併成一個 GB（src/scenes/Jerusalem/builders.ts）；剖面模式時要隱藏的部分（殿的南牆、屋頂、天花板）另外放在 cut。
 * 碰撞：每個看得見、擋路的方塊都同時輸出一個同尺寸的碰撞方塊（視覺與碰撞一致，台階也是一級一級的方塊）。
 */
import { GB } from '../Jerusalem/builders'
import {
  ALTAR, C, GREAT, INNER, PAL, PALACE_Y, PAL_GATE, PILLAR, PLATFORM, SEA, SOUTH_GATE_X, STAIR, STEPS, RISE, T, TREAD, TY, BASES_U, BASE_V, cx, cz,
} from './data'
import { natural } from './terrain'

export type MatKey = 'stone' | 'pave' | 'plaster' | 'cedar' | 'bronze' | 'gold' | 'dark' | 'roof'
export type Col =
  | { k: 'box'; p: [number, number, number]; h: [number, number, number]; ry?: number }
  | { k: 'hull'; pts: number[] }
  | { k: 'cyl'; p: [number, number, number]; r: number; hh: number }

export interface Spot {
  x: number
  y: number
  z: number
  h: number
  r: number
}

export class Parts {
  g = new Map<MatKey, GB>()
  cut = new Map<MatKey, GB>()
  cols: Col[] = []
  /** 香柏木柱（黎巴嫩林宮、柱廊）：InstancedMesh */
  cedarPillars: Spot[] = []
  /** 房屋的門（深色） */
  get(k: MatKey, cut = false) {
    const m = cut ? this.cut : this.g
    let b = m.get(k)
    if (!b) m.set(k, (b = new GB()))
    return b
  }
  /** 軸對齊方塊（x0..x1, y0..y1, z0..z1），可選擇同時加碰撞 */
  B(k: MatKey, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string, collide = true, cut = false) {
    if (x1 - x0 < 1e-3 || y1 - y0 < 1e-3 || z1 - z0 < 1e-3) return
    this.get(k, cut).box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, color)
    if (collide) this.col(x0, x1, y0, y1, z0, z1)
  }
  col(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    this.cols.push({ k: 'box', p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], h: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2] })
  }
}

/** 殿內的高度（肘 → 公尺，從殿的地板算起） */
const Y = (c: number) => TY + c * C
/** 肘座標的方塊 */
function UB(p: Parts, k: MatKey, u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, color: string, collide = true, cut = false) {
  p.B(k, cx(u0), cx(u1), y0, y1, cz(v0), cz(v1), color, collide, cut)
}

const STONE = '#efe6d2'
const STONE2 = '#e4d8bf'
const CEDAR = '#b0784e'

/* ---------------- G-1 殿本體 ---------------- */
function temple(p: Parts) {
  // 殿台（含旁屋、前廊、柱子所站的台）
  UB(p, 'stone', T.west - 1, T.podiumEast, -0.4, TY, -(T.side + 1), T.side + 1, STONE2)
  // 殿台的線腳（頂邊突出一點）
  UB(p, 'stone', T.west - 1.3, T.podiumEast + 0.3, TY - 0.22, TY, -(T.side + 1.3), T.side + 1.3, '#f3ecdc', false)
  // 東面台階：一級一級的方塊（視覺與碰撞相同）
  const x0 = cx(T.podiumEast)
  for (let k = 1; k < STEPS; k++) {
    p.B('stone', x0, x0 + (STEPS - k) * TREAD, -0.3, k * RISE, -cz(12), cz(12), k % 2 ? '#ece2cc' : '#e6dbc3')
  }
  // 主牆（南北）：下段實心、上段有窄窗（王上 6:4）
  const wallUV = (v0: number, v1: number, cut: boolean) => {
    UB(p, 'stone', -24, 43, TY, Y(21), v0, v1, STONE, true, cut)
    UB(p, 'stone', -24, 43, Y(27), Y(T.H), v0, v1, STONE, true, cut)
    // 窗之間的牆墩（聖所段才開窗；至聖所沒有窗，王上 8:12「住在幽暗之處」）
    const wins = [4, 9, 14, 19, 24, 29, 34]
    let u = -24
    for (const w of wins) {
      UB(p, 'stone', u, w - 0.7, Y(21), Y(27), v0, v1, STONE, true, cut)
      // 窗的斜框（「閃爍的窗櫺」：外寬內窄，推測）
      UB(p, 'cedar', w - 0.7, w + 0.7, Y(21), Y(21.25), v0, v1, CEDAR, false, cut)
      u = w + 0.7
    }
    UB(p, 'stone', u, 43, Y(21), Y(27), v0, v1, STONE, true, cut)
  }
  wallUV(-14, -T.half, false)
  wallUV(T.half, 14, true)
  // 西牆
  UB(p, 'stone', -24, -20, TY, Y(T.H), -T.half, T.half, STONE)
  // 東牆（聖所的門，寬 10 肘、高 20 肘，推測）
  UB(p, 'stone', 40, 43, TY, Y(T.H), -T.half, -T.doorHalf, STONE)
  UB(p, 'stone', 40, 43, TY, Y(T.H), T.doorHalf, T.half, STONE)
  UB(p, 'stone', 40, 43, Y(T.doorH), Y(T.H), -T.doorHalf, T.doorHalf, STONE)
  // 門框：橄欖木，貼金（王上 6:33）
  for (const s of [-1, 1]) UB(p, 'gold', 42.9, 43.4, TY, Y(T.doorH), s * T.doorHalf - 0.5, s * T.doorHalf + 0.5, '#ffffff', false)
  UB(p, 'gold', 42.9, 43.4, Y(T.doorH), Y(T.doorH + 1), -T.doorHalf - 0.5, T.doorHalf + 0.5, '#ffffff', false)

  // 旁屋（三層，王上 6:5–10）：北、南、西三面，外觀是有小窗的石造量體
  const side = (v0: number, v1: number, cut: boolean) => UB(p, 'stone', T.west, 40, TY, Y(T.sideH), v0, v1, STONE2, true, cut)
  side(-T.side, -14, false)
  side(14, T.side, true)
  UB(p, 'stone', T.west, -24, TY, Y(T.sideH), -14, 14, STONE2)
  // 旁屋的屋頂（香柏木，略突出）與樓層線腳
  UB(p, 'cedar', T.west - 0.4, 40.4, Y(T.sideH), Y(T.sideH + 0.5), -T.side - 0.4, -14, '#8a5a3a', false)
  UB(p, 'cedar', T.west - 0.4, 40.4, Y(T.sideH), Y(T.sideH + 0.5), 14, T.side + 0.4, '#8a5a3a', false, true)
  UB(p, 'cedar', T.west - 0.4, -24, Y(T.sideH), Y(T.sideH + 0.5), -14, 14, '#8a5a3a', false)
  for (const fl of [6, 12]) {
    UB(p, 'stone', T.west - 0.15, 40.1, Y(fl), Y(fl + 0.35), -T.side - 0.15, -T.side + 0.5, '#f4ecdc', false)
    UB(p, 'stone', T.west - 0.15, 40.1, Y(fl), Y(fl + 0.35), T.side - 0.5, T.side + 0.15, '#f4ecdc', false, true)
    UB(p, 'stone', T.west - 0.15, T.west + 0.5, Y(fl), Y(fl + 0.35), -T.side, T.side, '#f4ecdc', false)
  }
  // 旁屋的小窗（每層一排）
  for (let fl = 0; fl < 3; fl++) {
    const y0 = Y(fl * 6 + 2.4)
    const y1 = Y(fl * 6 + 4)
    for (let u = T.west + 4; u < 38; u += 5) {
      UB(p, 'dark', u, u + 0.9, y0, y1, -T.side - 0.06, -T.side + 0.2, '#000', false)
      UB(p, 'dark', u, u + 0.9, y0, y1, T.side - 0.2, T.side + 0.06, '#000', false, true)
    }
    for (let v = -18; v <= 18; v += 6) UB(p, 'dark', T.west - 0.06, T.west + 0.2, y0, y1, v - 0.45, v + 0.45, '#000', false)
  }
  // 旁屋的門：在殿的右邊（南），王上 6:8
  UB(p, 'dark', 16, 19, TY, Y(6), T.side - 0.1, T.side + 0.06, '#000', false, true)
  UB(p, 'cedar', 15.6, 19.4, Y(6), Y(6.5), T.side - 0.1, T.side + 0.2, CEDAR, false, true)

  // 至聖所與聖所之間的香柏木隔板（王上 6:16），門 6 肘（推測）；幔子後面不能進去，碰撞整片
  UB(p, 'cedar', 0, 1, TY, Y(T.H), -T.half, -T.devirDoorHalf, CEDAR, false)
  UB(p, 'cedar', 0, 1, TY, Y(T.H), T.devirDoorHalf, T.half, CEDAR, false)
  UB(p, 'cedar', 0, 1, Y(T.devirDoorH), Y(T.H), -T.devirDoorHalf, T.devirDoorHalf, CEDAR, false)
  p.col(cx(0), cx(1.2), TY, Y(T.H), -cz(T.half), cz(T.half))
  // 五角形的門楣（王上 6:31「門楣與門框有牆的五分之一」）：用兩塊斜木表示
  for (const s of [-1, 1]) {
    const g = p.get('gold')
    g.box(cx(1.08), Y(T.devirDoorH), s * cz(T.devirDoorHalf * 0.5), 0.12, cz(1.6), cz(T.devirDoorHalf + 0.6), '#ffffff', 0)
  }
  UB(p, 'gold', 1, 1.25, TY, Y(T.devirDoorH), -T.devirDoorHalf - 0.6, -T.devirDoorHalf, '#ffffff', false)
  UB(p, 'gold', 1, 1.25, TY, Y(T.devirDoorH), T.devirDoorHalf, T.devirDoorHalf + 0.6, '#ffffff', false)
  // 至聖所的天花板（高 20 肘）：上面另有樓（推測）
  UB(p, 'gold', -20, 0, Y(T.devirH), Y(T.devirH + 0.6), -T.half, T.half, '#ffe2a0', false, true)
  // 聖所的天花板：香柏木樑（王上 6:9、15）
  const cut = true
  UB(p, 'cedar', -20, 40, Y(T.H - 0.5), Y(T.H), -T.half, T.half, '#7a4a2c', false, cut)
  for (let u = 2; u < 40; u += 2.5) UB(p, 'cedar', u, u + 0.8, Y(T.H - 1.6), Y(T.H - 0.5), -T.half, T.half, '#9a6440', false, cut)
  for (const v of [-6, -2, 2, 6]) UB(p, 'cedar', 1, 40, Y(T.H - 1.2), Y(T.H - 0.5), v - 0.3, v + 0.3, '#8a5838', false, cut)
  // 屋頂：香柏木樑與板（王上 6:9），外面是平頂加石欄
  UB(p, 'stone', -24, 53.5, Y(T.H), Y(T.H + 1.2), -14.4, 14.4, STONE, false, cut)
  UB(p, 'stone', -24, 53.5, Y(T.H + 1.2), Y(T.H + 2.2), -14.4, -13.4, STONE, false, cut)
  UB(p, 'stone', -24, 53.5, Y(T.H + 1.2), Y(T.H + 2.2), 13.4, 14.4, STONE, false, cut)
  UB(p, 'stone', 52.5, 53.5, Y(T.H + 1.2), Y(T.H + 2.2), -13.4, 13.4, STONE, false, cut)
  // 牆頂的線腳
  UB(p, 'stone', -24.4, 53.9, Y(T.H - 0.6), Y(T.H), -14.6, -14, '#f6efe0', false)
  UB(p, 'stone', -24.4, 53.9, Y(T.H - 0.6), Y(T.H), 14, 14.6, '#f6efe0', false, true)

  // 前廊：兩邊的牆（壁柱）與前面的楣樑；廊的高度與殿同（推測）
  UB(p, 'stone', 43, 53, TY, Y(T.H), -14, -T.half, STONE)
  UB(p, 'stone', 43, 53, TY, Y(T.H), T.half, 14, STONE, true, true)
  UB(p, 'stone', 52, 53.5, Y(24), Y(T.H), -T.half, T.half, STONE, false)
  UB(p, 'cedar', 52.2, 53.6, Y(23.4), Y(24), -T.half, T.half, CEDAR, false)
  // 壁柱的柱頭（原始愛奧尼亞式的渦卷，以色列王國時期常見；推測）
  for (const s of [-1, 1]) {
    UB(p, 'stone', 52.6, 53.4, Y(22.6), Y(24), s > 0 ? 9.4 : -14.6, s > 0 ? 14.6 : -9.4, '#f6efe0', false)
  }
  // 前廊的天花板
  UB(p, 'cedar', 43, 53, Y(T.H - 0.6), Y(T.H), -T.half, T.half, '#7a4a2c', false, cut)
  for (let u = 44; u < 53; u += 2) UB(p, 'cedar', u, u + 0.7, Y(T.H - 1.5), Y(T.H - 0.6), -T.half, T.half, '#9a6440', false, cut)
  // 銅柱的碰撞
  for (const s of [-1, 1]) {
    const r = cz(PILLAR.circ / (2 * Math.PI)) + 0.15
    p.cols.push({ k: 'cyl', p: [cx(PILLAR.u), TY + cz(PILLAR.h + PILLAR.cap) / 2, s * cz(PILLAR.v)], r, hh: cz(PILLAR.h + PILLAR.cap) / 2 })
  }
}

/* ---------------- G-2 內院、大院與器物的碰撞 ---------------- */
/** 院牆：三層鑿成的石頭、一層香柏木樑（王上 6:36；7:12） */
function courtWall(p: Parts, x0: number, x1: number, z0: number, z1: number, y0: number, h: number) {
  p.B('stone', x0, x1, y0, y0 + h * 0.84, z0, z1, STONE2)
  p.B('cedar', x0 - 0.06, x1 + 0.06, y0 + h * 0.84, y0 + h, z0 - 0.06, z1 + 0.06, '#9c6a44')
  p.col(x0, x1, y0 + h * 0.84, y0 + h, z0, z1)
}
/** 沿 x 或 z 的院牆，挖出門口 */
function wallWithGates(p: Parts, axis: 'x' | 'z', fixed: number, a: number, b: number, gates: [number, number][], y0: number, h: number, t: number) {
  let s = a
  for (const [g0, g1] of [...gates].sort((m, n) => m[0] - n[0])) {
    if (g0 > s) axis === 'x' ? courtWall(p, s, g0, fixed - t / 2, fixed + t / 2, y0, h) : courtWall(p, fixed - t / 2, fixed + t / 2, s, g0, y0, h)
    // 門樓：兩旁加高的門墩（推測）
    for (const e of [g0, g1]) {
      if (axis === 'x') p.B('stone', e - 0.9, e + 0.9, y0, y0 + h + 1.4, fixed - t / 2 - 0.5, fixed + t / 2 + 0.5, '#f1e8d4')
      else p.B('stone', fixed - t / 2 - 0.5, fixed + t / 2 + 0.5, y0, y0 + h + 1.4, e - 0.9, e + 0.9, '#f1e8d4')
    }
    s = g1
  }
  if (b > s) axis === 'x' ? courtWall(p, s, b, fixed - t / 2, fixed + t / 2, y0, h) : courtWall(p, fixed - t / 2, fixed + t / 2, s, b, y0, h)
}

function courts(p: Parts) {
  const pv = p.get('pave')
  // 大院與內院的鋪石地（王下 16:17）
  pv.box((GREAT.x0 + GREAT.x1) / 2, -0.05, (GREAT.z0 + GREAT.z1) / 2, GREAT.x1 - GREAT.x0, 0.06, GREAT.z1 - GREAT.z0, '#d6ccb6')
  pv.box(cx((INNER.w + INNER.e) / 2), -0.04, 0, cx(INNER.e - INNER.w), 0.08, cz(INNER.half * 2), '#efe7d6')
  // 內院的牆
  const [w, e, hz] = [cx(INNER.w), cx(INNER.e), cz(INNER.half)]
  wallWithGates(p, 'x', -hz, w, e, [], 0, INNER.h, INNER.t)
  wallWithGates(p, 'x', hz, w, e, [SOUTH_GATE_X], 0, INNER.h, INNER.t)
  wallWithGates(p, 'z', w, -hz, hz, [], 0, INNER.h, INNER.t)
  wallWithGates(p, 'z', e, -hz, hz, [[-3.5, 3.5]], 0, INNER.h, INNER.t)
  // 大院：平台四周的擋土牆（大石塊）與院牆
  const t = 2.4
  const deep = -16
  p.B('stone', GREAT.x0 - t, GREAT.x1 + t, deep, 0, GREAT.z0 - t, GREAT.z0, '#d9cdb2')
  p.B('stone', GREAT.x0 - t, GREAT.x0, deep, 0, GREAT.z0, GREAT.z1, '#d9cdb2')
  p.B('stone', GREAT.x1, GREAT.x1 + t, deep, 0, GREAT.z0, GREAT.z1, '#d9cdb2')
  // 南邊擋土牆（王宮平台在下面），中間是台階
  p.B('stone', GREAT.x0 - t, STAIR.x0 - 1.2, deep, 0, GREAT.z1 - 0.4, GREAT.z1 + 1.6, '#d9cdb2')
  p.B('stone', STAIR.x1 + 1.2, GREAT.x1 + t, deep, 0, GREAT.z1 - 0.4, GREAT.z1 + 1.6, '#d9cdb2')
  const ch = 2.6
  wallWithGates(p, 'x', GREAT.z0 - 1, GREAT.x0 - t, GREAT.x1 + t, [], 0, ch, 1.2)
  wallWithGates(p, 'z', GREAT.x0 - 1, GREAT.z0, GREAT.z1, [], 0, ch, 1.2)
  wallWithGates(p, 'z', GREAT.x1 + 1, GREAT.z0, GREAT.z1, [[-4, 4]], 0, ch, 1.2)
  wallWithGates(p, 'x', GREAT.z1 + 0.6, GREAT.x0 - t, GREAT.x1 + t, [[STAIR.x0 - 1.2, STAIR.x1 + 1.2]], 0, ch, 1.2)
  // 從王宮上殿的台階：40 級，每級 0.15 m（一級一個方塊，碰撞相同）
  const n = STAIR.n
  const tr = (STAIR.zFoot - STAIR.zTop) / n
  for (let k = 1; k <= n; k++) {
    const zFront = STAIR.zFoot - (k - 1) * tr
    p.B('stone', STAIR.x0, STAIR.x1, PALACE_Y - 0.5, PALACE_Y + k * (-PALACE_Y / n), k === n ? GREAT.z1 - 0.6 : STAIR.zTop - 0.2, zFront, k % 2 ? '#e9dfc9' : '#e1d6bd', false)
  }
  // 台階的碰撞：每級一個薄方塊（頂面＝級頂），比視覺稍短，避免把人卡在級邊
  for (let k = 1; k <= n; k++) {
    const zFront = STAIR.zFoot - (k - 1) * tr
    const top = PALACE_Y + k * (-PALACE_Y / n)
    p.col(STAIR.x0, STAIR.x1, top - 0.6, top, k === n ? GREAT.z1 - 0.6 : zFront - tr, zFront)
  }
  // 台階兩旁的護牆
  for (const [a, b] of [[STAIR.x0 - 1.2, STAIR.x0], [STAIR.x1, STAIR.x1 + 1.2]]) {
    for (let k = 0; k < 8; k++) {
      const z0 = STAIR.zTop - 0.6 + (k * (STAIR.zFoot - STAIR.zTop + 0.6)) / 8
      const z1 = STAIR.zTop - 0.6 + ((k + 1) * (STAIR.zFoot - STAIR.zTop + 0.6)) / 8
      const top = PALACE_Y + (1 - k / 8) * -PALACE_Y + 1.1
      p.B('stone', a, b, PALACE_Y - 0.5, top, z0, z1, '#eadfc8')
    }
  }

  // 銅祭壇（代下 4:1）：方塊＋南邊的斜坡（出 20:26 不可用台階；方向推測）
  const ax = cx(ALTAR.u)
  const s = cz(ALTAR.s) / 2
  const ah = cz(ALTAR.h)
  p.col(ax - s, ax + s, 0, ah - 0.9, -s, s)
  const rw = 1.8
  const rl = 15
  const ramp = p.get('stone')
  const rc = ramp.color('#d9cdb4')
  const y1 = ah - 0.9
  const z1 = s
  const z2 = s + rl
  // 頂面、兩側
  ramp.quad([ax - rw, y1, z1], [ax - rw, 0, z2], [ax + rw, 0, z2], [ax + rw, y1, z1], [0, rl / Math.hypot(rl, y1), y1 / Math.hypot(rl, y1)], rc, 0)
  ramp.tri([ax + rw, 0, z1], [ax + rw, y1, z1], [ax + rw, 0, z2], rc, 0)
  ramp.tri([ax - rw, 0, z2], [ax - rw, y1, z1], [ax - rw, 0, z1], rc, 0)
  p.cols.push({ k: 'hull', pts: [ax - rw, 0, z1, ax + rw, 0, z1, ax - rw, y1, z1, ax + rw, y1, z1, ax - rw, 0, z2, ax + rw, 0, z2] })
  // 銅臺（代下 6:13）
  const px = cx(PLATFORM.u)
  const pz = cz(PLATFORM.v)
  const ps = cz(PLATFORM.s) / 2
  p.B('bronze', px - ps, px + ps, 0, cz(PLATFORM.h), pz - ps, pz + ps, '#ffffff')
  for (let k = 1; k <= 5; k++) p.B('bronze', px - ps, px + ps, 0, (k * cz(PLATFORM.h)) / 6, pz + ps, pz + ps + (6 - k) * 0.3, '#e8d8c8')
  // 銅海、盆座的碰撞
  p.cols.push({ k: 'cyl', p: [cx(SEA.u), cz(SEA.h + SEA.oxH) / 2, cz(SEA.v)], r: cz(SEA.r) + 0.2, hh: cz(SEA.h + SEA.oxH) / 2 })
  for (const u of BASES_U) for (const sg of [-1, 1]) p.col(cx(u) - cz(2), cx(u) + cz(2), 0, cz(3), sg * cz(BASE_V) - cz(2), sg * cz(BASE_V) + cz(2))
}

/* ---------------- G-3 王宮與俄斐勒城區 ---------------- */
function hall(p: Parts, x0: number, x1: number, z0: number, z1: number, h: number, doors: { side: 'n' | 's' | 'w' | 'e'; at: number; w: number; hh: number }[], color = STONE2, windows = 0) {
  const y0 = PALACE_Y
  const t = 1.2
  const sides: ['n' | 's' | 'w' | 'e', number, number, number][] = [
    ['n', z0, x0, x1],
    ['s', z1, x0, x1],
    ['w', x0, z0, z1],
    ['e', x1, z0, z1],
  ]
  for (const [sd, f, a, b] of sides) {
    const ds = doors.filter((d) => d.side === sd).sort((m, n) => m.at - n.at)
    let s = a
    const seg = (u0: number, u1: number, ya: number, yb: number, collide = true) =>
      sd === 'n' || sd === 's' ? p.B('stone', u0, u1, ya, yb, f - t / 2, f + t / 2, color, collide) : p.B('stone', f - t / 2, f + t / 2, ya, yb, u0, u1, color, collide)
    for (const d of ds) {
      seg(s, d.at - d.w / 2, y0, y0 + h)
      seg(d.at - d.w / 2, d.at + d.w / 2, y0 + d.hh, y0 + h)
      // 門框
      if (sd === 'n' || sd === 's') p.B('cedar', d.at - d.w / 2 - 0.25, d.at + d.w / 2 + 0.25, y0 + d.hh, y0 + d.hh + 0.4, f - t / 2 - 0.1, f + t / 2 + 0.1, '#9a6440', false)
      else p.B('cedar', f - t / 2 - 0.1, f + t / 2 + 0.1, y0 + d.hh, y0 + d.hh + 0.4, d.at - d.w / 2 - 0.25, d.at + d.w / 2 + 0.25, '#9a6440', false)
      s = d.at + d.w / 2
    }
    seg(s, b, y0, y0 + h)
    // 窗戶：三層，窗與窗相對（王上 7:4–5）
    for (let row = 0; row < windows; row++) {
      const wy = y0 + h * (0.3 + row * 0.22)
      for (let u = a + 3; u < b - 2; u += 4) {
        if (ds.some((d) => Math.abs(d.at - u) < d.w)) continue
        if (sd === 'n' || sd === 's') p.B('dark', u, u + 1, wy, wy + 1.3, f - t / 2 - 0.05, f + t / 2 + 0.05, '#000', false)
        else p.B('dark', f - t / 2 - 0.05, f + t / 2 + 0.05, wy, wy + 1.3, u, u + 1, '#000', false)
      }
    }
  }
  // 屋頂：香柏木板＋抹灰平頂
  p.B('roof', x0 - 0.8, x1 + 0.8, y0 + h, y0 + h + 0.6, z0 - 0.8, z1 + 0.8, '#cbbb9c', false)
  p.B('cedar', x0 - 0.9, x1 + 0.9, y0 + h - 0.35, y0 + h, z0 - 0.9, z1 + 0.9, '#7a4a2c', false)
}

function palace(p: Parts) {
  const y0 = PALACE_Y
  const pv = p.get('pave')
  // 王宮平台的鋪石路與院子
  pv.box(28, y0 - 0.04, (PAL.z0 + PAL.z1) / 2, 12, 0.08, PAL.z1 - PAL.z0, '#e3d9c4')
  pv.box(28, y0 - 0.05, 112, 120, 0.06, 130, '#d8cdb5')
  // 擋土牆（平台四周）
  const t = 2.4
  const deep = -24
  p.B('stone', PAL.x0 - t, PAL.x0, deep, y0, PAL.z0, PAL.z1, '#d6c9ad')
  p.B('stone', PAL.x1, PAL.x1 + t, deep, y0, PAL.z0, PAL.z1, '#d6c9ad')
  p.B('stone', PAL.x0 - t, PAL_GATE[0] - 4, deep, y0, PAL.z1, PAL.z1 + t, '#d6c9ad')
  p.B('stone', PAL_GATE[1] + 4, PAL.x1 + t, deep, y0, PAL.z1, PAL.z1 + t, '#d6c9ad')
  // 王宮的院牆（王上 7:12）
  wallWithGates(p, 'z', PAL.x0 - 1, PAL.z0, PAL.z1, [], y0, 2.6, 1.2)
  wallWithGates(p, 'z', PAL.x1 + 1, PAL.z0, PAL.z1, [], y0, 2.6, 1.2)
  // 南門：俄斐勒城門（兩座塔夾著門道，參照俄斐勒的主前 10 世紀城門建築；推測）
  const gz = PAL.z1 + 1.2
  wallWithGates(p, 'x', gz, PAL.x0 - t, PAL.x1 + t, [[PAL_GATE[0] - 4, PAL_GATE[1] + 4]], y0, 6, 2.4)
  for (const [a, b] of [[PAL_GATE[0] - 11, PAL_GATE[0] - 0.5], [PAL_GATE[1] + 0.5, PAL_GATE[1] + 11]]) {
    p.B('stone', a, b, deep, y0 + 9, gz - 5, gz + 5, '#e2d5ba')
    p.B('stone', a - 0.3, b + 0.3, y0 + 9, y0 + 9.6, gz - 5.3, gz + 5.3, '#efe4cc', false)
    for (let k = 0; k < 4; k++) p.B('stone', a + (k * (b - a)) / 3.4, a + (k * (b - a)) / 3.4 + 1.2, y0 + 9.6, y0 + 10.6, gz + 4.4, gz + 5.3, '#efe4cc', false)
  }
  p.B('stone', PAL_GATE[0] - 0.5, PAL_GATE[1] + 0.5, y0 + 6, y0 + 9, gz - 5, gz + 5, '#e2d5ba', false)
  // 城門外往下的斜坡路（台階）：從 y0 下到天然地面
  const zA = PAL.z1 + t + 3.8
  const gEnd = natural(28, zA + 18)
  const n = Math.max(1, Math.round((y0 - gEnd) / 0.16))
  for (let k = 1; k <= n; k++) {
    const top = y0 - (k - 1) * ((y0 - gEnd) / n)
    const z0 = zA + 3 + ((k - 1) * 18) / n
    p.B('stone', PAL_GATE[0] - 1, PAL_GATE[1] + 1, gEnd - 3, top, gz + 5, z0 + 18 / n, k % 2 ? '#ddd1b8' : '#d6c9ae', false)
    p.col(PAL_GATE[0] - 1, PAL_GATE[1] + 1, top - 0.6, top, z0, z0 + 18 / n)
  }
  p.col(PAL_GATE[0] - 1, PAL_GATE[1] + 1, y0 - 0.6, y0, PAL.z1 - 1, zA + 3)

  // 黎巴嫩林宮（王上 7:2–5）：100 × 50 × 30 肘，三行香柏木柱、每行十五根（7:3），三層窗
  const F = { x0: -42, x1: -42 + cz(100), z0: 140, z1: 140 + cz(50), h: cz(30) }
  hall(p, F.x0, F.x1, F.z0, F.z1, F.h, [
    { side: 'e', at: (F.z0 + F.z1) / 2, w: 3.2, hh: 5 },
    { side: 'n', at: -28, w: 3, hh: 4.5 },
    { side: 'n', at: -2, w: 3, hh: 4.5 },
  ], STONE2, 3)
  for (let r = 1; r <= 3; r++)
    for (let i = 0; i < 15; i++) {
      const x = F.x0 + ((i + 0.5) * (F.x1 - F.x0)) / 15
      const z = F.z0 + (r * (F.z1 - F.z0)) / 4
      p.cedarPillars.push({ x, y: y0, z, h: F.h - 0.4, r: 0.42 })
      p.cols.push({ k: 'cyl', p: [x, y0 + F.h / 2, z], r: 0.45, hh: F.h / 2 })
    }
  // 柱廊（7:6）：50 × 30 肘，前面有廊與柱（面向西邊的路）
  const H = { x0: 44, x1: 44 + cz(50), z0: 108, z1: 108 + cz(30), h: 9 }
  hall(p, H.x0, H.x1, H.z0, H.z1, H.h, [{ side: 'w', at: (H.z0 + H.z1) / 2, w: 4, hh: 5.5 }], STONE2, 1)
  p.B('roof', H.x0 - 5, H.x0, y0 + 6.2, y0 + 6.7, H.z0 + 1, H.z1 - 1, '#cbbb9c', false)
  p.B('cedar', H.x0 - 5.1, H.x0, y0 + 5.9, y0 + 6.2, H.z0 + 0.9, H.z1 - 0.9, '#7a4a2c', false)
  for (let i = 0; i < 6; i++) {
    const z = H.z0 + 2 + (i * (H.z1 - H.z0 - 4)) / 5
    p.cedarPillars.push({ x: H.x0 - 4.3, y: y0, z, h: 5.9, r: 0.32 })
    p.cols.push({ k: 'cyl', p: [H.x0 - 4.3, y0 + 3, z], r: 0.35, hh: 3 })
  }
  for (let r = 1; r <= 2; r++)
    for (let i = 1; i < 6; i++) p.cedarPillars.push({ x: H.x0 + (i * (H.x1 - H.x0)) / 6, y: y0, z: H.z0 + (r * (H.z1 - H.z0)) / 3, h: H.h - 0.3, r: 0.35 })
  // 審判廊（7:7）：寶座廊，香柏木遮蔽；裡面有象牙包金的寶座、六層台階、十二個小獅子（王上 10:18–20）
  const J = { x0: 44, x1: 44 + cz(30), z0: 76, z1: 76 + cz(30), h: 10 }
  hall(p, J.x0, J.x1, J.z0, J.z1, J.h, [{ side: 'w', at: (J.z0 + J.z1) / 2, w: 4, hh: 6 }], STONE2, 1)
  const tz = (J.z0 + J.z1) / 2
  for (let k = 0; k < 6; k++) {
    p.B('stone', J.x1 - 3.5 - (6 - k) * 0.35, J.x1 - 1, y0, y0 + (k + 1) * 0.18, tz - 2, tz + 2, '#efe6d6', false)
    for (const s of [-1, 1]) p.B('gold', J.x1 - 3.5 - (6 - k) * 0.35 + 0.05, J.x1 - 3.5 - (6 - k) * 0.35 + 0.3, y0 + (k + 1) * 0.18, y0 + (k + 1) * 0.18 + 0.4, tz + s * 1.85 - 0.12, tz + s * 1.85 + 0.12, '#ffffff', false)
  }
  p.B('stone', J.x1 - 2.4, J.x1 - 1.2, y0 + 1.08, y0 + 1.6, tz - 0.8, tz + 0.8, '#f6eee0', false)
  p.B('gold', J.x1 - 1.6, J.x1 - 1.2, y0 + 1.6, y0 + 3.2, tz - 0.8, tz + 0.8, '#ffffff', false)
  for (const s of [-1, 1]) p.B('gold', J.x1 - 2.4, J.x1 - 1.2, y0 + 1.6, y0 + 2.1, tz + s * 0.8 - 0.1, tz + s * 0.8 + 0.1, '#ffffff', false)
  p.col(J.x1 - 6, J.x1 - 1, y0, y0 + 1.6, tz - 2, tz + 2)
  // 內部香柏木護牆
  p.B('cedar', J.x0 + 0.62, J.x1 - 0.62, y0, y0 + J.h - 0.4, J.z0 + 0.6, J.z0 + 0.7, '#a86e44', false)
  p.B('cedar', J.x0 + 0.62, J.x1 - 0.62, y0, y0 + J.h - 0.4, J.z1 - 0.7, J.z1 - 0.6, '#a86e44', false)
  p.B('cedar', J.x1 - 0.7, J.x1 - 0.6, y0, y0 + J.h - 0.4, J.z0 + 0.6, J.z1 - 0.6, '#a86e44', false)
  // 王的宮室（7:8）：圍著內院的兩層樓房（不開放）
  const court = (x0: number, x1: number, z0: number, z1: number, h: number) => {
    const d = 7
    p.B('stone', x0, x1, y0, y0 + h, z0, z0 + d, STONE2)
    p.B('stone', x0, x1, y0, y0 + h, z1 - d, z1, STONE2)
    p.B('stone', x0, x0 + d, y0, y0 + h, z0 + d, z1 - d, STONE2)
    p.B('stone', x1 - d, x1, y0, y0 + h, z0 + d, z1 - d, STONE2)
    for (const [a, b, c, e] of [[x0, x1, z0, z0 + d], [x0, x1, z1 - d, z1], [x0, x0 + d, z0 + d, z1 - d], [x1 - d, x1, z0 + d, z1 - d]]) {
      p.B('roof', a - 0.3, b + 0.3, y0 + h, y0 + h + 0.4, c - 0.3, e + 0.3, '#cbbb9c', false)
    }
    for (let x = x0 + 3; x < x1 - 2; x += 4) {
      p.B('dark', x, x + 0.9, y0 + h * 0.62, y0 + h * 0.85, z1 - 0.05, z1 + 0.05, '#000', false)
      p.B('dark', x, x + 0.9, y0 + h * 0.62, y0 + h * 0.85, z0 - 0.05, z0 + 0.05, '#000', false)
    }
    p.B('dark', x1 - 0.05, x1 + 0.05, y0, y0 + 3.2, (z0 + z1) / 2 - 1.2, (z0 + z1) / 2 + 1.2, '#000', false)
  }
  court(-46, -8, 66, 104, 9)
  // 法老女兒的宮（7:8）
  court(-46, -14, 190, 226, 8)
}

/** 俄斐勒的城區：四室屋、平頂、城牆 */
function city(p: Parts) {
  let s = 77
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
  const houses: [number, number, number, number, number][] = []
  for (let k = 0; k < 900 && houses.length < 150; k++) {
    const x = -70 + r() * 200
    const z = PAL.z1 + 14 + r() * 260
    if (x > 16 && x < 40) continue // 街道
    if (Math.abs(x - 28) < 30 && z < PAL.z1 + 28) continue // 城門前的空地
    const w = 6 + r() * 5
    const d = 7 + r() * 5
    if (houses.some(([hx, hz, hw, hd]) => Math.abs(hx - x) < (hw + w) / 2 + 1.6 && Math.abs(hz - z) < (hd + d) / 2 + 1.6)) continue
    const g = [natural(x - w / 2, z - d / 2), natural(x + w / 2, z - d / 2), natural(x - w / 2, z + d / 2), natural(x + w / 2, z + d / 2)]
    if (Math.max(...g) - Math.min(...g) > 3.5) continue
    houses.push([x, z, w, d, r()])
  }
  const tones = ['#d9c8a8', '#cfbd9c', '#e0d2b6', '#c8b493', '#d4c4a4']
  for (const [x, z, w, d, q] of houses) {
    const g0 = Math.min(natural(x - w / 2, z - d / 2), natural(x + w / 2, z - d / 2), natural(x - w / 2, z + d / 2), natural(x + w / 2, z + d / 2))
    const g1 = Math.max(natural(x - w / 2, z - d / 2), natural(x + w / 2, z - d / 2), natural(x - w / 2, z + d / 2), natural(x + w / 2, z + d / 2))
    const h = 3 + (q > 0.7 ? 2.6 : 0)
    const top = g1 + h
    const col = tones[Math.floor(q * 97) % tones.length]
    // 石基＋抹灰的牆
    p.B('stone', x - w / 2, x + w / 2, g0 - 1, g1 + 0.6, z - d / 2, z + d / 2, '#bfb091', true)
    p.B('plaster', x - w / 2 + 0.05, x + w / 2 - 0.05, g1 + 0.6, top, z - d / 2 + 0.05, z + d / 2 - 0.05, col, false)
    p.col(x - w / 2, x + w / 2, g1, top, z - d / 2, z + d / 2)
    // 平頂（木樑＋泥頂）與矮牆（申 22:8）
    p.B('roof', x - w / 2 - 0.15, x + w / 2 + 0.15, top, top + 0.3, z - d / 2 - 0.15, z + d / 2 + 0.15, '#bfae8e', false)
    p.B('plaster', x - w / 2 - 0.15, x + w / 2 + 0.15, top + 0.3, top + 0.8, z - d / 2 - 0.15, z - d / 2 + 0.15, col, false)
    p.B('plaster', x - w / 2 - 0.15, x - w / 2 + 0.15, top + 0.3, top + 0.8, z - d / 2, z + d / 2 + 0.15, col, false)
    // 門（朝街道）
    const toward = x < 28 ? 1 : -1
    const dx = toward > 0 ? x + w / 2 : x - w / 2
    p.B('dark', dx - 0.06, dx + 0.06, g1 + 0.6, g1 + 2.4, z - 0.5, z + 0.5, '#000', false)
    // 木樑頭
    for (let k = 0; k < 4; k++) p.B('cedar', x - w / 2 + 0.6 + (k * (w - 1.2)) / 3, x - w / 2 + 0.85 + (k * (w - 1.2)) / 3, top - 0.25, top, z + d / 2, z + d / 2 + 0.25, '#5e4330', false)
    // 院子的矮牆
    if (q < 0.5) {
      const zc = z + d / 2 + 3
      p.B('stone', x - w / 2, x + w / 2, natural(x, zc) - 1, natural(x, zc) + 1.4, zc + 2.4, zc + 3, '#c4b596')
    }
  }
  // 東西兩道城牆（沿山坡的邊緣），每 40 m 一座塔
  for (const wx of [-74, 126]) {
    for (let z = PAL.z0 - 60; z < 520; z += 8) {
      const g = Math.min(natural(wx, z), natural(wx, z + 8))
      const top = Math.max(natural(wx, z), natural(wx, z + 8)) + 7
      p.B('stone', wx - 2, wx + 2, g - 3, top, z, z + 8.3, (z / 8) % 2 ? '#d1c2a2' : '#cabb9b')
      if (Math.round(z) % 40 === 0) p.B('stone', wx - 4, wx + 4, g - 3, top + 3, z, z + 8, '#d8caab')
    }
  }
  return houses.length
}

export interface Built {
  parts: Parts
  houses: number
}

export function buildAll(): Built {
  const p = new Parts()
  temple(p)
  courts(p)
  palace(p)
  const houses = city(p)
  return { parts: p, houses }
}
