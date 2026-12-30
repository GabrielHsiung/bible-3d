/**
 * 程序建模的牲畜：牛（肩峰、彎角、垂皮）、阿瓦西肥尾綿羊（羊毛團塊、褐色長臉、下垂的耳朵、細腿）、
 * 黑山羊（長垂耳、後彎角、鬍子、長毛）、鴿子（可飛可走）。
 *
 * 每個頂點帶 aPart（0 身體、1–4 四條腿 FL FR BL BR、5 脖子與頭、6 尾巴、7–8 左右翅膀、9 耳朵），
 * 動作（走路擺腿、低頭吃草、甩尾、搧翅）在頂點著色器裡依 aPart 繞關節旋轉（見 material.ts），
 * 所以同一種動物只要一個 InstancedMesh、一次 draw call。
 * 座標：動物面向 +z，腳底 y = 0，單位公尺。
 */
import * as THREE from 'three'

export type AnimalKind = 'ox' | 'sheep' | 'goat' | 'dove'
export const PART = { BODY: 0, FL: 1, FR: 2, BL: 3, BR: 4, HEAD: 5, TAIL: 6, WING_L: 7, WING_R: 8, EAR: 9 } as const

type C3 = [number, number, number]
const hex = (h: string): C3 => {
  const c = new THREE.Color(h)
  return [c.r, c.g, c.b]
}
const mix = (a: C3, b: C3, t: number): C3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
function hash3(x: number, y: number, z: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return s - Math.floor(s)
}
/** 平滑的 3D 值噪聲（羊毛、肌肉起伏） */
export function vnoise3(x: number, y: number, z: number) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  const fx = x - ix
  const fy = y - iy
  const fz = z - iz
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const w = fz * fz * (3 - 2 * fz)
  let r = 0
  for (let k = 0; k < 8; k++) {
    const dx = k & 1
    const dy = (k >> 1) & 1
    const dz = (k >> 2) & 1
    r += hash3(ix + dx, iy + dy, iz + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w)
  }
  return r
}

