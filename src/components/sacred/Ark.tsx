/**
 * 法櫃與施恩座（出 25:10-22；37:1-9）
 * - 皂莢木做，長 2.5 肘、寬 1.5 肘、高 1.5 肘，裡外包上精金，四圍鑲金牙邊（25:10-11）
 * - 四個金環安在櫃的四腳上，槓穿在環內，不可抽出來（25:12-15）
 * - 施恩座：精金，長 2.5 肘、寬 1.5 肘（25:17）
 * - 兩個基路伯與施恩座接連一塊，高張翅膀遮掩施恩座，臉對臉，朝著施恩座（25:18-20）
 * 基路伯的形象經文沒有描述（跪姿、人形、羽翼的樣子）都屬推測；槓的方向參王上 8:8。
 * B-6：剖面模式站在幔子前時，櫃身半透明，看得見櫃裡的兩塊法版、金罐、亞倫的杖（出 25:16；來 9:4；民 17:10），不能打開（撒下 6:6–7）。
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { create } from 'zustand'
import { input, useStore } from '../../store'
import { lathe, merge, rbox, smoothProfile, taperTube } from './geom'
import { interior, sacredMat } from './materials'

type M = (n: number) => number

const L = 2.5
const D = 1.5
const HT = 1.5
const FEET = 0.1
const SEAT_T = 0.09

/* ---------- 羽翼 ---------- */
/** 一排羽毛的外形：上緣是翼的前緣，下緣是一根根羽毛的圓尖 */
function featherRow(span: number, chord: (u: number) => number, n: number, lift = 0) {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  // 前緣：從肩膀拱起到翼尖
  const tip = new THREE.Vector2(span, lift)
  s.quadraticCurveTo(span * 0.45, lift + 0.09, tip.x, tip.y)
  // 後緣：每根羽毛一個圓尖，羽尖略朝翼尖方向
  for (let i = n; i >= 0; i--) {
    const u = i / n
    const x = u * span
    const c = chord(u)
    const yEdge = lift * u + 0.09 * 4 * u * (1 - u) * 0.5
    const xTip = x - 0.02 - u * 0.03
    const prevX = ((i - 0.5) / n) * span
    s.quadraticCurveTo(xTip + 0.03, yEdge - c, xTip, yEdge - c)
    if (i > 0) s.quadraticCurveTo(prevX, yEdge - c * 0.78, Math.max(prevX - 0.01, 0), yEdge - c * 0.7)
  }
  s.lineTo(0, -chord(0) * 0.6)
  s.lineTo(0, 0)
  return s
}

/** 一隻翅膀（三層羽毛），本地座標：x 沿翼展，-y 是羽尖方向，z 是厚度 */
function wing(span: number) {
  const rows = [
    { span, n: 11, chord: (u: number) => 0.3 * (1 - 0.5 * u) + 0.12 * Math.sin(Math.PI * u), z: 0 },
    { span: span * 0.8, n: 10, chord: (u: number) => 0.17 * (1 - 0.4 * u) + 0.04, z: 0.016 },
    { span: span * 0.58, n: 8, chord: (u: number) => 0.09 + 0.02 * (1 - u), z: 0.03 },
  ]
  const parts = rows.map((r, i) => {
    const g = new THREE.ExtrudeGeometry(featherRow(r.span, r.chord, r.n, 0.06 * (1 - i * 0.3)), {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 1,
      curveSegments: 4,
    })
    return g.translate(0, 0, r.z)
  })
  const g = merge(parts)
  // 翼面略為拱起（向 -z 彎成弧）
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / span
    const y = p.getY(i)
    p.setZ(i, p.getZ(i) - 0.1 * Math.sin(Math.PI * Math.min(Math.max(x, 0), 1)) + y * 0.15)
  }
  g.computeVertexNormals()
  return g
}

/** 把翅膀的本地座標 (x 翼展, -y 羽尖, z 厚度) 對到世界方向 */
function orientWing(g: THREE.BufferGeometry, root: THREE.Vector3, spanDir: THREE.Vector3, trailDir: THREE.Vector3) {
  const S = spanDir.clone().normalize()
  const T = trailDir.clone().sub(S.clone().multiplyScalar(trailDir.dot(S))).normalize()
  const N = new THREE.Vector3().crossVectors(S, T)
  // 基底 (S, -T, -N)：行列式為 +1，不會翻面
  const mtx = new THREE.Matrix4().makeBasis(S, T.clone().negate(), N.clone().negate()).setPosition(root)
  return g.applyMatrix4(mtx)
}

