/**
 * 希律聖殿的建築幾何（全部程序生成）。
 * 每種材質合併成一個 BufferGeometry（GB，見 Jerusalem/builders.ts），柱子另外輸出成 InstancedMesh 的位置表，
 * 物理碰撞輸出成簡單的方塊／凸包／圓柱清單。
 */
import * as THREE from 'three'
import { GB } from '../Jerusalem/builders'
import type { P } from '../Jerusalem/geo'
import { groundH } from './terrain'
import {
  ALTAR, AZ, C, CHEL, DG, MOUNT, NE, NW, PLAZA_Y, PORTICO_DEPTH, PRIEST_LINE, SE, SOREG, STAIR_FOOT_Z, STAIR_TOP_Z, STOA_DEPTH, STREET_Y, SW, TEMPLE, TG,
  TUNNEL_N, WC, Y1, Y2, Y3, Y4, cx, cz, southZ, tunnelY, westX,
} from './data'

export type MatKey = 'wall' | 'fine' | 'pave' | 'plaster' | 'wood' | 'tile' | 'gold' | 'goldIn' | 'bronze' | 'dark' | 'white' | 'altar' | 'silver' | 'ash'
export type Col =
  | { k: 'box'; p: [number, number, number]; h: [number, number, number]; ry?: number; rx?: number }
  | { k: 'hull'; pts: number[] }
  | { k: 'cyl'; p: [number, number, number]; r: number; hh: number }
export interface ColumnSpot {
  x: number
  y: number
  z: number
  h: number
}

export class Parts {
  g = new Map<MatKey, GB>()
  cols: Col[] = []
  columns = { royal: [] as ColumnSpot[], portico: [] as ColumnSpot[], court: [] as ColumnSpot[], facade: [] as ColumnSpot[] }
  /** 剖面模式時隱藏的部分（殿的南半、上層） */
  cutaway = new GB()
  steles: { x: number; z: number; ry: number }[] = []
  extra: { geo: THREE.BufferGeometry; mat: MatKey }[] = []
  get(k: MatKey) {
    let b = this.g.get(k)
    if (!b) this.g.set(k, (b = new GB()))
    return b
  }
  box(p: [number, number, number], h: [number, number, number], ry = 0, rx = 0) {
    this.cols.push({ k: 'box', p, h, ry, rx })
  }
}

/* ---------------- 共用小工具 ---------------- */

/** 平面多邊形（可挖洞），法線朝上，UV 用世界座標 */
export function flat(b: GB, contour: P[], holes: P[][], y: number, color: string) {
  const col = b.color(color)
  const all = [...contour, ...holes.flat()]
  const tris = THREE.ShapeUtils.triangulateShape(
    contour.map(([x, z]) => new THREE.Vector2(x, z)),
    holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z))),
  )
  for (const t of tris) {
    let [a, bb, c] = t
    const [ax, az] = all[a]
    const [bx, bz] = all[bb]
    const [qx, qz] = all[c]
    // 從上往下看要逆時針（法線 +y）：cross((b-a),(c-a)).y = dz1*dx2 - dx1*dz2
    if ((bz - az) * (qx - ax) - (bx - ax) * (qz - az) < 0) [bb, c] = [c, bb]
    const v0 = b.vertCount
    for (const k of [a, bb, c]) {
      const [x, z] = all[k]
      b.pos.push(x, y, z)
      b.nor.push(0, 1, 0)
      b.uv.push(x / 4, z / 4)
      b.col.push(col.r, col.g, col.b)
      b.base.push(y)
    }
    b.idx.push(v0, v0 + 1, v0 + 2)
  }
}

/** 一面直立的牆面（A→B，給定朝外的法線），可開矩形洞；depth > 0 時畫洞口的側面與頂面 */
export function wallFace(
  b: GB,
  A: P,
  B: P,
  y0: number,
  y1: number,
  out: [number, number],
  color: string,
  holes: { u0: number; u1: number; y0: number; y1: number }[] = [],
  depth = 0,
) {
  const col = b.color(color)
  const L = Math.hypot(B[0] - A[0], B[1] - A[1])
  const dx = (B[0] - A[0]) / L
  const dz = (B[1] - A[1]) / L
  // dir × up = (-dz, 0, dx)：若和朝外相反，就反過來走
  const flip = -dz * out[0] + dx * out[1] < 0
  const at = (u: number, y: number) => [A[0] + dx * u, y, A[1] + dz * u]
  const n = [out[0], 0, out[1]]
  const q = (u0: number, u1: number, ya: number, yb: number) => {
    if (u1 - u0 < 1e-3 || yb - ya < 1e-3) return
    if (!flip) b.quad(at(u0, ya), at(u1, ya), at(u1, yb), at(u0, yb), n, col, ya)
    else b.quad(at(u1, ya), at(u0, ya), at(u0, yb), at(u1, yb), n, col, ya)
  }
  let u = 0
  for (const h of [...holes].sort((p, q2) => p.u0 - q2.u0)) {
    q(u, h.u0, y0, y1)
    q(h.u0, h.u1, y0, h.y0)
    q(h.u0, h.u1, h.y1, y1)
    u = h.u1
    if (depth > 0) {
      // 洞口側面與頂面（往牆內 depth）
      const inx = -out[0] * depth
      const inz = -out[1] * depth
      const p0 = at(h.u0, 0)
      const p1 = at(h.u1, 0)
      const dk = b.color('#9a8c74')
      b.quad([p0[0] + inx, h.y0, p0[2] + inz], [p0[0], h.y0, p0[2]], [p0[0], h.y1, p0[2]], [p0[0] + inx, h.y1, p0[2] + inz], [dx * (flip ? -1 : 1), 0, dz * (flip ? -1 : 1)], dk, h.y0)
      b.quad([p1[0], h.y0, p1[2]], [p1[0] + inx, h.y0, p1[2] + inz], [p1[0] + inx, h.y1, p1[2] + inz], [p1[0], h.y1, p1[2]], [-dx * (flip ? -1 : 1), 0, -dz * (flip ? -1 : 1)], dk, h.y0)
      b.quad([p0[0], h.y1, p0[2]], [p1[0], h.y1, p1[2]], [p1[0] + inx, h.y1, p1[2] + inz], [p0[0] + inx, h.y1, p0[2] + inz], [0, -1, 0], dk, h.y0)
    }
  }
  q(u, L, y0, y1)
}

/** 半圓柱（台階用）：中心 (x, z)，朝 +x 的半圓 */
function halfDisc(b: GB, x: number, z: number, r: number, y0: number, y1: number, color: string, seg = 20) {
  const col = b.color(color)
  const pts: P[] = []
  for (let i = 0; i <= seg; i++) {
    const a = -Math.PI / 2 + (i / seg) * Math.PI
    pts.push([x + Math.cos(a) * r, z + Math.sin(a) * r])
  }
  for (let i = 0; i < seg; i++) {
    const [ax, az] = pts[i]
    const [bx, bz] = pts[i + 1]
    const am = -Math.PI / 2 + ((i + 0.5) / seg) * Math.PI
    b.quad([bx, y0, bz], [ax, y0, az], [ax, y1, az], [bx, y1, bz], [Math.cos(am), 0, Math.sin(am)], col, y0)
  }
  flat(b, pts, [], y1, color)
}

/** 直線台階（沿 +dir 方向往上）：起點中心 (x, z)，寬 w，n 級，每級踏面 t、級高 r。給 p 時每級加一個與畫面一致的碰撞方塊 */
function stairs(b: GB, x: number, z: number, dir: [number, number], w: number, n: number, t: number, r: number, y0: number, color: string, p?: Parts) {
  const rot = Math.atan2(-dir[1], dir[0]) // 讓 box 的本地 x 對齊 dir
  for (let i = 0; i < n; i++) {
    const d = (i + 0.5) * t
    const top = (i + 1) * r
    b.box(x + dir[0] * d, y0 - 0.3, z + dir[1] * d, t + 0.02, top + 0.3, w, i % 2 ? color : '#efe6d2', rot)
    // 踏面前緣的磨圓線腳（細石條）
    b.box(x + dir[0] * (i * t + 0.04), y0 + top - 0.05, z + dir[1] * (i * t + 0.04), 0.1, 0.06, w, '#f8f3e8', rot)
    if (p) p.box([x + dir[0] * d, y0 + (top - 0.3) / 2, z + dir[1] * d], [t / 2 + 0.01, (top + 0.3) / 2, w / 2], rot)
  }
}

/** 以 x = c 切多邊形，留下 keep 那一側（Sutherland–Hodgman） */
function clip(poly: P[], axis: 0 | 1, c: number, keepLess: boolean): P[] {
  const out: P[] = []
  const inside = (q: P) => (keepLess ? q[axis] <= c : q[axis] >= c)
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const ia = inside(a)
    const ib = inside(b)
    if (ia) out.push(a)
    if (ia !== ib) {
      const t = (c - a[axis]) / (b[axis] - a[axis])
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }
  return out
}
const hullOf = (poly: P[], y0: number, y1: number) => poly.flatMap(([x, z]) => [x, y0, z, x, y1, z])

/** 邊的座標系：u 沿著邊、v 往平台內 */
function edge(A: P, B: P) {
  const L = Math.hypot(B[0] - A[0], B[1] - A[1])
  const d: [number, number] = [(B[0] - A[0]) / L, (B[1] - A[1]) / L]
  let n: [number, number] = [-d[1], d[0]]
  const mx = (A[0] + B[0]) / 2
  const mz = (A[1] + B[1]) / 2
  if (n[0] * (20 - mx) + n[1] * (-20 - mz) < 0) n = [-n[0], -n[1]]
  const rot = Math.atan2(-d[1], d[0])
  /** 本地 +z 是否朝平台內側（線腳外挑方向用） */
  const inSign: 1 | -1 = n[0] * -d[1] + n[1] * d[0] > 0 ? 1 : -1
  const at = (u: number, v: number): P => [A[0] + d[0] * u + n[0] * v, A[1] + d[1] * u + n[1] * v]
  return { A, B, L, d, n, rot, at, inSign }
}

/**
 * 檐口線腳：沿 A→B（長 L、中心 (x, z)、旋轉 rot）的一組層層外挑的石條（下楣、齒飾、冠頂），
 * out 是往外挑的方向（本地 z 的正負），讓牆頂不再是一塊方塊
 */
function cornice(b: GB, x: number, y: number, z: number, L: number, rot: number, out: 1 | -1, scale = 1, dentils = true) {
  const cs = Math.cos(rot)
  const sn = Math.sin(rot)
  const at = (lx: number, lz: number): [number, number] => [x + lx * cs + lz * sn, z - lx * sn + lz * cs]
  const layers: [number, number, number, string][] = [
    // 高、外挑、厚、顏色
    [0.28, 0.12, 0.3, '#efe6d2'],
    [0.16, 0.22, 0.4, '#f7f1e4'],
    [0.32, 0.42, 0.62, '#efe6d2'],
    [0.14, 0.58, 0.8, '#fbf7ee'],
  ]
  let yy = y
  layers.forEach(([h, o, t], i) => {
    const [px, pz] = at(0, out * (o - t / 2) * scale)
    b.box(px, yy, pz, L, h * scale, t * scale, layers[i][3], rot)
    if (i === 1 && dentils) {
      // 齒飾
      const n = Math.floor(L / (0.42 * scale))
      for (let k = 0; k < n; k++) {
        const [dx, dz] = at(-L / 2 + (k + 0.5) * (L / n), out * (o + 0.06) * scale)
        b.box(dx, yy - 0.05 * scale, dz, 0.2 * scale, 0.2 * scale, 0.12 * scale, '#f4eee0', rot)
      }
    }
    yy += h * scale
  })
  return yy
}

