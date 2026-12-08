/**
 * 一世紀的加利利漁船，照「加利利海之船」（Ginosar boat，1986 出土）的形制與尺寸：
 * 長 8.2 m、寬 2.3 m、深約 1.25 m；圓底、船頭船尾有小平台；桅杆在中前方，掛一面方帆；兩邊各兩支槳；船尾右舷有舵槳。
 * 本地座標：船頭朝 +z、y = 0 是龍骨底。船殼外板深色（塗瀝青）、上緣木色。
 */
import * as THREE from 'three'
import { BOAT } from './data'

export const FLOOR_Y = 0.35
export const DECK_Y = 1.0
export const THWART_Y = 0.68
const L = BOAT.L
const HB = BOAT.B / 2

/** 船殼的半寬、龍骨底高、船舷高（t：0 船尾 → 1 船頭） */
export function hullAt(t: number) {
  const e = 2 * t - 1
  const f = t < 0.5 ? 1 - Math.pow(-e, 2.6) : 1 - Math.pow(e, 1.9)
  const b = HB * Math.pow(Math.max(0, f), 0.55)
  const yb = 0.28 * Math.pow(Math.abs(e), 4)
  const yg = BOAT.D - 0.05 + 0.28 * e * e + (e > 0 ? 0.1 * e ** 4 : 0)
  return { b, yb, yg }
}

/** 累積多個幾何（位置、法線、UV、頂點色）成一個 BufferGeometry */
export class Mesher {
  pos: number[] = []
  nor: number[] = []
  uv: number[] = []
  col: number[] = []
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, color: string | THREE.Color) {
    const ng = g.index ? g.toNonIndexed() : g
    ng.applyMatrix4(m)
    const c = new THREE.Color(color)
    const p = ng.attributes.position
    const n = ng.attributes.normal
    const uv = ng.attributes.uv
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i))
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i))
      this.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0)
      this.col.push(c.r, c.g, c.b)
    }
  }
  /** 從 a 到 b 的圓柱（半徑 r） */
  rod(a: THREE.Vector3, b: THREE.Vector3, r: number, color: string, seg = 6, r2 = r) {
    const d = b.clone().sub(a)
    const len = d.length()
    const g = new THREE.CylinderGeometry(r2, r, len, seg, 1, false)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
    const m = new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), q, new THREE.Vector3(1, 1, 1))
    this.add(g, m, color)
  }
  box(cx: number, cy: number, cz: number, w: number, h: number, d: number, color: string, rx = 0, ry = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d)
    const m = new THREE.Matrix4().compose(new THREE.Vector3(cx, cy, cz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1))
    this.add(g, m, color)
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeBoundingSphere()
    return g
  }
}