/* ---------- 基路伯（面向 +x，跪在施恩座的一端） ---------- */
/**
 * 展翅的人形：跪姿、長袍、胸肩、雙臂在胸前、低頭的臉（眉骨、鼻、下巴、髮），雙翼從背後高張、向前遮掩施恩座（出 25:20）。
 * 經文只說「高張翅膀、臉對臉、朝著施恩座」；人形與跪姿是常見的重建，屬推測。
 */
function cherub() {
  const parts: THREE.BufferGeometry[] = []
  // 跪姿的下半身：膝在前、腳跟在後，長袍蓋住大腿
  const skirt = lathe(smoothProfile([[0.0, 0.0], [0.2, 0.0], [0.215, 0.04], [0.19, 0.16], [0.15, 0.3], [0.12, 0.4], [0.0, 0.42]], 20), 28)
  const sp = skirt.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i)
    const y = sp.getY(i)
    const z = sp.getZ(i)
    const phi = Math.atan2(z, x)
    // 前後拉長（膝蓋向前），衣褶
    const fold = 1 + 0.05 * Math.sin(phi * 11) * (1 - THREE.MathUtils.smoothstep(y, 0.05, 0.35))
    const fwd = x > 0 ? 1.45 - y * 1.1 : 1.05
    sp.setXYZ(i, x * fwd * fold + 0.02, y, z * 0.95 * fold)
  }
  skirt.computeVertexNormals()
  parts.push(skirt)
  // 腳跟與腳掌（從袍後露出）
  for (const s of [-1, 1]) parts.push(new THREE.CapsuleGeometry(0.03, 0.08, 3, 8).rotateZ(Math.PI / 2).translate(-0.24, 0.03, s * 0.07))
  // 軀幹：腰細、胸寬、肩方
  const torso = lathe(smoothProfile([[0.0, 0.34], [0.115, 0.36], [0.11, 0.42], [0.125, 0.5], [0.14, 0.58], [0.15, 0.64], [0.13, 0.69], [0.06, 0.72], [0.0, 0.73]], 20), 24)
  torso.scale(0.72, 1, 1.18)
  const tp = torso.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i)
    // 上身略前傾，胸口挺起
    const x = tp.getX(i) + (y - 0.34) * 0.12 + (tp.getX(i) > 0 ? 0.02 * Math.exp(-(((y - 0.57) / 0.06) ** 2)) : 0)
    tp.setX(i, x)
  }
  torso.computeVertexNormals()
  parts.push(torso)
  // 腰帶
  parts.push(new THREE.TorusGeometry(0.11, 0.014, 6, 24).rotateX(Math.PI / 2).scale(0.74, 1, 1.18).translate(0.012, 0.4, 0))
  // 肩膀
  for (const s of [-1, 1]) parts.push(new THREE.SphereGeometry(0.058, 12, 10).scale(1, 0.9, 1).translate(0.04, 0.655, s * 0.165))
  // 雙臂：上臂垂下，前臂向前，雙手在胸前合攏（敬拜）
  for (const s of [-1, 1]) {
    const arm = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.04, 0.65, s * 0.17),
      new THREE.Vector3(0.05, 0.53, s * 0.18),
      new THREE.Vector3(0.1, 0.47, s * 0.15),
      new THREE.Vector3(0.19, 0.54, s * 0.05),
    ])
    parts.push(taperTube(arm, (t) => 0.042 - t * 0.016, 16, 10))
    // 袖口
    parts.push(new THREE.TorusGeometry(0.03, 0.008, 6, 14).rotateY(Math.PI / 2).rotateZ(0.6).translate(0.15, 0.5, s * 0.1))
    // 手掌（併攏）
    parts.push(new THREE.SphereGeometry(0.026, 10, 8).scale(1.5, 1.2, 0.55).rotateZ(0.7).translate(0.215, 0.565, s * 0.018))
  }
  // 頸
  parts.push(lathe([[0.042, 0], [0.038, 0.06], [0.04, 0.09]], 12).rotateZ(-0.3).translate(0.06, 0.7, 0))
  // 頭：橢圓，低頭望著施恩座
  const skull = new THREE.SphereGeometry(0.075, 20, 16).scale(0.95, 1.12, 0.85)
  const face: THREE.BufferGeometry[] = [skull]
  // 眉骨
  face.push(new THREE.CapsuleGeometry(0.012, 0.07, 3, 8).rotateX(Math.PI / 2).translate(0.065, 0.022, 0))
  // 鼻樑與鼻尖
  face.push(new THREE.ConeGeometry(0.014, 0.05, 8).rotateZ(-Math.PI / 2 + 0.35).translate(0.077, -0.004, 0))
  // 嘴唇與下巴
  face.push(new THREE.CapsuleGeometry(0.008, 0.026, 3, 6).rotateX(Math.PI / 2).translate(0.066, -0.045, 0))
  face.push(new THREE.SphereGeometry(0.022, 10, 8).scale(1, 0.8, 1.2).translate(0.055, -0.072, 0))
  // 眼窩（凸起的眼瞼，讓光影出現眼睛）
  for (const s of [-1, 1]) face.push(new THREE.SphereGeometry(0.011, 8, 6).scale(0.6, 0.7, 1.2).translate(0.07, 0.004, s * 0.026))
  // 耳
  for (const s of [-1, 1]) face.push(new THREE.SphereGeometry(0.014, 8, 6).scale(0.5, 1.2, 0.6).translate(0.0, 0.0, s * 0.066))
  // 頭髮：後腦一層髮與髮帶
  face.push(new THREE.SphereGeometry(0.082, 18, 12, Math.PI * 0.55, Math.PI * 1.9, 0, Math.PI * 0.62).scale(0.97, 1.1, 0.9).translate(-0.006, 0.006, 0))
  face.push(new THREE.TorusGeometry(0.077, 0.009, 6, 24).rotateX(Math.PI / 2).rotateZ(0.25).scale(0.97, 1, 0.88).translate(0.0, 0.035, 0))
  const headGeo = merge(face).applyMatrix4(new THREE.Matrix4().makeRotationZ(-0.42))
  parts.push(headGeo.translate(0.12, 0.84, 0))
  // 翅膀：從肩胛高張，向前伸到施恩座中央上方，彼此相對（25:20）
  for (const s of [-1, 1]) {
    const root = new THREE.Vector3(-0.04, 0.66, s * 0.11)
    const span = new THREE.Vector3(0.82, 0.5, s * 0.2)
    const trail = new THREE.Vector3(-0.1, -0.6, s * 0.8)
    parts.push(orientWing(wing(1.02), root, span, trail))
  }
  return merge(parts)
}