/* ---------------- H-1 平台、擋土牆、南側入口 ---------------- */

const STONE = '#efe6d2'
const STONE2 = '#e6dbc3'
const FINE = '#f6f0e2'
const H_S = 17.4 // 皇家柱廊外牆頂
const H_P = 15.6 // 其他三面柱廊外牆頂

function mount(p: Parts) {
  const w = p.get('wall')
  const sides: [P, P, number][] = [
    [NW, NE, H_P],
    [NE, SE, H_P],
    [SE, SW, H_S],
    [SW, NW, H_P],
  ]
  for (const [A, B, top] of sides) {
    const e = edge(A, B)
    const out: [number, number] = [-e.n[0], -e.n[1]]
    const holes: { u0: number; u1: number; y0: number; y1: number }[] = []
    if (A === SE) {
      // 南牆：雙門（兩個門洞）、三門（三個門洞）
      const uOf = (x: number) => (SE[0] - x) / (SE[0] - SW[0]) * e.L
      const ud = uOf(DG.x)
      holes.push({ u0: ud - 6.2, u1: ud - 0.8, y0: PLAZA_Y, y1: PLAZA_Y + 7 }, { u0: ud + 0.8, u1: ud + 6.2, y0: PLAZA_Y, y1: PLAZA_Y + 7 })
      const ut = uOf(TG.x)
      for (const k of [-1, 0, 1]) holes.push({ u0: ut + k * 5.6 - 2.3, u1: ut + k * 5.6 + 2.3, y0: PLAZA_Y, y1: PLAZA_Y + 6.4 })
    }
    wallFace(w, A, B, -64, top, out, STONE, holes, A === SE ? 2.4 : 0)
    // 牆頂線腳、平台面以上的壁柱（考古出土的希律式壁柱牆）
    w.box((A[0] + B[0]) / 2 + out[0] * 0.3, top - 0.9, (A[1] + B[1]) / 2 + out[1] * 0.3, e.L + 1.2, 0.9, 0.6, FINE, e.rot)
    w.box((A[0] + B[0]) / 2 + out[0] * 0.15, -0.6, (A[1] + B[1]) / 2 + out[1] * 0.15, e.L + 0.6, 0.6, 0.3, FINE, e.rot)
    for (let u = 3; u < e.L - 2; u += 5.4) {
      const [x, z] = e.at(u, 0)
      w.box(x + out[0] * 0.18, 0, z + out[1] * 0.18, 1.1, top - 0.9, 0.36, STONE2, e.rot)
    }
  }
  // 東、北、西三面的門（米多特 1:3）
  outerGate(p, NE, SE, 0.555, 'shushan', H_P)
  outerGate(p, NW, NE, 0.62, 'tadi', H_P)
  outerGate(p, SW, NW, 0.5, 'kiponus', H_P)
  // 雙門中間的門柱（碰撞）
  p.box([DG.x, PLAZA_Y + 3.5, southZ(DG.x) - 1.2], [0.8, 3.5, 1.2], 0.043)
  // 門洞後面：三門封住（暗色）、雙門通往斜坡通道
  const dark = p.get('dark')
  const zt = southZ(TG.x)
  dark.box(TG.x, PLAZA_Y, zt - 2.6, 17, 6.4, 0.3, '#2a2119', 0.04)
  // 門洞上方的浮雕帶與拱（裝飾）
  const f = p.get('fine')
  for (const x of [DG.x - 3.5, DG.x + 3.5]) f.box(x, PLAZA_Y + 7, southZ(x) + 0.25, 6.4, 1.1, 0.5, FINE, 0.043)
  for (const k of [-1, 0, 1]) f.box(TG.x + k * 5.6, PLAZA_Y + 6.4, southZ(TG.x + k * 5.6) + 0.25, 5.6, 1, 0.5, FINE, 0.043)

  // 平台頂面：挖掉斜坡通道露天的一段
  const pv = p.get('pave')
  const hole: P[] = [
    [DG.x - DG.half, TUNNEL_N],
    [DG.x + DG.half, TUNNEL_N],
    [DG.x + DG.half, southZ(DG.x) - STOA_DEPTH - 0.5],
    [DG.x - DG.half, southZ(DG.x) - STOA_DEPTH - 0.5],
  ]
  flat(pv, MOUNT, [hole], 0, '#ffffff')

  // 平台的碰撞：三塊凸包（避開通道）
  const xa = DG.x - DG.half
  const xb = DG.x + DG.half
  p.cols.push({ k: 'hull', pts: hullOf(clip(MOUNT, 0, xa, true), -40, 0) })
  p.cols.push({ k: 'hull', pts: hullOf(clip(MOUNT, 0, xb, false), -40, 0) })
  p.cols.push({ k: 'hull', pts: hullOf(clip(clip(clip(MOUNT, 0, xa, false), 0, xb, true), 1, TUNNEL_N, true), -40, 0) })
  // 柱廊外牆（擋住不會掉下去）
  for (const [A, B, top] of sides) {
    const e = edge(A, B)
    const [x, z] = e.at(e.L / 2, 1.2)
    p.box([x, top / 2, z], [e.L / 2 + 2, top / 2, 1.2], e.rot)
  }

  // ---- 雙門後的斜坡通道 ----
  const zs = southZ(DG.x)
  const zc = zs - STOA_DEPTH // 柱廊前緣（通道頂蓋到這裡）
  const len = zs - TUNNEL_N
  const ang = Math.atan2(-PLAZA_Y, len)
  // 斜坡地面
  const ramp = p.get('pave')
  const segs = 12
  for (let i = 0; i < segs; i++) {
    const z0 = TUNNEL_N + (len * i) / segs
    const z1 = TUNNEL_N + (len * (i + 1)) / segs
    ramp.quad([xa, tunnelY(z1), z1], [xb, tunnelY(z1), z1], [xb, tunnelY(z0), z0], [xa, tunnelY(z0), z0], [0, Math.cos(ang), Math.sin(ang)], ramp.color('#d8ccb4'), -13)
  }
  p.box([DG.x, PLAZA_Y / 2 - 0.5, (TUNNEL_N + zs) / 2 + 0.6], [DG.half, 0.5, Math.hypot(len, PLAZA_Y) / 2 + 0.6], 0, ang)
  // 側牆
  wallFace(w, [xa, TUNNEL_N], [xa, zs], -16, 0, [1, 0], STONE2)
  wallFace(w, [xb, zs], [xb, TUNNEL_N], -16, 0, [-1, 0], STONE2)
  // 頂蓋（皇家柱廊底下）與中間一排柱子（雙門通道是兩條走道）
  const roof = p.get('fine')
  roof.quad([xa, -1.2, zc], [xb, -1.2, zc], [xb, -1.2, zs], [xa, -1.2, zs], [0, -1, 0], roof.color('#d9ceb6'), -1.2)
  for (let z = zc + 2; z < zs - 1; z += 6.5) {
    roof.box(DG.x, -1.6, z, 1.6, 0.4, 1.6, FINE)
    // 拱頂分隔
    roof.box(DG.x, -2.4, z, DG.half * 2, 1.2, 0.8, '#d4c8ae')
  }
  const pillars: number[] = []
  for (let z = zc + 2; z < zs - 2; z += 6.5) pillars.push(z)
  for (const z of pillars) {
    const y = tunnelY(z)
    p.columns.court.push({ x: DG.x, y, z, h: -1.6 - y })
    p.cols.push({ k: 'cyl', p: [DG.x, y + 3, z], r: 0.7, hh: 3.5 })
  }
  p.box([DG.x, -0.6, (zc + zs) / 2], [DG.half, 0.6, (zs - zc) / 2])
  // 露天段兩側的矮牆
  const par = p.get('fine')
  for (const x of [xa - 0.4, xb + 0.4]) {
    par.box(x, 0, (TUNNEL_N + zc) / 2, 0.8, 1.1, zc - TUNNEL_N, FINE)
    p.box([x, 0.6, (TUNNEL_N + zc) / 2], [0.4, 0.6, (zc - TUNNEL_N) / 2])
  }
  // 通道裡的照明：小油燈台（裝飾）
  void zc

  // ---- 南側台階（寬窄交替）與廣場 ----
  const st = p.get('fine')
  const nSt = 30
  const run = STAIR_FOOT_Z - STAIR_TOP_Z
  let acc = 0
  const treads: number[] = []
  for (let i = 0; i < nSt; i++) treads.push(i % 2 ? 0.35 : 1.25)
  const tot = treads.reduce((a, b) => a + b, 0)
  const rise = (PLAZA_Y - STREET_Y) / nSt
  for (let i = 0; i < nSt; i++) {
    const t = (treads[i] / tot) * run
    const z1 = STAIR_FOOT_Z - acc
    const z0 = z1 - t
    const y = STREET_Y + rise * (i + 1)
    // 大台階（雙門前）
    st.box(-20, y - 4, (z0 + z1) / 2, 66, 4, t + 0.02, i % 2 ? '#e2d6be' : '#ece2cd')
    // 三門前較窄的台階
    st.box(TG.x, y - 4, (z0 + z1) / 2, 34, 4, t + 0.02, i % 2 ? '#e2d6be' : '#ece2cd')
    // 踏面前緣（磨圓的石條，顏色較亮）
    st.box(-20, y - 0.06, z1 - 0.05, 66, 0.07, 0.12, '#f6efdf')
    st.box(TG.x, y - 0.06, z1 - 0.05, 34, 0.07, 0.12, '#f6efdf')
    acc += t
  }
  // 碰撞：寬窄交替的踏面（窄的只有 35 cm）角色控制器無法逐級自動上台階，改用通過踏面中線的斜面（與畫面誤差 < 12 cm）
  for (const [xc, hw] of [
    [-20, 33],
    [TG.x, 17],
  ]) {
    const pts: number[] = []
    for (const xx of [xc - hw, xc + hw]) pts.push(xx, STREET_Y + 0.04, STAIR_FOOT_Z, xx, PLAZA_Y + 0.04, STAIR_TOP_Z, xx, STREET_Y - 2, STAIR_FOOT_Z, xx, STREET_Y - 2, STAIR_TOP_Z)
    p.cols.push({ k: 'hull', pts })
  }
  // 台階兩側的擋牆
  for (const x of [-54, 14, TG.x - 18, TG.x + 18]) {
    // 擋牆跟著台階往上（分段），頂上有壓頂石
    const K = 12
    for (let k = 0; k < K; k++) {
      const za = STAIR_FOOT_Z - (run * k) / K
      const yTop = STREET_Y + ((PLAZA_Y - STREET_Y) * (k + 1)) / K + 1.0
      st.box(x, STREET_Y - 2, za - run / K / 2, 1.6, yTop - STREET_Y + 2, run / K + 0.02, STONE2)
      st.box(x, yTop, za - run / K / 2, 1.8, 0.18, run / K + 0.04, FINE)
    }
    const ang = Math.atan2(PLAZA_Y - STREET_Y, run)
    p.box([x, (PLAZA_Y + STREET_Y) / 2 + 0.3, (STAIR_TOP_Z + STAIR_FOOT_Z) / 2], [0.8, 1.0, Math.hypot(run, PLAZA_Y - STREET_Y) / 2], 0, ang)
  }
  // 廣場鋪石
  flat(pv, [[-70, STAIR_TOP_Z], [90, STAIR_TOP_Z], [90, southZ(90) + 0.5], [-70, southZ(-70) + 0.5]], [], PLAZA_Y + 0.02, '#f2ead8')
  // 廣場前的浸禮池（考古：南牆外有多個 mikveh；推測）
  const dk = p.get('dark')
  for (const x of [-64, 72]) {
    st.box(x, PLAZA_Y - 0.01, 244, 7, 0.05, 5, '#cfc2a8')
    dk.box(x, PLAZA_Y + 0.015, 244, 5, 0.02, 3, '#3d4a4c')
  }
}