/** 把一群零件合併成一個幾何（位置、法線、顏色、aPart） */
class AB {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  part: number[] = []
  /** 把一個 three 幾何（已變換）加進來：顏色由 fn 依位置與法線決定 */
  add(g: THREE.BufferGeometry, part: number, color: (p: THREE.Vector3, n: THREE.Vector3) => C3) {
    // 先在有索引的幾何上算平滑法線，再拆成不共用頂點（否則每個三角形各自一個法線，看起來一面一面的）
    if (g.index) g.computeVertexNormals()
    const geo = g.index ? g.toNonIndexed() : g
    if (!geo.attributes.normal) geo.computeVertexNormals()
    const p = geo.attributes.position
    const n = geo.attributes.normal
    const v = new THREE.Vector3()
    const nn = new THREE.Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      nn.fromBufferAttribute(n, i)
      this.pos.push(v.x, v.y, v.z)
      this.nor.push(nn.x, nn.y, nn.z)
      const c = color(v, nn)
      this.col.push(c[0], c[1], c[2])
      this.part.push(part)
    }
  }
  /**
   * 橢球（可旋轉、可依噪聲起伏）：center、radii、pitch（繞 x，正值往下低頭）、
   * bump(dir) 回傳半徑的倍率（用來做毛團、肌肉、垂皮）
   */
  ellipsoid(c: C3, r: C3, part: number, color: (p: THREE.Vector3, n: THREE.Vector3) => C3, opt: { seg?: [number, number]; pitch?: number; yaw?: number; roll?: number; bump?: (d: THREE.Vector3) => number } = {}) {
    const [ws, hs] = opt.seg ?? [14, 10]
    const g = new THREE.SphereGeometry(1, ws, hs)
    const p = g.attributes.position
    const d = new THREE.Vector3()
    for (let i = 0; i < p.count; i++) {
      d.fromBufferAttribute(p, i)
      const k = opt.bump ? opt.bump(d) : 1
      p.setXYZ(i, d.x * r[0] * k, d.y * r[1] * k, d.z * r[2] * k)
    }
    g.rotateZ(opt.roll ?? 0)
    g.rotateX(opt.pitch ?? 0)
    g.rotateY(opt.yaw ?? 0)
    g.translate(c[0], c[1], c[2])
    this.add(g, part, color)
  }
  /** 沿折線的錐管（腿、脖子、角、尾巴）：radii 與 pts 一一對應 */
  tube(pts: C3[], radii: number[], part: number, color: (p: THREE.Vector3, t: number) => C3, seg = 7) {
    const V = pts.map((q) => new THREE.Vector3(...q))
    const curve = new THREE.CatmullRomCurve3(V, false, 'centripetal')
    const n = Math.max(4, pts.length * 3)
    const g = new THREE.TubeGeometry(curve, n, 1, seg, false)
    const p = g.attributes.position
    const v = new THREE.Vector3()
    // 依沿線位置把半徑換成 radii 的插值
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const c = curve.getPointAt(t)
      const f = t * (radii.length - 1)
      const i0 = Math.min(radii.length - 2, Math.floor(f))
      const rr = radii[i0] + (radii[i0 + 1] - radii[i0]) * (f - i0)
      for (let j = 0; j <= seg; j++) {
        const k = i * (seg + 1) + j
        v.fromBufferAttribute(p, k).sub(c).multiplyScalar(rr).add(c)
        p.setXYZ(k, v.x, v.y, v.z)
      }
    }
    // 兩端封口（小圓錐）
    const caps: THREE.BufferGeometry[] = []
    for (const [t, sgn] of [
      [0, -1],
      [1, 1],
    ] as const) {
      const c = curve.getPointAt(t)
      const tan = curve.getTangentAt(t).multiplyScalar(sgn)
      const rr = radii[t === 0 ? 0 : radii.length - 1]
      if (rr < 0.004) continue
      const cone = new THREE.ConeGeometry(rr, rr * 0.8, seg, 1, false)
      cone.translate(0, rr * 0.4, 0)
      cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan))
      cone.translate(c.x, c.y, c.z)
      caps.push(cone)
    }
    g.computeVertexNormals()
    const geo = g.toNonIndexed()
    const pp = geo.attributes.position
    // 顏色依沿線參數：用最近的曲線點估 t
    const tAt: number[] = []
    for (let i = 0; i < pp.count; i++) {
      v.fromBufferAttribute(pp, i)
      let best = 0
      let bd = Infinity
      for (let s = 0; s <= 12; s++) {
        const d = curve.getPointAt(s / 12).distanceToSquared(v)
        if (d < bd) {
          bd = d
          best = s / 12
        }
      }
      tAt.push(best)
    }
    let idx = 0
    this.add(geo, part, (q) => color(q, tAt[idx++]))
    for (const cg of caps) this.add(cg, part, (q) => color(q, q.y < 0.05 ? 1 : 0.5))
  }
  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.part, 1))
    g.computeBoundingSphere()
    return g
  }
}

/** 關節位置（著色器用）：腿的髖關節高度、前腿 z、後腿 z、腿的擺幅；脖子關節；尾巴關節；翅膀關節 */
export interface Rig {
  hipY: number
  frontZ: number
  backZ: number
  swing: number
  neck: C3
  grazeAngle: number
  tail: C3
  wing: C3
  ear: C3
  /** 前腳腕（膝）與後腳跗關節（飛節）的 (y, z)：著色器在這裡再彎一次，抬腳時小腿折起 */
  knee: [number, number, number, number]
}

export const RIGS: Record<AnimalKind, Rig> = {
  ox: { hipY: 1.0, frontZ: 0.55, backZ: -0.62, swing: 0.32, neck: [0, 1.12, 0.72], grazeAngle: 0.95, tail: [0, 1.28, -0.96], wing: [0, 0, 0], ear: [0, 1.1, 1.12], knee: [0.43, 0.575, 0.47, -0.77] },
  sheep: { hipY: 0.47, frontZ: 0.29, backZ: -0.3, swing: 0.42, neck: [0, 0.56, 0.32], grazeAngle: 1.35, tail: [0, 0.52, -0.46], wing: [0, 0, 0], ear: [0, 0.78, 0.6], knee: [0.2, 0.302, 0.221, -0.37] },
  goat: { hipY: 0.5, frontZ: 0.28, backZ: -0.29, swing: 0.45, neck: [0, 0.62, 0.3], grazeAngle: 1.3, tail: [0, 0.66, -0.4], wing: [0, 0, 0], ear: [0, 0.86, 0.55], knee: [0.215, 0.292, 0.235, -0.365] },
  dove: { hipY: 0.07, frontZ: 0.01, backZ: 0.01, swing: 0.6, neck: [0, 0.16, 0.06], grazeAngle: 0.9, tail: [0, 0.13, -0.09], wing: [0.035, 0.155, 0.01], ear: [0, 0, 0], knee: [-1, 0, -1, 0] },
}