export function buildArk() {
  const gold: THREE.BufferGeometry[] = []
  const body = HT - SEAT_T - FEET
  // 四腳
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]])
    gold.push(rbox(0.2, FEET + 0.02, 0.2, 0.03).translate(sx * (L / 2 - 0.12), FEET / 2, sz * (D / 2 - 0.12)))
  // 櫃身
  gold.push(rbox(L, body, D, 0.03).translate(0, FEET + body / 2, 0))
  // 外壁的框與嵌板
  const frame = (len: number, z: number, rot: number) => {
    const f: THREE.BufferGeometry[] = []
    f.push(rbox(len - 0.06, 0.08, 0.03, 0.01).translate(0, FEET + 0.1, 0))
    f.push(rbox(len - 0.06, 0.06, 0.03, 0.01).translate(0, FEET + body - 0.17, 0))
    const n = len > 2 ? 4 : 2
    for (let i = 0; i <= n; i++) f.push(rbox(0.06, body - 0.3, 0.03, 0.01).translate(-len / 2 + 0.06 + (i * (len - 0.12)) / n, FEET + body / 2 - 0.03, 0))
    // 嵌板中央的菱形飾片
    for (let i = 0; i < n; i++)
      f.push(
        new THREE.OctahedronGeometry(0.12, 0)
          .scale(1, 1.3, 0.12)
          .translate(-len / 2 + 0.06 + ((i + 0.5) * (len - 0.12)) / n, FEET + body / 2 - 0.03, 0),
      )
    return merge(f).translate(0, 0, z).rotateY(rot)
  }
  gold.push(frame(L, D / 2 + 0.005, 0), frame(L, D / 2 + 0.005, Math.PI), frame(D, L / 2 + 0.005, Math.PI / 2), frame(D, L / 2 + 0.005, -Math.PI / 2))
  // 金牙邊：櫃口四圍的冠邊（25:11）
  const crownY = FEET + body - 0.05
  for (const s of [-1, 1]) {
    gold.push(rbox(L + 0.06, 0.1, 0.05, 0.02).translate(0, crownY, s * (D / 2 + 0.01)))
    gold.push(rbox(0.05, 0.1, D + 0.06, 0.02).translate(s * (L / 2 + 0.01), crownY, 0))
    gold.push(new THREE.CapsuleGeometry(0.02, L + 0.04, 3, 8).rotateZ(Math.PI / 2).translate(0, crownY - 0.07, s * (D / 2 + 0.02)))
    gold.push(new THREE.CapsuleGeometry(0.02, D + 0.04, 3, 8).rotateX(Math.PI / 2).translate(s * (L / 2 + 0.02), crownY - 0.07, 0))
  }
  // 施恩座
  gold.push(rbox(L + 0.02, SEAT_T, D + 0.02, 0.025).translate(0, HT - SEAT_T / 2, 0))
  // 四個金環在四腳上，兩根槓沿長邊（向東伸出）
  const poleY = 0.36
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      gold.push(new THREE.TorusGeometry(0.075, 0.02, 8, 18).rotateY(Math.PI / 2).translate(sx * (L / 2 - 0.25), poleY, sz * (D / 2 + 0.07)))
      gold.push(rbox(0.06, 0.1, 0.08, 0.015).translate(sx * (L / 2 - 0.25), poleY + 0.08, sz * (D / 2 + 0.03)))
    }
    gold.push(new THREE.CapsuleGeometry(0.05, L + 2, 4, 12).rotateZ(Math.PI / 2).translate(0, poleY, sz * (D / 2 + 0.07)))
  }
  // 兩個基路伯，在施恩座兩頭，臉對臉
  const c = cherub()
  const cherubs = merge([c.clone().translate(-L / 2 + 0.36, HT, 0), c.clone().rotateY(Math.PI).translate(L / 2 - 0.36, HT, 0)])
  return { chest: merge(gold), cherubs }
}