/** 羅賓森拱門與西牆外的街道店鋪 */
function robinson(p: Parts) {
  const w = p.get('wall')
  const zA = 212
  const xw = westX(zA)
  const span = 15
  const wid = 15.5
  const pierX = xw - span - 2
  const gy = groundH(pierX, zA)
  // 橋墩
  w.box(pierX, gy - 2, zA, 4, -gy + 1.5, wid, STONE)
  // 拱：用擠出形狀（矩形減半圓）
  const sh = new THREE.Shape()
  sh.moveTo(0, -12)
  sh.lineTo(span, -12)
  sh.lineTo(span, 1.4)
  sh.lineTo(0, 1.4)
  sh.lineTo(0, -12)
  const hole = new THREE.Path()
  hole.moveTo(0, -12)
  hole.absarc(span / 2, -12, span / 2 - 0.01, Math.PI, 0, true)
  hole.lineTo(0, -12)
  sh.holes.push(hole)
  const geo = new THREE.ExtrudeGeometry(sh, { depth: wid, bevelEnabled: false, curveSegments: 16 })
  geo.translate(pierX + 2, 0, zA - wid / 2)
  p.extra.push({ geo, mat: 'wall' })
  // 往南下到街道的階梯（建在一串拱上）
  const top = 1.4
  const z0 = zA + wid / 2
  const n = 22
  for (let i = 0; i < n; i++) {
    const z = z0 + i * 2.4
    const y = top - ((top - groundH(pierX - 2, z0 + n * 2.4)) * (i + 1)) / n
    w.box(pierX - 1, groundH(pierX - 1, z) - 1, z + 1.2, 11, y - groundH(pierX - 1, z) + 1, 2.4, STONE2)
  }
  // 西牆腳下的街道店鋪（考古：希律街旁的小店）
  const pl = p.get('plaster')
  const dk = p.get('dark')
  for (let z = 40; z < 195; z += 7.5) {
    const x = westX(z) - 3.2
    const y = groundH(x - 4, z)
    pl.box(x, y - 0.5, z, 6, 4.6, 6.6, '#e4d6bc')
    dk.box(x - 3.02, y, z, 0.02, 2.4, 2, '#2c231b')
  }
  // 西牆外的街道鋪石
  const pv = p.get('pave')
  for (let z = 30; z < 300; z += 10) {
    const x = westX(Math.min(z, 222)) - 11
    pv.box(x, groundH(x, z) - 0.6, z + 5, 9, 0.7, 10, '#d8ccb4')
  }
}

/* ---------------- 柱廊 ---------------- */

function porticoes(p: Parts) {
  const s = p.get('fine')
  const wood = p.get('wood')
  const tile = p.get('tile')
  // 東、北、西：雙柱廊（約瑟夫：寬 30 肘、柱高 25 肘）
  const runs: [P, P, number, number][] = [
    [NW, NE, 0, 0],
    [NE, SE, PORTICO_DEPTH, STOA_DEPTH],
    [SW, NW, STOA_DEPTH, PORTICO_DEPTH],
  ]
  const D = PORTICO_DEPTH
  const colH = 25 * C
  for (const [A, B, cut0, cut1] of runs) {
    const e = edge(A, B)
    const u0 = cut0
    const u1 = e.L - cut1
    const len = u1 - u0
    const mid = e.at((u0 + u1) / 2, 0)
    const at = (v: number) => e.at((u0 + u1) / 2, v)
    void mid
    // 後牆（內面）
    const [bx, bz] = at(1.1)
    s.box(bx, 0, bz, len, H_P, 2, STONE2, e.rot)
    // 兩排柱子
    for (const v of [D * 0.5, D - 0.8]) {
      for (let u = u0 + 2.6; u < u1 - 1; u += 5.25) {
        const [x, z] = e.at(u, v)
        p.columns.portico.push({ x, y: 0, z, h: colH })
        p.cols.push({ k: 'cyl', p: [x, 3, z], r: 0.55, hh: 3 })
      }
      const [x, z] = at(v)
      s.box(x, colH, z, len, 1.2, 1.3, FINE, e.rot)
    }
    // 屋頂：雪松木天花板（下面）＋平頂
    const [rx, rz] = at(D / 2)
    wood.box(rx, colH + 1.2, rz, len, 0.35, D + 0.5, '#a07a55', e.rot)
    s.box(rx, colH + 1.55, rz, len, 0.9, D + 0.8, '#eadfca', e.rot)
    const [fx, fz] = at(D + 0.2)
    cornice(s, fx, colH + 1.3, fz, len, e.rot, e.inSign, 1, false)
    void tile
  }

  // 皇家柱廊（南）：四排柱、三條走道，中廊高
  const e = edge(SW, SE)
  const L = e.L
  const rows = [2.4, 11.4, 26.2, 35.4]
  const side = 16.6
  const nave = 32
  const mid = (v: number) => e.at(L / 2, v)
  const [b0x, b0z] = mid(1.1)
  s.box(b0x, 0, b0z, L - 0.4, H_S, 2.2, STONE2, e.rot)
  // 兩端的牆
  for (const u of [1, L - 1]) {
    const [x, z] = e.at(u, STOA_DEPTH / 2)
    s.box(x, 0, z, 2, side, STOA_DEPTH, STONE2, e.rot)
  }
  const rH = 10.6
  for (const v of rows.slice(1)) {
    for (let u = 4; u < L - 3; u += 6.85) {
      const [x, z] = e.at(u, v)
      // 通道露天段的上方不放柱子
      if (Math.abs(x - DG.x) < DG.half + 1 && v > 30) continue
      p.columns.royal.push({ x, y: 0, z, h: rH })
      p.cols.push({ k: 'cyl', p: [x, 3, z], r: 0.8, hh: 3 })
    }
    const [x, z] = mid(v)
    // 柱頂橫樑＋上面的牆
    s.box(x, rH, z, L - 4, 1.6, 1.6, FINE, e.rot)
  }
  // 前排上方的女兒牆到側廊屋頂
  {
    const [x, z] = mid(rows[3])
    s.box(x, rH + 1.6, z, L - 4, side - rH - 1.6, 1.2, FINE, e.rot)
    // 前排的楣樑、飾帶與檐口（齒飾）
    s.box(x, rH + 1.6, z, L - 4, 0.12, 1.5, '#f7f1e4', e.rot)
    s.box(x, side - 2.2, z, L - 4, 0.14, 1.45, '#f7f1e4', e.rot)
    cornice(s, x, side - 0.9, z, L - 2, e.rot, e.inSign, 1.3)
  }
  // 中廊高牆頂的檐口
  for (const v of [rows[1], rows[2]]) {
    const [x, z] = mid(v)
    cornice(s, x, nave - 1.2, z, L - 4, e.rot, (v === rows[1] ? -e.inSign : e.inSign) as 1 | -1, 1.1, false)
  }
  // 中廊高牆（高窗）
  for (const v of [rows[1], rows[2]]) {
    const [x, z] = mid(v)
    s.box(x, rH + 1.6, z, L - 4, side - rH - 1.6, 1.4, FINE, e.rot)
    // 高窗層：牆段＋窗洞（暗色）
    for (let u = 6; u < L - 4; u += 6.85) {
      const [px, pz] = e.at(u, v)
      s.box(px, side, pz, 2.6, nave - side, 1.4, FINE, e.rot)
      const [wx, wz] = e.at(u + 3.42, v)
      p.get('dark').box(wx, side + 6, wz, 3.6, 6, 0.6, '#2b2219', e.rot)
      s.box(wx, side, wz, 4.25, 6, 1.4, FINE, e.rot)
      s.box(wx, side + 12, wz, 4.25, nave - side - 12, 1.4, FINE, e.rot)
    }
  }
  // 屋頂：側廊平頂、中廊雙坡
  for (const [va, vb] of [
    [2.2, rows[1]],
    [rows[2], rows[3] + 0.6],
  ]) {
    const [x, z] = mid((va + vb) / 2)
    wood.box(x, side - 0.45, z, L - 4, 0.45, vb - va, '#9c7652', e.rot)
    s.box(x, side, z, L - 4, 0.6, vb - va, '#eadfca', e.rot)
  }
  {
    const [x, z] = mid((rows[1] + rows[2]) / 2)
    const w = rows[2] - rows[1] + 1.6
    wood.box(x, nave - 0.5, z, L - 4, 0.5, w, '#9c7652', e.rot)
    tile.gable(x, nave, z, L - 3, 3.6, w + 0.6, '#9a5a3c', e.rot)
    // 兩端的三角山牆（帶斜檐）
    for (const u of [2.2, L - 2.2]) {
      const [gx, gz] = e.at(u, (rows[1] + rows[2]) / 2)
      s.gable(gx, nave - 0.1, gz, 1.2, 3.4, w + 0.4, '#f4eee0', e.rot)
      s.box(gx, nave - 1.0, gz, 1.6, 0.9, w + 1.6, '#fbf7ee', e.rot)
    }
  }
  // 東南角的「殿頂」：柱廊東端加高的角樓（推測）
  {
    const [x, z] = e.at(L - 7, 9)
    s.box(x, 0, z, 12, nave + 2, 16, STONE2, e.rot)
    tile.box(x, nave + 2, z, 13, 0.8, 17, '#eee5d3', e.rot)
  }
}

/* ---------------- H-2 院落 ---------------- */