/**
 * 有蹄類的腿：上臂／大腿的肌肉 → 膝（前腳腕）或飛節（後腳）→ 細的管骨 → 球節 → 斜的繫部 → 偶蹄（兩瓣蹄＋懸蹄）。
 * H = 髖高，R = 腿根半徑；點的高度用 H 的比例，所以牛羊共用。
 */
function hoofLeg(b: AB, part: number, x: number, z: number, H: number, R: number, front: boolean, col: (p: THREE.Vector3) => C3, hoof: C3, seg = 8) {
  const P = (y: number, dz: number, dx = 1): C3 => [x * dx, y * H, z + dz * H]
  const pts: C3[] = front
    ? [P(1, 0), P(0.72, 0.012), P(0.43, 0.025, 0.97), P(0.25, 0.03, 0.96), P(0.1, 0.036, 0.96), P(0.045, 0.07, 0.96)]
    : [P(1, 0), P(0.78, 0.06), P(0.62, -0.07), P(0.47, -0.15, 0.97), P(0.27, -0.12, 0.96), P(0.1, -0.09, 0.96), P(0.045, -0.05, 0.96)]
  const radii = front ? [1, 0.72, 0.42, 0.31, 0.36, 0.28].map((k) => k * R) : [1, 0.86, 0.55, 0.42, 0.3, 0.35, 0.28].map((k) => k * R)
  b.tube(pts, radii, part, col, seg)
  // 關節的骨節（膝的前面、飛節的後面突出一點）
  const k = pts[front ? 2 : 3]
  const small = H < 0.7
  b.ellipsoid([k[0], k[1], k[2] + (front ? 0.012 : -0.02) * H], [radii[front ? 2 : 3] * 1.05, radii[front ? 2 : 3] * 1.15, radii[front ? 2 : 3] * 1.1], part, col, { seg: small ? [6, 4] : [7, 5] })
  // 偶蹄：兩瓣，前尖、後跟圓；蹄冠一圈稍淺
  const e = pts[pts.length - 1]
  for (const sx of [-1, 1]) {
    b.ellipsoid([e[0] + sx * 0.034 * H, 0.028 * H, e[2] + 0.025 * H], [0.03 * H, 0.032 * H, 0.06 * H], part, (q) => mix(hoof, hex('#4a3a2c'), sstep(0.045 * H, 0.06 * H, q.y)), { seg: small ? [6, 4] : [7, 5], pitch: -0.25 })
  }
  // 懸蹄（球節後面兩個小突起）
  const f = pts[pts.length - 2]
  for (const sx of [-1, 1]) b.ellipsoid([f[0] + sx * 0.022 * H, f[1] - 0.01 * H, f[2] - 0.045 * H], [0.012 * H, 0.016 * H, 0.014 * H], part, () => hoof, { seg: [5, 3] })
}