/* ---------- 櫃裡的東西（只在剖面透視時出現；形狀都是推測） ---------- */
export function buildContents() {
  // 兩塊石版（出 25:16；申 10:1-5）：上緣圓弧是後世常見畫法，屬推測
  const tablet = () => {
    const s = new THREE.Shape()
    const w = 0.34
    const h = 0.62
    s.moveTo(-w / 2, 0)
    s.lineTo(w / 2, 0)
    s.lineTo(w / 2, h - w / 2)
    s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false)
    s.lineTo(-w / 2, 0)
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 12 })
    // 刻字的橫紋（淺淺的凹槽，用頂點略為內縮表現）
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i)
      const z = p.getZ(i)
      if (z > 0.07 && y > 0.06 && y < h - 0.1) p.setZ(i, z - 0.006 * (Math.sin(y * 90) > 0.4 ? 1 : 0))
    }
    g.computeVertexNormals()
    return g.translate(0, 0, -0.035)
  }
  const stone = merge([
    tablet().rotateY(Math.PI / 2).rotateZ(0.05).translate(-0.62, FEET + 0.04, -0.2),
    tablet().rotateY(Math.PI / 2).rotateZ(-0.05).translate(-0.62, FEET + 0.04, 0.2),
  ])
  // 盛嗎哪的金罐（來 9:4）
  const jar = lathe(smoothProfile([[0.0, 0], [0.09, 0.0], [0.13, 0.08], [0.14, 0.2], [0.1, 0.32], [0.07, 0.36], [0.085, 0.4], [0.0, 0.41]], 24), 24).translate(0.35, FEET + 0.02, -0.25)
  // 亞倫的杖：發了芽、生了花苞、開了花、結了熟杏（民 17:8）
  const rodCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.0, FEET + 0.08, 0.38),
    new THREE.Vector3(-0.2, FEET + 0.1, 0.36),
    new THREE.Vector3(0.5, FEET + 0.12, 0.38),
    new THREE.Vector3(1.05, FEET + 0.14, 0.36),
  ])
  const rod = [taperTube(rodCurve, (t) => 0.028 - t * 0.008, 24, 8)]
  const buds: THREE.BufferGeometry[] = []
  for (let i = 0; i < 7; i++) {
    const t = 0.2 + i * 0.11
    const p = rodCurve.getPointAt(t)
    const up = new THREE.Vector3(Math.sin(i * 2.1) * 0.6, 1, Math.cos(i * 2.1) * 0.6).normalize()
    const tip = p.clone().addScaledVector(up, 0.06)
    rod.push(taperTube(new THREE.LineCurve3(p, tip), () => 0.007, 2, 5))
    if (i % 3 === 0) buds.push(new THREE.SphereGeometry(0.03, 8, 6).scale(0.8, 1.2, 0.8).translate(tip.x, tip.y + 0.02, tip.z)) // 熟杏
    else if (i % 3 === 1) buds.push(new THREE.ConeGeometry(0.035, 0.03, 5).translate(tip.x, tip.y + 0.012, tip.z)) // 花
    else buds.push(new THREE.SphereGeometry(0.016, 6, 5).scale(1, 1.6, 1).translate(tip.x, tip.y + 0.01, tip.z)) // 花苞
  }
  return { stone, jar, rod: merge(rod), buds: merge(buds) }
}