function courts(p: Parts) {
  const f = p.get('fine')
  const pv = p.get('pave')
  const bz = p.get('bronze')
  const g = p.get('gold')
  const dk = p.get('dark')
  const X = cx
  const Z = cz
  // ---- 矮欄（索雷格）：柱＋兩道橫木，留出台階的缺口 ----
  const sx0 = X(SOREG.w)
  const sx1 = X(SOREG.e)
  const sz = Z(SOREG.half)
  const wcMid = X((WC.w + WC.e) / 2)
  const gaps: { axis: 'x' | 'z'; at: number; c: number; w: number }[] = [
    { axis: 'z', at: sx1, c: 0, w: 16 }, // 東
    { axis: 'x', at: -sz, c: wcMid, w: 16 }, // 北
    { axis: 'x', at: sz, c: wcMid, w: 16 }, // 南
  ]
  const segs: [P, P][] = [
    [[sx0, -sz], [sx1, -sz]],
    [[sx1, -sz], [sx1, sz]],
    [[sx1, sz], [sx0, sz]],
    [[sx0, sz], [sx0, -sz]],
  ]
  const stele: { x: number; z: number; ry: number }[] = []
  for (const [A, B] of segs) {
    const L = Math.hypot(B[0] - A[0], B[1] - A[1])
    const dx = (B[0] - A[0]) / L
    const dz = (B[1] - A[1]) / L
    const rot = Math.atan2(-dz, dx)
    let runStart = 0
    const pieces: [number, number][] = []
    const gp = gaps.filter((q) => (q.axis === 'z' ? Math.abs(A[0] - q.at) < 0.1 && Math.abs(B[0] - q.at) < 0.1 : Math.abs(A[1] - q.at) < 0.1 && Math.abs(B[1] - q.at) < 0.1))
    const cuts = gp.map((q) => {
      const uc = q.axis === 'z' ? (q.c - A[1]) / dz : (q.c - A[0]) / dx
      return [uc - q.w / 2, uc + q.w / 2] as [number, number]
    })
    cuts.sort((a, b) => a[0] - b[0])
    for (const [c0, c1] of cuts) {
      pieces.push([runStart, c0])
      runStart = c1
    }
    pieces.push([runStart, L])
    for (const [u0, u1] of pieces) {
      const len = u1 - u0
      const mx = A[0] + dx * (u0 + len / 2)
      const mz = A[1] + dz * (u0 + len / 2)
      f.box(mx, 0.82, mz, len, 0.1, 0.16, '#efe7d6', rot)
      f.box(mx, 0.35, mz, len, 0.06, 0.1, '#efe7d6', rot)
      for (let u = u0; u <= u1; u += 1.25) f.box(A[0] + dx * u, 0, A[1] + dz * u, 0.14, 0.88, 0.14, '#e7dcc6', rot)
      p.box([mx, 0.6, mz], [len / 2, 0.6, 0.15], rot)
      // 警告石碑：每段的兩端
      for (const u of [u0 + 3, u1 - 3]) if (len > 10) stele.push({ x: A[0] + dx * u, z: A[1] + dz * u, ry: rot })
    }
  }
  p.steles = stele

  // ---- 赫爾平台（高 12 級）----
  const hx0 = X(AZ.w - CHEL)
  const hx1 = X(WC.e + CHEL)
  const hz = Z(AZ.half + CHEL)
  f.box((hx0 + hx1) / 2, 0, 0, hx1 - hx0, Y1, hz * 2, STONE2)
  flat(pv, [[hx0, -hz], [hx1, -hz], [hx1, hz], [hx0, hz]], [], Y1 + 0.01, '#ffffff')
  p.box([(hx0 + hx1) / 2, Y1 / 2, 0], [(hx1 - hx0) / 2, Y1 / 2, hz])
  // 台階：東、北、南
  const tread = 0.7
  const n = 12
  const r = Y1 / n
  stairs(f, hx1 + n * tread, 0, [-1, 0], 16, n, tread, r, 0, FINE, p)
  for (const sgn of [-1, 1]) stairs(f, wcMid, sgn * (hz + n * tread), [0, -sgn], 16, n, tread, r, 0, FINE, p)
  // 台階兩側的矮擋牆（有碰撞）
  for (const s2 of [-1, 1]) {
    f.box(hx1 + (n * tread) / 2, 0, s2 * 8.35, n * tread, Y1 + 0.5, 0.7, STONE2)
    p.box([hx1 + (n * tread) / 2, (Y1 + 0.5) / 2, s2 * 8.35], [(n * tread) / 2, (Y1 + 0.5) / 2, 0.35])
    for (const sgn of [-1, 1]) {
      f.box(wcMid + s2 * 8.35, 0, sgn * (hz + (n * tread) / 2), 0.7, Y1 + 0.5, n * tread, STONE2)
      p.box([wcMid + s2 * 8.35, (Y1 + 0.5) / 2, sgn * (hz + (n * tread) / 2)], [0.35, (Y1 + 0.5) / 2, (n * tread) / 2])
    }
  }

  // ---- 婦女院 ----
  const wx0 = X(WC.w)
  const wx1 = X(WC.e)
  const wz = Z(WC.half)
  const TOP = 21 // 外牆頂（約瑟夫：外面高 40 肘）
  const T = 2.4
  const gateW = 10 * C
  const gateH = 20 * C
  const wallC = '#efe7d6'
  // 東牆（正門）
  wallFace(f, [wx1, wz], [wx1, -wz], Y1, TOP, [1, 0], wallC, [{ u0: wz - gateW / 2, u1: wz + gateW / 2, y0: Y1, y1: Y1 + gateH }], T)
  wallFace(f, [wx1 - T, -wz], [wx1 - T, wz], Y1, TOP, [-1, 0], wallC, [{ u0: wz - gateW / 2, u1: wz + gateW / 2, y0: Y1, y1: Y1 + gateH }])
  f.box(wx1 - T / 2, TOP, 0, T, 0.01, wz * 2, wallC)
  // 北、南牆（各一門）
  for (const sgn of [-1, 1]) {
    const zo = sgn * wz
    const uc = wcMid - wx0
    const hole = [{ u0: uc - gateW / 2, u1: uc + gateW / 2, y0: Y1, y1: Y1 + gateH }]
    if (sgn < 0) {
      wallFace(f, [wx0, zo], [wx1, zo], Y1, TOP, [0, -1], wallC, hole, T)
      wallFace(f, [wx0, zo + T], [wx1, zo + T], Y1, TOP, [0, 1], wallC, hole)
    } else {
      wallFace(f, [wx0, zo], [wx1, zo], Y1, TOP, [0, 1], wallC, hole, T)
      wallFace(f, [wx0, zo - T], [wx1, zo - T], Y1, TOP, [0, -1], wallC, hole)
    }
    f.box((wx0 + wx1) / 2, TOP, zo - sgn * T / 2, wx1 - wx0, 0.01, T, wallC)
    // 碰撞：門的兩側
    const a0 = (wx0 + wcMid - gateW / 2) / 2
    const a1 = (wcMid + gateW / 2 + wx1) / 2
    p.box([a0, Y1 + 8, zo - sgn * T / 2], [(wcMid - gateW / 2 - wx0) / 2, 8, T / 2])
    p.box([a1, Y1 + 8, zo - sgn * T / 2], [(wx1 - wcMid - gateW / 2) / 2, 8, T / 2])
    // 門樓
    gateHouse(p, f, g, wcMid, zo + sgn * 0.6, 0, Y1, gateW, gateH)
  }
  p.box([wx1 - T / 2, Y1 + 8, -(wz + gateW / 2) / 2], [T / 2, 8, (wz - gateW / 2) / 2])
  p.box([wx1 - T / 2, Y1 + 8, (wz + gateW / 2) / 2], [T / 2, 8, (wz - gateW / 2) / 2])
  gateHouse(p, f, g, wx1 + 0.6, 0, Math.PI / 2, Y1, gateW, gateH)
  // 東門的哥林多銅門扇（約瑟夫：比包金的門更貴重；是否即「美門」有爭議）
  for (const sgn of [-1, 1]) bz.box(wx1 - T - 0.1, Y1, sgn * (gateW / 2 + 1.3), 0.12, gateH - 0.2, 2.6, '#e0a868', -sgn * 0.25)

  // 院內迴廊（北、南、東）與上層看臺
  const cw = 5.5
  const galH = 9
  for (const [ax, az, bx2, bz2, rot] of [
    [wx0 + 21, -wz + T + cw, wx1 - 21, -wz + T + cw, 0],
    [wx0 + 21, wz - T - cw, wx1 - 21, wz - T - cw, 0],
    [wx1 - T - cw, -wz + 21, wx1 - T - cw, wz - 21, Math.PI / 2],
  ] as [number, number, number, number, number][]) {
    const L = Math.hypot(bx2 - ax, bz2 - az)
    const dx = (bx2 - ax) / L
    const dz = (bz2 - az) / L
    const nCol = Math.floor(L / 4.6)
    const sp = L / nCol
    for (let k = 0; k <= nCol; k++) {
      const u = k * sp
      if (Math.abs(u - L / 2) < 3.4) continue // 門的正前方不放柱子
      const x = ax + dx * u
      const z = az + dz * u
      p.columns.court.push({ x, y: Y1, z, h: galH - 1 })
      p.cols.push({ k: 'cyl', p: [x, Y1 + 2, z], r: 0.45, hh: 2 })
    }
    const mx = (ax + bx2) / 2
    const mz = (az + bz2) / 2
    const ox = rot ? cw / 2 : 0
    const oz = rot ? 0 : Math.sign(az) * cw / 2
    f.box(mx, Y1 + galH - 1, mz, rot ? 1 : L, 1, rot ? L : 1, FINE)
    p.get('wood').box(mx + ox, Y1 + galH - 0.4, mz + oz, rot ? cw + 1 : L, 0.4, rot ? L : cw + 1, '#a47c56')
    f.box(mx + ox, Y1 + galH, mz + oz, rot ? cw + 1 : L, 0.5, rot ? L : cw + 1, '#eee5d3')
    // 看臺欄杆
    f.box(mx, Y1 + galH + 0.5, mz, rot ? 0.25 : L, 1.0, rot ? L : 0.25, FINE)
  }

  // 四角的房間（米多特 2:5：沒有屋頂，各 40 肘）
  const R = 40 * C
  for (const [sx, sz2] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const x0 = sx < 0 ? wx0 + 1 : wx1 - T - R
    const z0 = sz2 < 0 ? -wz + T : wz - T - R
    const hh = 8
    const doorU = R / 2
    // 面向院子的兩面牆有門
    const inX = sx < 0 ? x0 + R : x0
    const inZ = sz2 < 0 ? z0 + R : z0
    const door = [{ u0: doorU - 1.4, u1: doorU + 1.4, y0: Y1, y1: Y1 + 3.4 }]
    wallFace(f, [inX, z0], [inX, z0 + R], Y1, Y1 + hh, [sx < 0 ? 1 : -1, 0], '#ece3cf', door, 0.8)
    wallFace(f, [x0, inZ], [x0 + R, inZ], Y1, Y1 + hh, [0, sz2 < 0 ? 1 : -1], '#ece3cf', door, 0.8)
    f.box(inX - (sx < 0 ? 0.4 : -0.4), Y1 + hh, z0 + R / 2, 0.8, 0.5, R, FINE)
    f.box(x0 + R / 2, Y1 + hh, inZ - (sz2 < 0 ? 0.4 : -0.4), R, 0.5, 0.8, FINE)
    dk.box(x0 + R / 2, Y1 + 0.02, z0 + R / 2, R - 2, 0.02, R - 2, '#6a5d4a')
    p.box([x0 + R / 2, Y1 + hh / 2, z0 + R / 2], [R / 2, hh / 2, R / 2])
  }
  // 婦女院碰撞的西牆由內院東牆負責

  // ---- 十五級半圓台階與尼迦挪門 ----
  const nx = X(AZ.e)
  const n15 = 15
  const tr = 0.62
  const r0 = 4.5
  for (let i = 0; i < n15; i++) halfDisc(f, nx, 0, r0 + (n15 - i) * tr, Y1, Y1 + (i + 1) * ((Y2 - Y1) / n15), i % 2 ? '#efe7d6' : '#f6f0e3')
  // 碰撞：每一級一個半圓凸包（與畫面的台階一致）
  for (let i = 0; i < n15; i++) {
    const pts: number[] = []
    const R = r0 + (n15 - i) * tr
    const yt = Y1 + (i + 1) * ((Y2 - Y1) / n15)
    for (let k = 0; k <= 20; k++) {
      const a = -Math.PI / 2 + (k / 20) * Math.PI
      pts.push(nx + Math.cos(a) * R, Y1 - 0.5, Math.sin(a) * R, nx + Math.cos(a) * R, yt, Math.sin(a) * R)
    }
    for (const zz of [-R, R]) pts.push(nx - 1, Y1 - 0.5, zz, nx - 1, yt, zz)
    p.cols.push({ k: 'hull', pts })
  }
  // 唱詩的利未人站的台階前緣線腳
  for (let i = 0; i < n15; i++) {
    const R = r0 + (n15 - i) * tr
    const yt = Y1 + (i + 1) * ((Y2 - Y1) / n15)
    const col = f.color('#fbf7ee')
    for (let k = 0; k < 20; k++) {
      const a0 = -Math.PI / 2 + (k / 20) * Math.PI
      const a1 = -Math.PI / 2 + ((k + 1) / 20) * Math.PI
      const am = (a0 + a1) / 2
      f.quad([nx + Math.cos(a1) * (R + 0.03), yt - 0.06, Math.sin(a1) * (R + 0.03)], [nx + Math.cos(a0) * (R + 0.03), yt - 0.06, Math.sin(a0) * (R + 0.03)], [nx + Math.cos(a0) * (R + 0.03), yt + 0.005, Math.sin(a0) * (R + 0.03)], [nx + Math.cos(a1) * (R + 0.03), yt + 0.005, Math.sin(a1) * (R + 0.03)], [Math.cos(am), 0, Math.sin(am)], col, yt)
    }
  }

  // ---- 內院（祭司院＋以色列人院）----
  const ax0 = X(AZ.w)
  const ax1 = X(AZ.e)
  const az = Z(AZ.half)
  const TA = 3
  const nGateW = 10 * C
  const nGateH = 20 * C
  // 東牆＝尼迦挪門
  wallFace(f, [ax1 + TA / 2, az], [ax1 + TA / 2, -az], Y1, TOP, [1, 0], wallC, [{ u0: az - nGateW / 2, u1: az + nGateW / 2, y0: Y2, y1: Y2 + nGateH }], TA)
  wallFace(f, [ax1 - TA / 2, -az], [ax1 - TA / 2, az], Y2, TOP, [-1, 0], wallC, [{ u0: az - nGateW / 2, u1: az + nGateW / 2, y0: Y2, y1: Y2 + nGateH }])
  f.box(ax1, TOP, 0, TA, 0.01, az * 2, wallC)
  f.box(ax1, Y1, 0, TA, Y2 - Y1, nGateW, FINE) // 門檻
  p.box([ax1, Y1 + 8, -(az + nGateW / 2) / 2], [TA / 2, 9, (az - nGateW / 2) / 2])
  p.box([ax1, Y1 + 8, (az + nGateW / 2) / 2], [TA / 2, 9, (az - nGateW / 2) / 2])
  // 尼迦挪門樓＋銅門扇
  gateHouse(p, f, g, ax1 + TA / 2 + 0.5, 0, Math.PI / 2, Y2, nGateW, nGateH, 30, Y1)
  for (const sgn of [-1, 1]) bz.box(ax1 - TA / 2 - 0.15, Y2, sgn * (nGateW / 2 + 1.3), 0.14, nGateH - 0.15, 2.6, '#f0b870', sgn * 0.3)
  // 北、南、西牆（外面從赫爾起算）
  for (const sgn of [-1, 1]) {
    wallFace(f, [ax0, sgn * az], [ax1, sgn * az], Y1, TOP, [0, sgn], wallC)
    wallFace(f, [ax0, sgn * (az - TA)], [ax1, sgn * (az - TA)], Y3, TOP, [0, -sgn], wallC)
    f.box((ax0 + ax1) / 2, TOP, sgn * (az - TA / 2), ax1 - ax0, 0.01, TA, wallC)
    p.box([(ax0 + ax1) / 2, TOP / 2, sgn * (az - TA / 2)], [(ax1 - ax0) / 2, TOP / 2, TA / 2])
    // 三座門樓（米多特 1:4–5；不能通行）
    for (const k of [0.22, 0.5, 0.78]) {
      const gx = ax0 + (ax1 - ax0) * k
      gateHouse(p, f, g, gx, sgn * (az + 0.6), 0, Y1, nGateW, nGateH)
      // 關著的門扇（這些門通往內院的高處，玩家不能從這裡進去）
      for (const k of [-1, 1]) {
        // 米多特 2:3：除了尼迦挪門，所有的門都包金
        g.box(gx + k * nGateW / 4, Y1, sgn * (az + 0.05), nGateW / 2 - 0.04, nGateH, 0.1, '#d9a948')
        for (const yy of [0.3, 0.5, 0.7]) g.box(gx + k * nGateW / 4, Y1 + nGateH * yy, sgn * (az + 0.11), nGateW / 2 - 0.3, 0.12, 0.04, '#f0c86a')
      }
      dk.box(gx, Y1, sgn * (az + 0.03), nGateW, nGateH, 0.05, '#2d241b')
    }
  }
  wallFace(f, [ax0, -az], [ax0, az], Y1, TOP, [-1, 0], wallC)
  wallFace(f, [ax0 + TA, az], [ax0 + TA, -az], Y3, TOP, [1, 0], wallC)
  p.box([ax0 + TA / 2, TOP / 2, 0], [TA / 2, TOP / 2, az])
  // 牆頂的線腳
  for (const sgn of [-1, 1]) f.box((ax0 + wx1) / 2, TOP - 0.8, sgn * (az + 0.25), wx1 - ax0 + 0.5, 0.8, 0.5, FINE)

  // 地面
  const ix = X(PRIEST_LINE)
  f.box((ix + ax1) / 2 + 0.7, Y1, 0, ax1 - ix + 1.4, Y2 - Y1, az * 2 - TA * 2, STONE2)
  flat(pv, [[ix, -az + TA], [ax1, -az + TA], [ax1, az - TA], [ix, az - TA]], [], Y2 + 0.01, '#ffffff')
  p.box([(ix + ax1) / 2 + 0.7, (Y1 + Y2) / 2, 0], [(ax1 - ix) / 2 + 0.7, (Y2 - Y1) / 2, az - TA])
  f.box((ax0 + ix) / 2, Y1, 0, ix - ax0, Y3 - Y1, az * 2 - TA * 2, STONE2)
  flat(pv, [[ax0 + TA, -az + TA], [ix, -az + TA], [ix, az - TA], [ax0 + TA, az - TA]], [], Y3 + 0.01, '#f4efe4')
  // 以色列人院與祭司院之間：一肘高的欄杆＋講台（dukhan）的三級台階
  f.box(ix - 0.6, Y2, 0, 1.2, Y3 - Y2, az * 2 - TA * 2, FINE)
  f.box(ix + 0.3, Y2, 0, 0.3, 1 * C + 0.4, az * 2 - TA * 2, '#efe7d6')
  p.box([ix + 0.3, Y2 + 1.5, 0], [0.3, 1.5, az - TA])

  // ---- 祭壇：見 altar()（米多特 3:1–4）----
  const A0 = X(ALTAR.x)
  altar(p, A0)
  // ---- 宰牲處（祭壇北邊）：地上的環、短柱與橫樑上的鉤子、大理石桌 ----
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 6; j++) bz.box(A0 - 8 * C + i * 5 * C, Y3, -18 * C - j * 3.2 * C, 0.5, 0.06, 0.5, '#5a4a3a')
  for (let i = 0; i < 8; i++) {
    const x = A0 - 10 * C + (i % 4) * 7 * C
    const z = -40 * C - Math.floor(i / 4) * 8 * C
    f.box(x, Y3, z, 0.5, 2.6, 0.5, FINE)
    p.get('wood').box(x, Y3 + 2.6, z, 2.6, 0.22, 0.22, '#7a5a3c')
    for (const o of [-1, -0.4, 0.4, 1]) bz.box(x + o, Y3 + 2.2, z, 0.05, 0.4, 0.05, '#3a3a3a')
    p.get('white').box(x + 1.8, Y3, z + 2.6, 1.6, 0.9, 0.9, '#f2efe8')
  }

  // ---- H-3 殿 ----
  temple(p)
}