/* ---------------- 綿羊（阿瓦西肥尾羊） ---------------- */
function sheep(b: AB) {
  const wool = hex('#e6dccb')
  const woolShade = hex('#b8a585')
  const dirt = hex('#8c7655')
  const face = hex('#6a4630')
  const faceDark = hex('#3b281c')
  const hoof = hex('#2a211a')
  const woolCol = (p: THREE.Vector3, n: THREE.Vector3): C3 => {
    // 背上被太陽曬白、肚子與腿根有泥，毛縫較暗（用法線朝下的程度）
    const v = vnoise3(p.x * 14, p.y * 14, p.z * 14)
    let c = mix(woolShade, wool, 0.45 + v * 0.55)
    c = mix(c, dirt, sstep(0.42, 0.3, p.y) * 0.65)
    return mix(c, woolShade, Math.max(0, -n.y) * 0.35)
  }
  // 身體：桶狀，前胸較高、臀部圓
  const bump = (d: THREE.Vector3) => 1 + (vnoise3(d.x * 3.2 + 5, d.y * 3.2, d.z * 3.2) - 0.5) * 0.12
  b.ellipsoid([0, 0.56, -0.02], [0.24, 0.23, 0.47], PART.BODY, woolCol, { seg: [22, 14], bump })
  // 羊毛的團塊：表面一顆顆的毛簇（綿羊最重要的輪廓）
  let s = 3
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  // 毛簇埋進身體一半，只露出起伏的弧面（太大太外面會像一堆棉花球）
  for (let i = 0; i < 30; i++) {
    const u = r() * Math.PI * 2
    const v = Math.acos(1 - r() * 1.35) // 偏向上半部
    const d = new THREE.Vector3(Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u))
    const c: C3 = [d.x * 0.2, 0.56 + d.y * 0.185, -0.02 + d.z * 0.41]
    const rr = 0.06 + r() * 0.035
    // 低面數的毛簇（埋進身體一半，只看得到圓弧；法線改成從中心放射，看起來是圓的）
    const g = new THREE.IcosahedronGeometry(rr, 0)
    const gp = g.attributes.position
    const gn = g.attributes.normal
    for (let j = 0; j < gp.count; j++) {
      const v = new THREE.Vector3(gp.getX(j), gp.getY(j), gp.getZ(j)).normalize()
      gn.setXYZ(j, v.x, v.y, v.z)
    }
    g.translate(c[0], c[1], c[2])
    b.add(g, PART.BODY, woolCol)
  }
  // 肥尾（阿瓦西羊的特徵）：垂在臀後
  b.ellipsoid([0, 0.43, -0.47], [0.13, 0.16, 0.09], PART.TAIL, woolCol, { seg: [12, 8] })
  // 脖子：毛很厚
  b.tube(
    [
      [0, 0.58, 0.3],
      [0, 0.66, 0.44],
      [0, 0.74, 0.55],
    ],
    [0.13, 0.1, 0.075],
    PART.HEAD,
    (_p, t) => mix(wool, face, sstep(0.55, 1, t) * 0.9),
    10,
  )
  // 頭：長臉、羅馬鼻、往前下方
  const headCol = (p: THREE.Vector3): C3 => mix(face, faceDark, sstep(0.66, 0.73, p.z) * 0.8)
  b.ellipsoid([0, 0.76, 0.62], [0.068, 0.078, 0.135], PART.HEAD, headCol, { seg: [14, 10], pitch: 0.55, bump: (d) => 1 + Math.max(0, d.y) * Math.max(0, d.z) * 0.12 })
  // 口鼻
  b.ellipsoid([0, 0.68, 0.72], [0.045, 0.045, 0.05], PART.HEAD, () => faceDark, { seg: [10, 7] })
  // 頭頂一撮毛
  b.ellipsoid([0, 0.83, 0.56], [0.06, 0.04, 0.06], PART.HEAD, () => mix(wool, face, 0.25), { seg: [10, 6] })
  // 眼睛
  for (const sx of [-1, 1]) b.ellipsoid([sx * 0.058, 0.79, 0.62], [0.012, 0.012, 0.012], PART.HEAD, () => hex('#0b0806'), { seg: [6, 4] })
  // 耳朵：長、往兩側下垂
  for (const sx of [-1, 1]) b.ellipsoid([sx * 0.1, 0.74, 0.56], [0.022, 0.085, 0.04], PART.HEAD, () => mix(face, faceDark, 0.3), { seg: [8, 6], roll: sx * 0.9, pitch: 0.2 })
  // 腿：細、膝蓋與跗關節、深色的偶蹄；上段有羊毛
  for (const [part, sx, front] of [
    [PART.FL, 1, true],
    [PART.FR, -1, true],
    [PART.BL, 1, false],
    [PART.BR, -1, false],
  ] as const) {
    hoofLeg(b, part, sx * 0.11, front ? 0.29 : -0.3, 0.47, 0.068, front, (p) => (p.y > 0.33 ? woolCol(p, new THREE.Vector3(0, 0, 1)) : mix(face, faceDark, 0.2 + sstep(0.12, 0.03, p.y) * 0.4)), hoof, 6)
  }
}