/* ---------- 剖面模式的透視：站在幔子前、開剖面時，法櫃變半透明 ---------- */
export const useArkView = create<{ on: boolean }>(() => ({ on: false }))
/** 玩家（公尺）是否在幔子前的觀看區（肘：x -20.5～-14.5，|z| < 5） */
export function inVeilZone(x: number, z: number, C: number) {
  const xc = x / C
  return xc < -14.5 && xc > -21 && Math.abs(z / C) < 5
}

const contentMats = {
  stone: interior(new THREE.MeshStandardMaterial({ color: '#8d8a84', roughness: 0.85 })),
  rod: interior(new THREE.MeshStandardMaterial({ color: '#6a4a2c', roughness: 0.8 })),
  bud: interior(new THREE.MeshStandardMaterial({ color: '#efe2d0', roughness: 0.7, emissive: '#3a2a1a', emissiveIntensity: 0.2 })),
}

export function Ark({ m }: { m: M }) {
  const geo = useMemo(buildArk, [])
  const inside = useMemo(buildContents, [])
  const H = m(HT)
  // 櫃身用自己的材質（透視時要變透明，不能動到共用的金）
  const xmat = useMemo(() => interior(sacredMat.gold.clone()), [])
  const box = useRef<THREE.Group>(null)
  const k = useRef(0)
  useFrame((_, dt) => {
    const want = useStore.getState().cutaway && inVeilZone(input.player.x, input.player.z, m(1))
    if (want !== useArkView.getState().on) useArkView.setState({ on: want })
    k.current += ((want ? 1 : 0) - k.current) * Math.min(1, dt * 3)
    const x = k.current
    const transparent = x > 0.01
    if (xmat.transparent !== transparent) {
      xmat.transparent = transparent
      xmat.depthWrite = !transparent
      xmat.needsUpdate = true
    }
    xmat.opacity = 1 - x * 0.72
    if (box.current) box.current.visible = x > 0.01
  })
  return (
    <group position={[m(-25), 0, 0]}>
      <pointLight color="#fff1c9" position={[0, H + 1.2, 0]} intensity={2.5} distance={6} decay={1.5} />
      <group scale={m(1)}>
        <group ref={box} visible={false}>
          <mesh geometry={inside.stone} material={contentMats.stone} />
          <mesh geometry={inside.jar} material={sacredMat.goldFine} />
          <mesh geometry={inside.rod} material={contentMats.rod} />
          <mesh geometry={inside.buds} material={contentMats.bud} />
          <pointLight color="#ffe2b0" position={[0, 0.8, 0]} intensity={0.6} distance={2.2} decay={1.5} />
        </group>
        <mesh geometry={geo.chest} material={xmat} castShadow receiveShadow renderOrder={2} />
        <mesh geometry={geo.cherubs} material={sacredMat.gold} castShadow receiveShadow />
      </group>
    </group>
  )
}