/**
 * 燔祭壇（米多特 3:1–4；塔米德 2）：
 * - 底座（yesod）高 1 肘、往內收 1 肘：只沿北面與西面整條，南面與東面各只佔 1 肘（3:1）。
 * - 圍台（sovev）：再升 5 肘、收 1 肘，祭司在這一圈窄台上彈血；壇身中間圍一道紅線，分上下的血（3:1）。
 * - 上段 28 肘見方再升 3 肘到壇頂；四角各一肘見方、一肘高的角（總高 10 肘）；角內一肘是祭司走道，中間 24 肘是火的地方。
 * - 西南角有兩個細孔讓血與奠酒流到底座（3:2），角上兩個銀碗（住棚 4:9，奠水與奠酒）。
 * - 南邊斜坡 32 × 16 肘（3:3）；壇與斜坡都用伯哈基琳谷沒有被鐵碰過的整塊石頭，一年刷兩次石灰（3:4）。
 * - 壇頂：東邊的大柴堆（maarakha gedola）、西南的燒香炭火堆、中間的灰堆（tapuach；塔米德 2:2–5）。
 */
function altar(p: Parts, A0: number) {
  const al = p.get('altar')
  const ash = p.get('ash')
  const sv = p.get('silver')
  const wd = p.get('wood')
  const H = (n: number) => Y3 + n * C
  const LIME = '#f1ece2'
  const LIME2 = '#ebe4d6'
  const SOOT = '#cfc6b6'
  // 底座：北面、西面整條；南、東各一肘
  const yesod: [number, number, number, number][] = [
    [-16, -16, 16, -15], // 北（x0, z0, x1, z1；肘，相對壇心）
    [-16, -15, -15, 16], // 西
    [-15, 15, -14, 16], // 南（只一肘）
    [15, -15, 16, -14], // 東（只一肘）
  ]
  for (const [x0, z0, x1, z1] of yesod) {
    const cxm = A0 + ((x0 + x1) / 2) * C
    const czm = ((z0 + z1) / 2) * C
    al.box(cxm, Y3, czm, (x1 - x0) * C, C, (z1 - z0) * C, LIME2)
    p.box([cxm, H(0.5), czm], [((x1 - x0) / 2) * C, C / 2, ((z1 - z0) / 2) * C])
  }
  // 下段（到圍台）30 × 30，高 6 肘；底下一層略寬的石灰線
  al.box(A0, Y3, 0, 30 * C, 6 * C, 30 * C, LIME)
  p.box([A0, H(3), 0], [15 * C, 3 * C, 15 * C])
  // 紅線（壇身的正中，5 肘高）
  al.box(A0, H(5) - 0.08, 0, 30 * C + 0.05, 0.16, 30 * C + 0.05, '#8a2c22')
  // 圍台的石邊（一圈略突出的壓頂石）
  al.box(A0, H(6) - 0.12, 0, 30 * C + 0.12, 0.12, 30 * C + 0.12, LIME2)
  // 上段 28 × 28，再升 3 肘；越往上越被煙燻
  al.box(A0, H(6), 0, 28 * C, 2 * C, 28 * C, LIME2)
  al.box(A0, H(8), 0, 28 * C, C, 28 * C, SOOT)
  p.box([A0, H(7.5), 0], [14 * C, 1.5 * C, 14 * C])
  // 四角的角：一肘見方、一肘高，頂上略收（粗石堆成）
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const hx = A0 + sx * 13.5 * C
    const hz = sz * 13.5 * C
    al.box(hx, H(9), hz, C, 0.7 * C, C, SOOT)
    al.box(hx, H(9.7), hz, 0.8 * C, 0.3 * C, 0.8 * C, '#c4baa8')
    p.box([hx, H(9.5), hz], [C / 2, C / 2, C / 2])
  }
  // 西南角：角上兩個銀碗（東邊的盛酒、西邊的盛水；住棚 4:9），角下兩個細孔
  {
    const hx = A0 - 12.4 * C
    const hz = 12.4 * C
    for (const [dx, r] of [
      [-0.35, 0.2],
      [0.35, 0.17],
    ] as const) {
      sv.cyl(hx + dx, H(9), hz, r * 0.7, 0.06, '#d9dadc', 12, r * 0.7)
      sv.cyl(hx + dx, H(9) + 0.06, hz, r * 0.75, 0.2, '#e4e5e7', 12, r)
      ash.cyl(hx + dx, H(9) + 0.2, hz, r * 0.85, 0.01, '#2a1410', 12, r * 0.85)
    }
    for (const dz of [-0.3, 0.3]) ash.box(A0 - 15 * C - 0.02, H(1) + 0.15, 14.4 * C + dz, 0.04, 0.1, 0.1, '#1a1410')
  }
  // 南邊的斜坡：32 肘長、16 肘寬，從院子地面升到壇頂（9 肘）
  {
    const z0 = 14 * C // 斜坡頂接到上段的南面
    const z1 = 16 * C + 32 * C
    const hw = 8 * C
    const ytop = H(9)
    const col = al.color(LIME2)
    const L = z1 - z0
    const n = [0, L, ytop - Y3]
    const nl = Math.hypot(n[1], n[2])
    al.quad([A0 - hw, Y3, z1], [A0 + hw, Y3, z1], [A0 + hw, ytop, z0], [A0 - hw, ytop, z0], [0, n[1] / nl, n[2] / nl], col, Y3)
    for (const sx of [-1, 1]) {
      const xx = A0 + sx * hw
      if (sx > 0) al.tri([xx, Y3, z1], [xx, Y3, z0], [xx, ytop, z0], col, Y3)
      else al.tri([xx, Y3, z0], [xx, Y3, z1], [xx, ytop, z0], col, Y3)
    }
    // 斜坡兩側的矮護邊（推測）與坡面上的橫向防滑石條（坡面撒鹽防滑，塔米德 2:2 等；石條為推測）
    for (let i = 1; i < 16; i++) {
      const t = i / 16
      const zz = z1 - (z1 - z0) * t
      const yy = Y3 + (ytop - Y3) * t
      al.box(A0, yy - 0.02, zz, 2 * hw - 0.3, 0.05, 0.12, '#e2dacb')
    }
    // 碰撞：一塊貼齊坡面的斜板（rx：+z 往下）
    const ang = Math.atan2(ytop - Y3, L)
    const len = Math.hypot(L, ytop - Y3)
    const th = 0.6
    const mz = (z0 + z1) / 2
    const my = (Y3 + ytop) / 2
    p.box([A0, my - (Math.cos(ang) * th) / 2, mz - (Math.sin(ang) * th) / 2], [hw, th / 2, len / 2], 0, ang)
    // 斜坡下面實心（側面以下）
    p.box([A0, Y3 + (ytop - Y3) * 0.25, z0 + L * 0.75], [hw, (ytop - Y3) * 0.25, L * 0.25 - 0.3])
  }
  // 壇頂：中間的灰堆（蘋果形），四周的走道
  ash.dome(A0 - 1 * C, H(9), 0, 2.2, '#6d6660', 14, 5, 0.55)
  ash.dome(A0 - 1 * C + 1.2, H(9), 0.9, 1.2, '#8a837a', 10, 4, 0.5)
  // 東邊的大柴堆：無花果木、核桃木、松木（塔米德 2:3），井字交疊
  const logs = (x: number, z: number, w: number, layers: number, n: number, r: number) => {
    for (let L = 0; L < layers; L++) {
      const alongX = L % 2 === 0
      for (let i = 0; i < n; i++) {
        const o = (i - (n - 1) / 2) * (w / n)
        const cxl = alongX ? x : x + o
        const czl = alongX ? z + o : z
        const y = H(9) + r + L * r * 1.85
        const len = w * (0.9 + ((i * 7 + L * 3) % 5) * 0.04)
        const tone = ['#5a3e26', '#6b4a2e', '#4a3220', '#7a5634'][(i + L) % 4]
        // 一根原木：八角柱，沿 x 或 z 放
        const seg = 7
        const col = wd.color(tone)
        for (let k = 0; k < seg; k++) {
          const a0 = (k / seg) * Math.PI * 2
          const a1 = ((k + 1) / seg) * Math.PI * 2
          const am = (a0 + a1) / 2
          const P = (a: number, s2: number) => (alongX ? [cxl + s2 * len / 2, y + Math.sin(a) * r, czl + Math.cos(a) * r] : [cxl + Math.cos(a) * r, y + Math.sin(a) * r, czl + s2 * len / 2])
          const nn = alongX ? [0, Math.sin(am), Math.cos(am)] : [Math.cos(am), Math.sin(am), 0]
          if (alongX) wd.quad(P(a0, -1), P(a0, 1), P(a1, 1), P(a1, -1), nn, col, H(9))
          else wd.quad(P(a1, -1), P(a1, 1), P(a0, 1), P(a0, -1), nn, col, H(9))
        }
      }
    }
  }
  logs(A0 + 6 * C, 0, 4.2, 4, 6, 0.13)
  // 西南：燒香用的炭火堆（第二堆）
  logs(A0 - 6 * C, 6 * C, 1.6, 3, 4, 0.09)
  // 壇頂地面的灰燼與炭
  ash.box(A0 + 6 * C, H(9), 0, 5, 0.04, 5, '#3a3430')
  ash.box(A0 - 6 * C, H(9), 6 * C, 2, 0.03, 2, '#3a3430')
}