/* ---------------- 山羊（敘利亞黑山羊） ---------------- */
function goat(b: AB) {
  const hair = hex('#1f1a16')
  const hairHi = hex('#4a3f35')
  const horn = hex('#6a5c4c')
  const hoof = hex('#15110e')
  const hairCol = (p: THREE.Vector3, n: THREE.Vector3): C3 => mix(hair, hairHi, vnoise3(p.x * 20, p.y * 6, p.z * 20) * 0.6 * Math.max(0.2, n.y))
  // 身體：較瘦、背直；肚子下面長毛垂下
  b.ellipsoid([0, 0.6, -0.01], [0.17, 0.2, 0.41], PART.BODY, hairCol, {
    seg: [20, 14],
    bump: (d) => 1 + (d.y < 0 ? Math.pow(-d.y, 2) * 0.35 * (0.8 + vnoise3(d.x * 9, 0, d.z * 9) * 0.5) : 0),
  })
  // 短尾巴（往上翹）
  b.tube(
    [
      [0, 0.66, -0.4],
      [0, 0.74, -0.45],
      [0, 0.78, -0.44],
    ],
    [0.03, 0.025, 0.01],
    PART.TAIL,
    () => hair,
    5,
  )
  b.tube(
    [
      [0, 0.66, 0.28],
      [0, 0.76, 0.4],
      [0, 0.84, 0.48],
    ],
    [0.085, 0.065, 0.055],
    PART.HEAD,
    (p) => hairCol(p, new THREE.Vector3(0, 1, 0)),
    9,
  )
  b.ellipsoid([0, 0.85, 0.56], [0.055, 0.062, 0.125], PART.HEAD, (p) => mix(hair, hex('#2c2520'), sstep(0.6, 0.66, p.z)), { seg: [12, 9], pitch: 0.6 })
  for (const sx of [-1, 1]) b.ellipsoid([sx * 0.05, 0.875, 0.57], [0.011, 0.011, 0.011], PART.HEAD, () => hex('#a07a2a'), { seg: [6, 4] })
  // 長垂耳（大馬士革山羊）
  for (const sx of [-1, 1]) b.ellipsoid([sx * 0.085, 0.8, 0.52], [0.02, 0.11, 0.045], PART.HEAD, () => hair, { seg: [8, 6], roll: sx * 0.5, pitch: 0.15 })
  // 往後彎的角
  for (const sx of [-1, 1])
    b.tube(
      [
        [sx * 0.03, 0.9, 0.53],
        [sx * 0.05, 0.98, 0.49],
        [sx * 0.08, 1.02, 0.41],
        [sx * 0.1, 1.0, 0.33],
      ],
      [0.022, 0.017, 0.011, 0.003],
      PART.HEAD,
      (_p, t) => mix(horn, hex('#3a3128'), t),
      6,
    )
  // 鬍子
  b.tube(
    [
      [0, 0.77, 0.6],
      [0, 0.72, 0.59],
      [0, 0.68, 0.57],
    ],
    [0.018, 0.014, 0.004],
    PART.HEAD,
    () => hair,
    5,
  )
  for (const [part, sx, front] of [
    [PART.FL, 1, true],
    [PART.FR, -1, true],
    [PART.BL, 1, false],
    [PART.BR, -1, false],
  ] as const) {
    hoofLeg(b, part, sx * 0.09, front ? 0.28 : -0.29, 0.5, 0.052, front, (p) => hairCol(p, new THREE.Vector3(0, 0.3, 1)), hoof, 6)
  }
}