/** 船殼（外板＋內面＋上緣），木紋 UV 沿船長方向 */
function hullShell(M: Mesher) {
  const NU = 28
  const NS = 14
  const tar = new THREE.Color('#2e2620')
  const wood = new THREE.Color('#9c7650')
  const rim = new THREE.Color('#6e5238')
  const shell = (inner: boolean) => {
    const pos: number[] = []
    const col: number[] = []
    const uv: number[] = []
    const k = inner ? 0.955 : 1
    for (let i = 0; i <= NU; i++) {
      const t = i / NU
      const { b, yb, yg } = hullAt(t)
      const z = (t - 0.5) * L
      for (let j = 0; j <= NS; j++) {
        const s = (j / NS) * 2 - 1
        const u = Math.abs(s)
        const a = (u * Math.PI) / 2
        const x = Math.sign(s) * b * k * Math.pow(Math.sin(a), 0.5)
        const y = yb + (inner ? 0.06 : 0) + (yg - yb - (inner ? 0.06 : 0)) * Math.pow(1 - Math.cos(a), 1.3)
        pos.push(x, y, z)
        const c = inner ? wood.clone().multiplyScalar(0.8) : y < 0.55 ? tar : y > yg - 0.12 ? rim : wood
        col.push(c.r, c.g, c.b)
        uv.push(z / 1.2, y * 3 + (s < 0 ? 0.5 : 0))
      }
    }
    const idx: number[] = []
    for (let i = 0; i < NU; i++)
      for (let j = 0; j < NS; j++) {
        const a = i * (NS + 1) + j
        const b2 = a + NS + 1
        if (inner) idx.push(a, a + 1, b2, a + 1, b2 + 1, b2)
        else idx.push(a, b2, a + 1, a + 1, b2, b2 + 1)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    // 頂點色另外放
    const ng = g.toNonIndexed()
    const cc: number[] = []
    for (let n = 0; n < idx.length; n++) cc.push(col[idx[n] * 3], col[idx[n] * 3 + 1], col[idx[n] * 3 + 2])
    const p = ng.attributes.position
    const nn = ng.attributes.normal
    const u2 = ng.attributes.uv
    for (let n = 0; n < p.count; n++) {
      M.pos.push(p.getX(n), p.getY(n), p.getZ(n))
      M.nor.push(nn.getX(n), nn.getY(n), nn.getZ(n))
      M.uv.push(u2.getX(n), u2.getY(n))
      M.col.push(cc[n * 3], cc[n * 3 + 1], cc[n * 3 + 2])
    }
  }
  shell(false)
  shell(true)
  // 上緣（舷緣）：沿船舷的方木
  for (const sd of [-1, 1]) {
    for (let i = 0; i < NU; i++) {
      const t0 = i / NU
      const t1 = (i + 1) / NU
      const h0 = hullAt(t0)
      const h1 = hullAt(t1)
      const a = new THREE.Vector3(sd * h0.b, h0.yg + 0.02, (t0 - 0.5) * L)
      const b = new THREE.Vector3(sd * h1.b, h1.yg + 0.02, (t1 - 0.5) * L)
      M.rod(a, b, 0.045, '#5a4330', 4)
    }
  }
}

export interface BoatGeo {
  wood: THREE.BufferGeometry
  sail: THREE.BufferGeometry
}

/**
 * 整條船：船殼、底板、坐板、平台、桅杆、帆桁、槳。
 * sail：'set' 張開的帆（航行）、'furled' 捲在帆桁上（停泊）；oars：是否把槳放在舷上（划船的船另外做會動的槳）。
 */
export function boatGeometry(sail: 'set' | 'furled', oars: boolean): BoatGeo {
  const M = new Mesher()
  hullShell(M)
  // 底板（ceiling planks）
  for (let k = -3; k <= 3; k++) M.box(k * 0.27, FLOOR_Y - 0.025, -0.1, 0.25, 0.05, 5.3, k % 2 ? '#8c6a48' : '#957250')
  // 肋材（露在內面）
  for (let i = 1; i < 12; i++) {
    const t = 0.12 + (i / 12) * 0.76
    const { b, yg } = hullAt(t)
    const z = (t - 0.5) * L
    for (const sd of [-1, 1]) M.rod(new THREE.Vector3(sd * 0.4, FLOOR_Y, z), new THREE.Vector3(sd * (b - 0.08), yg - 0.06, z), 0.035, '#6e5238', 4)
  }
  // 坐板
  for (const z of [-1.4, 1.4]) M.box(0, THWART_Y - 0.04, z, hullAt(z / L + 0.5).b * 1.8, 0.08, 0.3, '#8a6644')
  // 桅座（中前方）與桅杆
  M.box(0, THWART_Y - 0.04, 0.45, hullAt(0.55).b * 1.8, 0.08, 0.34, '#8a6644')
  // 船尾、船頭平台（船尾平台下就是可 4:38 睡覺的地方）
  M.box(0, DECK_Y - 0.04, -L / 2 + 0.95, 1.5, 0.08, 1.6, '#93704c')
  M.box(0, DECK_Y - 0.04, L / 2 - 0.85, 1.1, 0.08, 1.4, '#93704c')
  // 上船尾平台的踏步
  M.box(0, THWART_Y - 0.04, -2.1, 0.9, 0.08, 0.5, '#8a6644')
  M.box(0, THWART_Y / 2 - 0.02, -2.1, 0.08, THWART_Y - 0.1, 0.4, '#6e5238')
  // 船尾的枕頭（皮枕，可 4:38）
  M.box(0, DECK_Y + 0.07, -L / 2 + 1.1, 0.5, 0.14, 0.32, '#6a4a3a')
  const mastZ = 0.45
  M.rod(new THREE.Vector3(0, 0.3, mastZ), new THREE.Vector3(0, 6.4, mastZ), 0.085, '#7a5a3c', 8, 0.06)
  // 帆桁
  const yardY = sail === 'set' ? 5.9 : 3.2
  M.rod(new THREE.Vector3(-2.4, yardY, mastZ + 0.1), new THREE.Vector3(2.4, yardY, mastZ + 0.1), 0.045, '#6e5238', 6)
  // 支索（前後兩條）
  M.rod(new THREE.Vector3(0, 6.2, mastZ), new THREE.Vector3(0, hullAt(0.98).yg, L / 2 - 0.15), 0.012, '#c8b898', 3)
  M.rod(new THREE.Vector3(0, 6.2, mastZ), new THREE.Vector3(0, hullAt(0.04).yg, -L / 2 + 0.3), 0.012, '#c8b898', 3)
  // 舵槳（船尾右舷）
  M.rod(new THREE.Vector3(HB * 0.55, 1.6, -L / 2 + 0.9), new THREE.Vector3(HB * 0.9, -0.2, -L / 2 - 0.5), 0.05, '#7a5a3c', 6)
  M.box(HB * 0.95, -0.05, -L / 2 - 0.65, 0.05, 0.6, 0.32, '#7a5a3c', -0.9, 0, 0)
  if (oars) {
    // 收在舷上的槳
    for (const sd of [-1, 1]) {
      M.rod(new THREE.Vector3(sd * 0.75, hullAt(0.5).yg + 0.06, -2.2), new THREE.Vector3(sd * 0.85, hullAt(0.5).yg + 0.06, 1.6), 0.03, '#8a6644', 5)
      M.box(sd * 0.85, hullAt(0.5).yg + 0.06, 1.85, 0.16, 0.02, 0.6, '#8a6644')
    }
  }
  const wood = M.geometry()
  // 帆：亞麻方帆（張開時鼓起）
  const S = new Mesher()
  if (sail === 'set') {
    const g = new THREE.PlaneGeometry(4.6, 4.2, 10, 8)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / 2.3
      const y = p.getY(i) / 2.1
      p.setZ(i, (1 - x * x) * (1 - 0.6 * y * y) * 0.55)
    }
    g.computeVertexNormals()
    S.add(g, new THREE.Matrix4().makeTranslation(0, yardY - 2.15, mastZ + 0.18), '#e6dcc4')
  } else {
    S.rod(new THREE.Vector3(-2.2, yardY - 0.12, mastZ + 0.15), new THREE.Vector3(2.2, yardY - 0.12, mastZ + 0.15), 0.12, '#d8ccb0', 7)
  }
  return { wood, sail: S.geometry() }
}

/** 一支會動的槳（樞軸在原點＝槳架，往 +x 伸出去） */
export function oarGeometry() {
  const M = new Mesher()
  M.rod(new THREE.Vector3(-0.9, 0, 0), new THREE.Vector3(2.6, 0, 0), 0.03, '#8a6644', 5)
  M.box(2.6, 0, 0, 0.6, 0.02, 0.16, '#8a6644')
  return M.geometry()
}

/** 撒網：圓錐形的網（展開時半徑 1、高 0.7），網眼用貼圖 */
export function castNetGeometry() {
  const g = new THREE.ConeGeometry(1, 0.7, 18, 3, true)
  g.translate(0, -0.35, 0)
  return g
}