/** 門樓：門洞兩側的高塔、頂上的線腳（rot = 0 時正面朝 z） */
function gateHouse(p: Parts, f: GB, g: GB, x: number, z: number, rot: number, y0: number, gw: number, gh: number, top = 24, yTower = y0) {
  const cs = Math.cos(rot)
  const sn = Math.sin(rot)
  const P = (u: number, v: number): [number, number] => [x + u * cs + v * sn, z - u * sn + v * cs]
  for (const s of [-1, 1]) {
    const [px, pz] = P(s * (gw / 2 + 2.2), 0)
    f.box(px, yTower, pz, 4.4, top - yTower, 3.4, '#f2ebdc', rot)
    p.box([px, (yTower + top) / 2, pz], [2.2, (top - yTower) / 2, 1.7], rot)
    // 門樓的壁柱與柱頭線腳
    for (const e2 of [-1, 1]) {
      const [qx, qz] = P(s * (gw / 2 + 2.2) + e2 * 1.75, 0)
      const [ox, oz] = [-sn * 1.78, -cs * 1.78]
      for (const k of [1, -1]) {
        f.box(qx + ox * k, yTower, qz + oz * k, 0.7, top - yTower - 1.2, 0.12, '#f7f1e4', rot)
        f.box(qx + ox * k, top - 1.2, qz + oz * k, 0.95, 0.35, 0.2, '#fbf6ea', rot)
      }
    }
  }
  const [lx, lz] = P(0, 0)
  f.box(lx, y0 + gh, lz, gw + 0.2, top - y0 - gh, 3.4, '#f2ebdc', rot)
  f.box(lx, top, lz, gw + 10, 1, 4.2, FINE, rot)
  // 門框包金
  g.box(lx, y0 + gh, lz, gw + 0.6, 0.5, 3.5, '#e8b850', rot)
  gateDetail(p, f, P, rot, y0, gw, gh, top, gw / 2 + 4.4, 1.7)
}

/**
 * 門樓的細部（兩個門面都做）：三道線腳的門框（側柱＋楣樑）、楣樑上的玫瑰花飾帶、
 * 上層房間（約瑟夫：門上有像塔一樣的房間，高過 40 肘）的窗、頂上的階梯形雉堞（照 Holyland Model）。
 * P(u, v)：門樓本地座標 → 世界；hw：門樓半寬；D：門面到中線的距離。地面高度的側柱有一致的碰撞。
 */