/* ---------------- 牛（肩峰、彎角、垂皮） ---------------- */
function ox(b: AB) {
  const coat = hex('#8a5a38')
  const coatDark = hex('#4e3220')
  const belly = hex('#a87e5a')
  const muzzle = hex('#3a2a22')
  const horn = hex('#d9ccb0')
  const hoof = hex('#1e1712')
  const coatCol = (p: THREE.Vector3, n: THREE.Vector3): C3 => {
    let c = mix(coat, coatDark, sstep(0.9, 1.5, p.y) * 0.35 + (vnoise3(p.x * 4, p.y * 4, p.z * 4) - 0.5) * 0.25)
    c = mix(c, belly, Math.max(0, -n.y) * 0.4)
    return c
  }
  // 軀幹：胸、腹、臀三段，肋骨與肩胛的起伏
  const mus = (d: THREE.Vector3) => 1 + (vnoise3(d.x * 2.5 + 1, d.y * 2.5, d.z * 2.5) - 0.5) * 0.08
  // 牛的軀幹接近方桶形：用超橢球（p = 2.7）讓背平、肚子平、側面直，不像氣球
  const boxy = (d: THREE.Vector3) => mus(d) * Math.pow(Math.pow(Math.abs(d.x), 2.7) + Math.pow(Math.abs(d.y), 2.7) + Math.pow(Math.abs(d.z), 2.4), -1 / 2.7) * 0.93
  b.ellipsoid([0, 1.02, -0.02], [0.32, 0.35, 0.8], PART.BODY, coatCol, { seg: [22, 14], bump: boxy })
  b.ellipsoid([0, 1.0, 0.45], [0.35, 0.4, 0.42], PART.BODY, coatCol, { seg: [16, 12], bump: mus })
  b.ellipsoid([0, 1.06, -0.56], [0.32, 0.36, 0.38], PART.BODY, coatCol, { seg: [16, 12], bump: mus })
  // 肩峰
  b.ellipsoid([0, 1.27, 0.5], [0.17, 0.13, 0.3], PART.BODY, (p, n) => mix(coatCol(p, n), coatDark, 0.35), { seg: [14, 10], pitch: -0.2 })
  // 垂皮：從下巴垂到前胸的皮褶
  b.ellipsoid([0, 0.78, 0.8], [0.055, 0.3, 0.26], PART.BODY, (p, n) => mix(coatCol(p, n), belly, 0.3), { seg: [10, 10], pitch: 0.35 })
  // 脖子
  b.tube(
    [
      [0, 1.12, 0.66],
      [0, 1.1, 0.88],
      [0, 1.04, 1.06],
    ],
    [0.28, 0.24, 0.18],
    PART.HEAD,
    (p) => coatCol(p, new THREE.Vector3(0, 0, 1)),
    12,
  )
  // 頭：長臉往下
  b.ellipsoid([0, 0.99, 1.24], [0.15, 0.17, 0.3], PART.HEAD, (p) => mix(coatDark, coat, 0.4 + sstep(1.4, 1.1, p.z) * 0.4), { seg: [14, 10], pitch: 0.6 })
  b.ellipsoid([0, 0.8, 1.42], [0.125, 0.1, 0.1], PART.HEAD, () => muzzle, { seg: [10, 8] })
  for (const sx of [-1, 1]) {
    // 眼睛、耳朵
    b.ellipsoid([sx * 0.13, 1.06, 1.18], [0.02, 0.02, 0.02], PART.HEAD, () => hex('#0b0806'), { seg: [6, 4] })
    b.ellipsoid([sx * 0.22, 1.07, 1.08], [0.11, 0.03, 0.055], PART.EAR, () => coatDark, { seg: [8, 6], roll: sx * -0.25 })
    // 角：往外、往上彎
    b.tube(
      [
        [sx * 0.09, 1.16, 1.1],
        [sx * 0.24, 1.2, 1.09],
        [sx * 0.34, 1.3, 1.12],
        [sx * 0.37, 1.44, 1.16],
      ],
      [0.05, 0.038, 0.024, 0.006],
      PART.HEAD,
      (_p, t) => mix(horn, hex('#3a3026'), sstep(0.6, 1, t)),
      7,
    )
  }
  // 尾巴：細長，末端一撮毛
  b.tube(
    [
      [0, 1.28, -0.96],
      [0, 1.1, -1.02],
      [0, 0.8, -1.02],
      [0, 0.55, -1.0],
    ],
    [0.04, 0.03, 0.025, 0.02],
    PART.TAIL,
    () => coatDark,
    6,
  )
  b.ellipsoid([0, 0.48, -1.0], [0.05, 0.12, 0.05], PART.TAIL, () => hex('#1e1510'), { seg: [8, 6] })
  // 骨架的輪廓：腰角（髖骨在背後兩側突出）、坐骨、尾根、肩胛、胸前的胸骨
  for (const sx of [-1, 1]) {
    b.ellipsoid([sx * 0.22, 1.3, -0.6], [0.07, 0.06, 0.09], PART.BODY, (p, n) => mix(coatCol(p, n), coatDark, 0.15), { seg: [6, 4] })
    b.ellipsoid([sx * 0.11, 1.22, -0.9], [0.06, 0.07, 0.07], PART.BODY, coatCol, { seg: [6, 4] })
    // 肩胛與上臂的肌肉，前腿接到身上的地方
    b.ellipsoid([sx * 0.235, 1.0, 0.52], [0.075, 0.3, 0.2], PART.BODY, coatCol, { seg: [10, 8], pitch: -0.3 })
    // 後腿大腿的肌肉
    b.ellipsoid([sx * 0.215, 0.98, -0.68], [0.085, 0.28, 0.22], PART.BODY, coatCol, { seg: [10, 8], pitch: 0.15 })
  }
  b.ellipsoid([0, 0.78, 0.68], [0.17, 0.14, 0.14], PART.BODY, (p, n) => mix(coatCol(p, n), belly, 0.35), { seg: [10, 8] })
  // 兩角之間的頭頂（額頂突起）
  b.ellipsoid([0, 1.17, 1.1], [0.1, 0.05, 0.06], PART.HEAD, () => coatDark, { seg: [8, 6] })
  // 鼻孔
  for (const sx of [-1, 1]) b.ellipsoid([sx * 0.05, 0.82, 1.515], [0.022, 0.016, 0.01], PART.HEAD, () => hex('#140e0b'), { seg: [6, 4] })
  for (const [part, sx, front] of [
    [PART.FL, 1, true],
    [PART.FR, -1, true],
    [PART.BL, 1, false],
    [PART.BR, -1, false],
  ] as const) {
    hoofLeg(b, part, sx * 0.19, front ? 0.55 : -0.62, front ? 1.0 : 1.02, front ? 0.16 : 0.17, front, (p) => mix(coat, coatDark, sstep(0.7, 0.15, p.y) * 0.8), hoof, 8)
  }
}