function gateDetail(p: Parts, f: GB, P: (u: number, v: number) => [number, number], rot: number, y0: number, gw: number, gh: number, top: number, hw: number, D: number, faces = [-1, 1], merlonV = 1.85) {
  const dk = p.get('dark')
  // 門框、楣樑、花飾、窗框用光滑的抹面石（與琢邊方石的牆面分得出來）
  const tr = p.get('white')
  for (const face of faces) {
    // 側柱（三道退階線腳）
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const w = 0.36
        const u = s * (gw / 2 + w / 2 + i * w)
        const t = 0.36 - i * 0.1
        const [jx, jz] = P(u, face * (D + t / 2))
        tr.box(jx, y0, jz, w, gh + 0.3 + i * 0.32, t, i === 1 ? '#efe7d7' : '#f8f2e6', rot)
      }
      // 碰撞：側柱合成一塊（只在門洞外側，不擋通道）
      const [cxx, czz] = P(s * (gw / 2 + 0.54), face * (D + 0.18))
      p.box([cxx, y0 + (gh + 0.3) / 2, czz], [0.54, (gh + 0.3) / 2, 0.18], rot)
      // 門檻兩端的護角石
      const [bx, bz2] = P(s * (gw / 2 + 0.2), face * (D + 0.25))
      tr.box(bx, y0, bz2, 0.4, 0.5, 0.5, '#e4dccb', rot)
      p.box([bx, y0 + 0.25, bz2], [0.2, 0.25, 0.25], rot)
    }
    // 楣樑：三道線腳往外挑
    for (let i = 0; i < 3; i++) {
      const [lx, lz] = P(0, face * (D + 0.06 + i * 0.07))
      tr.box(lx, y0 + gh + 0.3 + i * 0.3, lz, gw + 2.4 - (2 - i) * 0.25, 0.3, 0.2 + i * 0.2, i === 2 ? '#fbf6ea' : '#f3ecdc', rot)
    }
    // 楣樑上的飾帶：圓形玫瑰花飾（考古所見第二聖殿時期的石雕紋樣）
    for (let k = -3; k <= 3; k++) {
      const [rx, rz] = P(k * ((gw + 1.6) / 7), face * (D + 0.12))
      tr.box(rx, y0 + gh + 1.35, rz, 0.42, 0.42, 0.12, '#fffaf0', rot + Math.PI / 4)
    }
    // 上層房間的窗：三扇（中間較大），窗框＋暗色窗洞＋窗台
    const wy = y0 + gh + (top - y0 - gh) * 0.42
    for (const u of [-hw * 0.58, 0, hw * 0.58]) {
      const big = u === 0
      const ww = big ? 1.3 : 0.9
      const wh = big ? 2.4 : 1.8
      const [wx, wz] = P(u, face * (D + 0.02))
      dk.box(wx, wy, wz, ww, wh, 0.05, '#1d1812', rot)
      const [fx, fz] = P(u, face * (D + 0.07))
      tr.box(fx, wy - 0.25, fz, ww + 0.5, 0.25, 0.22, '#fbf6ea', rot)
      tr.box(fx, wy + wh, fz, ww + 0.5, 0.3, 0.18, '#fbf6ea', rot)
      for (const s of [-1, 1]) {
        const [sx2, sz2] = P(u + s * (ww / 2 + 0.11), face * (D + 0.06))
        tr.box(sx2, wy, sz2, 0.22, wh, 0.12, '#f5efe2', rot)
      }
    }
    // 頂上的階梯形雉堞（兩層）
    for (let u = -hw - 0.3; u <= hw + 0.31; u += 1.2) {
      const [mx, mz] = P(u, face * merlonV)
      f.box(mx, top + 1, mz, 0.8, 0.55, 0.5, FINE, rot)
      f.box(mx, top + 1.55, mz, 0.45, 0.4, 0.5, FINE, rot)
    }
  }
}

/**
 * 聖殿山外牆的門（米多特 1:3：南面兩個戶勒門、西面基波努門、北面泰迪門、東面門上刻著書珊城）。
 * 牆外的門面：凸出的門樓、包金的門扇（米多特 2:3：除了尼迦挪門，所有的門都包金）、三道線腳門框、上層的窗與雉堞。
 * 書珊門楣上方加書珊城的浮雕（位置與樣子推測）；泰迪門是兩塊石頭互相斜靠成三角形的門楣（米多特 2:? 傳統描述，見卡片）。
 * 門扇關著；牆內柱廊的後牆上也畫同一個門（關著）。
 */
function outerGate(p: Parts, A: P, B: P, uf: number, kind: 'shushan' | 'tadi' | 'kiponus', yTop: number) {
  const e = edge(A, B)
  const f = p.get('fine')
  const g = p.get('gold')
  const dk = p.get('dark')
  const u0 = e.L * uf
  const gw = 10 * C
  const gh = 20 * C
  const y0 = 0
  const outS = -e.inSign // 本地 +z 朝外 = outS
  for (const side of ['out', 'in'] as const) {
    // out：外牆面（v = 0 往外）；in：柱廊後牆的內面（v = 2.1 往內）
    const base = side === 'out' ? 0 : 2.1
    const dir = side === 'out' ? -1 : 1 // 沿 n 的方向
    const P = (u: number, v: number): [number, number] => e.at(u0 + u, base + dir * v)
    const r = e.rot
    const zs = side === 'out' ? outS : -outS // 本地 z 往這一面外側的正負
    const box = (b: GB, u: number, v: number, y: number, w: number, h: number, d: number, col: string) => {
      const [x, z] = P(u, v)
      b.box(x, y, z, w, h, d, col, r)
    }
    void zs
    const hw = gw / 2 + 4.2
    const T = side === 'out' ? 1.4 : 0.5 // 門樓凸出牆面的厚度
    const top = side === 'out' ? yTop + 3.5 : 12
    // 門樓量體（門洞兩側與上方）
    for (const s of [-1, 1]) {
      box(f, s * (gw / 2 + 2.1), T / 2, side === 'out' ? -8 : y0, 4.2, top - (side === 'out' ? -8 : y0), T, '#f1e9d8')
      const [cx2, cz2] = P(s * (gw / 2 + 2.1), T / 2)
      const yb = side === 'out' ? -8 : y0
      p.box([cx2, (yb + top) / 2, cz2], [2.1, (top - yb) / 2, T / 2], r)
    }
    box(f, 0, T / 2, y0 + gh, gw + 0.1, top - y0 - gh, T, '#f1e9d8')
    box(f, 0, T / 2 + 0.1, top, 2 * hw + 1, 0.9, T + 0.5, FINE)
    // 門洞：關著的雙扇門，包金，三排門釘與門環
    box(dk, 0, 0.05, y0, gw, gh, 0.1, '#20190f')
    for (const s of [-1, 1]) {
      box(g, s * gw / 4, 0.16, y0 + 0.05, gw / 2 - 0.06, gh - 0.1, 0.1, '#e2b04c')
      for (const yy of [0.22, 0.5, 0.78]) box(g, s * gw / 4, 0.23, y0 + gh * yy, gw / 2 - 0.4, 0.12, 0.05, '#f0c86a')
      for (let i = 0; i < 5; i++) for (let j = 0; j < 9; j++) box(g, s * gw / 4 + (i - 2) * 0.45, 0.22, y0 + 0.6 + j * 1.1, 0.08, 0.08, 0.04, '#f4d27a')
      box(g, s * 0.35, 0.25, y0 + gh * 0.45, 0.1, 0.5, 0.08, '#c89a40')
    }
    // 門框與上層
    gateDetail(p, f, P, r, y0, gw, gh, top, hw, T, [1], T)
    // 書珊門：門楣上方的書珊城浮雕（城牆、兩座塔、中間的宮殿）
    if (kind === 'shushan' && side === 'out') {
      const yy = y0 + gh + 2.2
      box(f, 0, T + 0.05, yy, 7.2, 2.6, 0.1, '#e8dfcc')
      box(f, 0, T + 0.12, yy + 0.2, 6.6, 0.9, 0.08, '#fbf5e8')
      for (const s of [-1, 1]) box(f, s * 2.6, T + 0.14, yy + 0.2, 0.9, 2.0, 0.1, '#fbf5e8')
      box(f, 0, T + 0.14, yy + 1.1, 2.6, 1.0, 0.1, '#fbf5e8')
      box(f, 0, T + 0.16, yy + 2.1, 1.2, 0.35, 0.1, '#fbf5e8')
      for (let k = -6; k <= 6; k++) box(f, k * 0.5, T + 0.16, yy + 1.1, 0.25, 0.25, 0.06, '#fffaf0')
    }
    // 泰迪門：兩塊石頭斜靠成三角形的門楣
    if (kind === 'tadi') {
      const col = f.color('#fbf6ea')
      const yy = y0 + gh + 1.3
      const v = T + 0.3
      const L = gw / 2 + 0.6
      const a = P(-L, v)
      const b = P(L, v)
      const c = P(0, v)
      f.tri([a[0], yy, a[1]], [b[0], yy, b[1]], [c[0], yy + 2.4, c[1]], col, yy)
      f.tri([b[0], yy, b[1]], [a[0], yy, a[1]], [c[0], yy + 2.4, c[1]], col, yy)
    }
  }
}

/** 殿（米多特 4）：門廊正面 100 × 100 肘；殿身寬 70 肘；聖所 40 × 20、至聖所 20 × 20 */
function temple(p: Parts) {
  const f = p.get('fine')
  const g = p.get('gold')
  const cut = p.cutaway
  const y = Y4
  const H = 100 * C
  // 以肘指定方塊：x0..x1、z0..z1、y0..y1（相對殿地面）
  const B = (b: GB, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, col = '#f7f2e6') =>
    b.box(cx((x0 + x1) / 2), y + y0 * C, cz((z0 + z1) / 2), (x1 - x0) * C, (y1 - y0) * C, (z1 - z0) * C, col)
  const { w: W, e: E, body: HB, porch: HP } = TEMPLE
  // 台基與 12 級台階（到祭司院）
  f.box(cx((W + E) / 2), Y3, 0, (E - W) * C + 2, y - Y3, HP * 2 * C + 2, STONE2)
  stairs(f, cx(E + 12), 0, [-1, 0], 60 * C, 12, C, (y - Y3) / 12, Y3, FINE)
  // 殿身：北側、西側（實心）；南側、上層、門廊南半在剖面模式時隱藏
  B(f, W, 57, -HB, -10, 0, 90)
  B(cut, W, 57, 10, HB, 0, 90)
  B(f, W, -10, -10, 10, 0, 90)
  B(cut, -10, 51, -10, 10, 40, 90)
  // 聖所與門廊之間的牆（聖所門 20 × 10 肘）
  B(f, 51, 57, -10, -5, 0, 20)
  B(f, 51, 57, 5, 10, 0, 20)
  B(f, 51, 57, -10, 10, 20, 90)
  // 門廊（深 11 肘、左右各寬出 15 肘）
  for (const [b, z0, z1] of [
    [f, -HP, 0],
    [cut, 0, HP],
  ] as [GB, number, number][]) {
    const s = z0 < 0 ? -1 : 1
    // 正面牆（入口 40 × 20 肘）
    const za = s < 0 ? -HP : 10
    const zb = s < 0 ? -10 : HP
    B(b, 68, 73, za, zb, 0, 100)
    B(b, 68, 73, s < 0 ? -10 : 0, s < 0 ? 0 : 10, 40, 100)
    // 側牆、屋頂、肩部的後牆
    B(b, 57, 68, s < 0 ? -HP : HP - 5, s < 0 ? -HP + 5 : HP, 0, 100)
    B(b, 57, 68, z0, z1, 90, 100)
    B(b, 55, 57, s < 0 ? -HP + 5 : HB, s < 0 ? -HB : HP - 5, 0, 100)
    // 正面包金（約瑟夫：正面全用金板包著）：入口框、橫帶、上層的金板
    g.box(cx(73) + 0.05, y, cz(s * 10.5), 0.1, 40 * C + 0.5, C, '#f0c35a')
    g.box(cx(73) + 0.05, y + 44 * C, cz((s * 50 + 0) / 2), 0.1, 3 * C, 50 * C, '#f0c35a')
    g.box(cx(73) + 0.05, y + 92 * C, cz((s * 50 + 0) / 2), 0.1, 3 * C, 50 * C, '#f0c35a')
    for (let k = 0; k < 4; k++) g.box(cx(73) + 0.05, y + (52 + k * 10) * C, cz(s * (16 + 8.5 * 0)), 0.1, 6 * C, 12 * C, '#eab850')
    for (let k = 0; k < 4; k++) g.box(cx(73) + 0.05, y + (52 + k * 10) * C, cz(s * 37), 0.1, 6 * C, 16 * C, '#eab850')
    // 屋頂的金色尖刺（防鳥；約瑟夫《戰記》5.5.6）
    for (let zz = 3; zz < 50; zz += 3) b.cyl(cx(70.5), y + H, cz(s * zz), 0.08, 2.4, '#f0c560', 4, 0.01)
  }
  for (let xx = -24; xx < 55; xx += 4)
    for (const zz of [-33, 33]) (zz > 0 ? cut : f).cyl(cx(xx), y + 90 * C, cz(zz), 0.08, 2, '#f0c560', 4, 0.01)
  g.box(cx(73) + 0.05, y + 40 * C, 0, 0.1, 1.5 * C, 22 * C, '#f0c35a')
  // 入口上方的楣石：五根層層加長的橡木樑，中間隔著石層（米多特 3:7）
  for (let k = 0; k < 5; k++) {
    const wz = (20 + 2 + k * 2) * C
    p.get('wood').box(cx(72.2), y + (40 + k * 2.2) * C, 0, 1.6 * C, 1.1 * C, wz, '#6a4a2e')
    f.box(cx(72.2), y + (41.1 + k * 2.2) * C, 0, 1.4 * C, 1.1 * C, wz - 0.4, '#efe5cf')
  }
  // 正面的四根半露的哥林多柱（以博模型、Ritmeyer 的復原都有；屬重建推測）與檐部
  for (const zz of [-42, -15, 15, 42]) p.columns.facade.push({ x: cx(73) + 0.2, y, z: cz(zz), h: 88 * C })
  for (const [b, sgn] of [
    [f, -1],
    [cut, 1],
  ] as [GB, number][]) {
    const zc = cz((sgn * 50) / 2)
    b.box(cx(73) + 0.4, y + 88 * C, zc, 1.6, 2.6 * C, 50 * C, '#f7f1e4')
    g.box(cx(73) + 1.25, y + 90.6 * C, zc, 0.1, 3.4 * C, 50 * C, '#f0c35a')
    cornice(b, cx(73) + 0.6, y + 94 * C, zc, 50 * C, Math.PI / 2, 1, 2.4)
    // 殿身兩側頂上的檐口
    cornice(b, cx(15), y + 88 * C, cz(sgn * HB), 82 * C, 0, sgn as 1 | -1, 1.6, false)
    // 柱礎下的台座
    b.box(cx(73) + 0.6, y, zc, 2.0, 2.2 * C, 50 * C, '#efe5cf')
  }

  // ---- 門廊內：聖所門框、金門扇、金葡萄樹、幔子 ----
  g.box(cx(57) + 0.08, y, cz(-5.6), 0.16, 20 * C, 0.6, '#f0c35a')
  g.box(cx(57) + 0.08, y, cz(5.6), 0.16, 20 * C, 0.6, '#f0c35a')
  g.box(cx(57) + 0.08, y + 20 * C, 0, 0.16, 0.7, 11.2 * C, '#f0c35a')
  // 門扇（打開，貼著門廊內牆）
  for (const s of [-1, 1]) g.box(cx(57) + 0.15, y, cz(s * 8), 0.12, 20 * C - 0.1, 5 * C - 0.1, '#e8b448')
  // 聖所內部：金牆（北、西）、地板、天花板
  const gi = p.get('goldIn')
  gi.box(cx(30.5), y, cz(-10) + 0.05, 41 * C, 40 * C, 0.1, '#d8a648')
  gi.box(cx(-10) + 0.06, y, 0, 0.1, 40 * C, 20 * C, '#c89a40')
  gi.box(cx(0), y, cz(-10) + 0.06, 20 * C, 40 * C, 0.1, '#c89a40')
  const pv = p.get('pave')
  flat(pv, [[cx(-10), cz(-10)], [cx(51), cz(-10)], [cx(51), cz(10)], [cx(-10), cz(10)]], [], y + 0.02, '#ffffff')
  flat(pv, [[cx(57), cz(-45)], [cx(68), cz(-45)], [cx(68), cz(45)], [cx(57), cz(45)]], [], y + 0.02, '#ffffff')
  // 至聖所裡的根基石（米示拿〈約瑪〉5:2：高出地面三指）
  p.get('wall').box(cx(-1), y, cz(1), 3.2, 0.08, 2.6, '#cbbda2', 0.3)
}

/* ---------------- 安東尼亞堡 ---------------- */
function antonia(p: Parts) {
  const w = p.get('wall')
  const tile = p.get('fine')
  const x0 = -150
  const x1 = -40
  const z0 = -305
  const z1 = -259
  const gy = groundH((x0 + x1) / 2, (z0 + z1) / 2) - 2
  w.box((x0 + x1) / 2, gy, (z0 + z1) / 2, x1 - x0, 24 - gy, z1 - z0, STONE2)
  tile.box((x0 + x1) / 2, 24, (z0 + z1) / 2, x1 - x0 + 1, 1, z1 - z0 + 1, FINE)
  for (const [x, z, h] of [
    [x0 + 6, z0 + 6, 36],
    [x1 - 6, z0 + 6, 36],
    [x0 + 6, z1 - 6, 36],
    [x1 - 6, z1 - 6, 46], // 東南塔最高（約瑟夫：70 肘）
  ]) {
    w.box(x, gy, z, 13, h - gy, 13, STONE)
    tile.box(x, h, z, 14, 1, 14, FINE)
    for (const [ox, oz] of [
      [-5.5, -5.5],
      [5.5, -5.5],
      [-5.5, 5.5],
      [5.5, 5.5],
    ])
      tile.box(x + ox, h + 1, z + oz, 1.6, 1.4, 1.6, FINE)
  }
}

/* ---------------- 下城、上城的民房 ---------------- */
function houses(p: Parts) {
  const rnd = (() => {
    let s = 91
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0
      return s / 4294967296
    }
  })()
  const tones = ['#e8dcc4', '#e2d3b8', '#ddcdb0', '#efe4cf', '#d7c6a8', '#e6d8bd']
  const avoid = (x: number, z: number) => {
    if (z < southZ(x) + 8 && x > westX(Math.min(z, 222)) - 14 && x < 190 && z > -270) return true // 平台與西牆街
    if (Math.abs(x - (DG.x + 2)) < 7 && z > 250) return true // 進場的街
    if (x > -72 && x < 92 && z < 270) return true // 廣場、台階
    if (x > -135 && x < -104 && z > 190 && z < 285) return true // 羅賓森階梯
    if (x < -150 && x > -300 && z < -230) return true
    return false
  }
  const regions: [number, number, number, number, number][] = [
    // x0, x1, z0, z1, 數量
    [-200, 200, 255, 470, 520], // 南邊下城（俄斐勒）
    [-420, -150, -230, 420, 520], // 西邊上城
    [-320, 120, -560, -300, 260], // 北邊
  ]
  regions.forEach(([x0, x1, z0, z1, n], ri) => {
    const pl = p.get('plaster')
    void ri
    const dk = p.get('dark')
    for (let i = 0; i < n; i++) {
      const x = x0 + rnd() * (x1 - x0)
      const z = z0 + rnd() * (z1 - z0)
      if (avoid(x, z)) continue
      const w = 6 + rnd() * 8
      const d = 6 + rnd() * 8
      const h = 3.2 + rnd() * 3.5 + (rnd() < 0.2 ? 3 : 0)
      const rot = (rnd() - 0.5) * 0.3
      const y = Math.min(groundH(x - w / 2, z), groundH(x + w / 2, z), groundH(x, z - d / 2), groundH(x, z + d / 2)) - 0.6
      const top = groundH(x, z) + h
      const col = tones[Math.floor(rnd() * tones.length)]
      pl.box(x, y, z, w, top - y, d, col, rot)
      // 屋頂矮牆（申 22:8）
      pl.box(x, top, z - d / 2 + 0.12, w, 0.6, 0.24, col, rot)
      pl.box(x, top, z + d / 2 - 0.12, w, 0.6, 0.24, col, rot)
      // 門（朝南或朝北）
      dk.box(x + (rnd() - 0.5) * w * 0.5, groundH(x, z), z + (rnd() < 0.5 ? -1 : 1) * (d / 2 + 0.01), 1.1, 2.0, 0.02, '#3a2c20', rot)
      // 屋頂上的小屋（樓上的房間）
      if (rnd() < 0.3) pl.box(x + w * 0.2, top, z, w * 0.4, 2.6, d * 0.45, col, rot)
    }
  })
  // 進場街道兩旁的房子（近處，比較整齊）
  const pl = p.get('plaster')
  const dk = p.get('dark')
  for (let z = 276; z < 420; z += 9 + rnd() * 3) {
    for (const sgn of [-1, 1]) {
      const x = DG.x + 2 + sgn * (8.5 + rnd() * 1.5)
      const w = 7 + rnd() * 2
      const d = 7.5 + rnd() * 2
      const y = groundH(x, z) - 0.6
      const h = 3.6 + rnd() * 3
      const col = tones[Math.floor(rnd() * tones.length)]
      pl.box(x + sgn * (w / 2 - 3.5), y, z, w, h + 0.6, d, col)
      pl.box(x + sgn * (w / 2 - 3.5), y + h + 0.6, z, w, 0.55, 0.25, col)
      dk.box(x - sgn * 3.52, y + 0.6, z + (rnd() - 0.5) * 3, 0.02, 2.1, 1.1, '#33261b')
      if (rnd() < 0.5) dk.box(x - sgn * 3.52, y + 3.3, z + 2, 0.02, 0.6, 0.8, '#2a2018')
      // 遮陽的布篷
      if (rnd() < 0.4) p.get('wood').box(x - sgn * 4.4, y + 2.8, z, 1.8, 0.08, 3, '#8a5a3a')
    }
  }
}

export interface Built {
  parts: Parts
  geos: [MatKey, THREE.BufferGeometry][]
  cutGeo: THREE.BufferGeometry
}

/** 建出整個場景的建築 */
export function buildAll(): Built {
  const p = new Parts()
  mount(p)
  robinson(p)
  porticoes(p)
  courts(p)
  antonia(p)
  houses(p)
  const geos: [MatKey, THREE.BufferGeometry][] = []
  for (const [k, b] of p.g) if (!b.empty) geos.push([k, b.geometry()])
  return { parts: p, geos, cutGeo: p.cutaway.geometry() }
}

export { edge }