/* ---------------- 鴿子 ---------------- */
function dove(b: AB) {
  const grey = hex('#b9bcc2')
  const light = hex('#dfe0e2')
  const dark = hex('#5d6068')
  const neck = hex('#7a8a80')
  b.ellipsoid([0, 0.12, 0], [0.05, 0.052, 0.105], PART.BODY, (p) => mix(light, grey, sstep(0.09, 0.15, p.y)), { seg: [12, 8], pitch: -0.15 })
  b.ellipsoid([0, 0.15, 0.065], [0.035, 0.038, 0.04], PART.HEAD, () => neck, { seg: [8, 6] })
  b.ellipsoid([0, 0.185, 0.085], [0.028, 0.028, 0.03], PART.HEAD, () => grey, { seg: [8, 6] })
  b.tube(
    [
      [0, 0.183, 0.11],
      [0, 0.18, 0.13],
    ],
    [0.007, 0.002],
    PART.HEAD,
    () => hex('#3a3030'),
    4,
  )
  for (const sx of [-1, 1]) b.ellipsoid([sx * 0.022, 0.19, 0.098], [0.006, 0.006, 0.006], PART.HEAD, () => hex('#7a2010'), { seg: [5, 3] })
  // 尾羽
  b.ellipsoid([0, 0.13, -0.15], [0.04, 0.008, 0.075], PART.TAIL, (p) => mix(grey, dark, sstep(-0.17, -0.21, p.z)), { seg: [8, 4], pitch: -0.1 })
  // 翅膀：張開時是扁平的長橢圓，收起時由著色器轉到身體兩側
  for (const [part, sx] of [
    [PART.WING_L, 1],
    [PART.WING_R, -1],
  ] as const)
    b.ellipsoid([sx * 0.16, 0.155, -0.005], [0.13, 0.008, 0.055], part, (p) => mix(grey, dark, sstep(0.2, 0.28, Math.abs(p.x)) + (Math.abs(p.z + 0.02) < 0.01 ? 0.4 : 0)), { seg: [10, 4] })
  for (const sx of [-1, 1])
    b.tube(
      [
        [sx * 0.02, 0.08, 0.0],
        [sx * 0.02, 0.0, 0.01],
      ],
      [0.006, 0.005],
      PART.FL,
      () => hex('#b0584a'),
      4,
    )
}

const cache = new Map<AnimalKind, THREE.BufferGeometry>()
export function animalGeometry(kind: AnimalKind) {
  let g = cache.get(kind)
  if (g) return g
  const b = new AB()
  if (kind === 'sheep') sheep(b)
  else if (kind === 'goat') goat(b)
  else if (kind === 'ox') ox(b)
  else dove(b)
  g = b.build()
  cache.set(kind, g)
  return g
}
