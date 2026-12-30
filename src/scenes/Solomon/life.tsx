/**
 * 第 5 章的情境：獻殿日（王上 8；代下 5–7）。
 * - 遠景人群（InstancedMesh）：大院裡聚集的以色列會眾、內院的長老、壇東邊穿細麻衣的利未歌唱者（代下 5:12）、
 *   從俄斐勒上來的人流（沿路來回走，不會在看得到的地方瞬間出現或消失）、城裡的居民。數量固定，不隨畫質增減。
 * - 近處的程序人物（people/）：所羅門在銅臺上跪下禱告（代下 6:13）、祭司、利未人、城門的守衛、城裡的人。
 */
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Person, STYLES, type Action, type PersonStyle } from '../../components/Person'
import { ALTAR, C, INNER, PALACE_Y, PLATFORM, SEA, TY, cx, cz } from './data'
import { surfaceY } from './terrain'
import { useStore } from '../../store'
import { Herd, type HerdAnimal } from '../Herod/animals/Herd'
import { dutyMats, silverTrumpet } from '../../components/people/duties'
import { dedLive } from './dedication'

/* ---------------- 遠景人群 ---------------- */
function lathe(prof: [number, number][], seg: number) {
  return new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), seg)
}
function figureGeo() {
  // 長袍＋披在肩上的外衣＋頭巾（一個網格）；臉另一個網格
  const body = lathe([[0, 0], [0.26, 0.02], [0.25, 0.45], [0.21, 0.95], [0.235, 1.25], [0.2, 1.36], [0.12, 1.44], [0, 1.47]], 6)
  body.scale(1, 1, 0.72)
  const hood = new THREE.SphereGeometry(0.128, 6, 3, 0, Math.PI * 2, 0, Math.PI * 0.66).translate(0, 1.57, -0.015)
  const drape = new THREE.CylinderGeometry(0.13, 0.25, 0.55, 4, 1, true, Math.PI * 0.6, Math.PI * 0.8).translate(0, 1.18, -0.02)
  const head = new THREE.SphereGeometry(0.105, 6, 4).scale(0.95, 1.1, 1).translate(0, 1.55, 0.012)
  return { body: mergeGeos([body, hood, drape]), head }
}
function mergeGeos(list: THREE.BufferGeometry[]) {
  const ns = list.map((g) => (g.index ? g.toNonIndexed() : g))
  const n = ns.reduce((a, g) => a + g.attributes.position.count, 0)
  const pos = new Float32Array(n * 3)
  const nor = new Float32Array(n * 3)
  let o = 0
  for (const g of ns) {
    pos.set(g.attributes.position.array as Float32Array, o * 3)
    nor.set(g.attributes.normal.array as Float32Array, o * 3)
    o += g.attributes.position.count
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  return g
}

const ROBES = ['#e6dcc6', '#d8ccb0', '#cdbb98', '#b9a27c', '#8a6c4e', '#6e4a36', '#7d3a34', '#3a4f72', '#c9b48e', '#efe8d8', '#a8957a', '#5b4a3c', '#e2d4b2', '#6a4a6a']
const WHITE = ['#f1ece2', '#ebe5d8', '#f4efe6']
const SKIN = ['#b07a52', '#a06c48', '#c08a62', '#8e5e3e', '#b98660']

interface Agent {
  x: number
  y: number
  z: number
  yaw: number
  /** 0 站著 1 沿路線來回 */
  kind: 0 | 1
  s: number
  sp: number
  dir: 1 | -1
  lane: number
  white: boolean
  /** 樂器：0 歌唱（沒有樂器）、1 銀號、2 鈸、3 瑟（大豎琴 nevel）、4 琴（kinnor） */
  role?: 0 | 1 | 2 | 3 | 4
}

/* ---------------- 樂器（代下 5:12：鈸、瑟、琴、號） ---------------- */
/** 鈸：一片，沿 +z 是正面（凹面朝外） */
function cymbalGeo() {
  return lathe([[0, 0.012], [0.03, 0.012], [0.04, 0.004], [0.11, -0.006], [0.125, -0.012], [0.12, -0.016], [0.035, -0.003], [0, 0]], 20).rotateX(Math.PI / 2)
}
/** 瑟（nevel）：較大的三角形豎琴，抱在左肩前（形狀照近東浮雕，屬推測） */
function harpGeo() {
  const b: THREE.BufferGeometry[] = []
  const bar = (a: [number, number, number], c: [number, number, number], r: number) => {
    const A = new THREE.Vector3(...a)
    const C = new THREE.Vector3(...c)
    const L = A.distanceTo(C)
    const g = new THREE.CylinderGeometry(r, r, L, 6)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), C.clone().sub(A).normalize()))
    g.translate((A.x + C.x) / 2, (A.y + C.y) / 2, (A.z + C.z) / 2)
    b.push(g)
  }
  // 音箱（斜立的長箱）、橫桿、前柱
  bar([0, 0, 0], [0, 0.95, -0.12], 0.05)
  bar([0, 0.95, -0.12], [0, 0.78, 0.42], 0.025)
  bar([0, 0.02, 0.05], [0, 0.78, 0.42], 0.02)
  for (let i = 1; i < 9; i++) {
    const t = i / 9
    bar([0, t * 0.92, -t * 0.11 + 0.02], [0, 0.02 + t * 0.76, 0.05 + t * 0.37], 0.004)
  }
  return mergeGeos(b)
}
/** 琴（kinnor）：不對稱的兩臂、橫木、音箱 */
function lyreGeo() {
  const b: THREE.BufferGeometry[] = [new THREE.BoxGeometry(0.06, 0.16, 0.3)]
  b.push(new THREE.BoxGeometry(0.03, 0.42, 0.03).rotateX(0.12).translate(0, 0.27, -0.12))
  b.push(new THREE.BoxGeometry(0.03, 0.36, 0.03).rotateX(-0.2).translate(0, 0.24, 0.12))
  b.push(new THREE.BoxGeometry(0.03, 0.03, 0.34).rotateX(0.18).translate(0, 0.46, 0.0))
  for (let i = 0; i < 6; i++) b.push(new THREE.BoxGeometry(0.004, 0.32, 0.004).translate(0, 0.27, -0.09 + i * 0.036))
  return mergeGeos(b)
}


/** 上殿的路：俄斐勒街道 → 王宮南門 → 王宮的路 → 台階 → 內院南門前 */
const ROUTE: [number, number][] = [
  [28, 330],
  [28, 262],
  [28, 236],
  [28, 60],
  [28, 41],
  [28, 32],
]
const SEG = ROUTE.slice(1).map((p, i) => Math.hypot(p[0] - ROUTE[i][0], p[1] - ROUTE[i][1]))
const ROUTE_LEN = SEG.reduce((a, b) => a + b, 0)
function routeAt(s: number): [number, number] {
  let d = Math.min(Math.max(s, 0), ROUTE_LEN)
  for (let i = 0; i < SEG.length; i++) {
    if (d <= SEG[i]) {
      const t = d / SEG[i]
      return [ROUTE[i][0] + (ROUTE[i + 1][0] - ROUTE[i][0]) * t, ROUTE[i][1] + (ROUTE[i + 1][1] - ROUTE[i][1]) * t]
    }
    d -= SEG[i]
  }
  return ROUTE[ROUTE.length - 1]
}

export function Crowd() {
  const quality = useStore((s) => s.quality)
  const { agents, body, head } = useMemo(() => {
    let sd = 5150
    const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296)
    const agents: Agent[] = []
    const add = (a: Partial<Agent> & { x: number; z: number }) =>
      agents.push({ y: surfaceY(a.x, a.z), yaw: 0, kind: 0, s: 0, sp: 1, dir: 1, lane: 0, white: false, ...a })
    // 大院裡的會眾：面向殿（西），一排排站著（王上 8:2、14）
    const ie = cx(INNER.e) + 3
    for (let row = 0; row < 26; row++)
      for (let k = 0; k < 40; k++) {
        if (r() < 0.62) continue
        const x = ie + 1.5 + row * 1.25 + (r() - 0.5) * 0.5
        const z = -46 + k * 2.1 + (r() - 0.5) * 0.8
        if (Math.abs(z) < 4.5 && x < ie + 14) continue // 東門前留路
        add({ x, z, yaw: -Math.PI / 2 + (r() - 0.5) * 0.5 })
      }
    // 大院南側（台階上來的地方兩旁）
    for (let i = 0; i < 90; i++) {
      const x = -50 + r() * 140
      const z = cz(INNER.half) + 2.5 + r() * 8
      if (x > 18 && x < 38) continue
      add({ x, z, yaw: Math.PI + (r() - 0.5) * 0.8 })
    }
    // 內院南北兩側的長老與族長（王上 8:1）
    for (let i = 0; i < 110; i++) {
      const s = r() < 0.5 ? -1 : 1
      const x = cx(40) + r() * (cx(INNER.e) - cx(40) - 2)
      const z = s * (cz(INNER.half) - 1.5 - r() * 6)
      if (s > 0 && Math.hypot(x - cx(SEA.u), z - cz(SEA.v)) < 5) continue
      if (s > 0 && x > 22 && x < 34) continue
      add({ x, z, yaw: -Math.PI / 2 + (r() - 0.5) * 0.9 })
    }
    // 壇的東邊：穿細麻衣的利未歌唱者與一百二十個吹號的祭司（代下 5:12）
    // 前六排的前一百二十個是吹號的祭司；後面四排是敲鈸、鼓瑟、彈琴、歌唱的利未人（樂器輪流）
    let horns = 0
    for (let row = 0; row < 11; row++)
      for (let k = 0; k < 22; k++) {
        const x = cx(ALTAR.u + 14) + row * 0.95
        const z = -11 + k * 1.05 + (row % 2) * 0.5
        const role = horns < 120 ? 1 : ((([2, 3, 4, 0, 4, 0] as const)[(k + row) % 6]) as 0 | 2 | 3 | 4)
        if (role === 1) horns++
        add({ x, z, yaw: -Math.PI / 2, white: true, role })
      }
    // 祭司在壇的周圍
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2
      const R = cz(ALTAR.s) / 2 + 2.2
      const x = cx(ALTAR.u) + Math.cos(a) * R
      const z = Math.sin(a) * R
      if (z > 4 && Math.abs(x - cx(ALTAR.u)) < 3) continue
      add({ x, z, yaw: Math.atan2(cx(ALTAR.u) - x, -z), white: true })
    }
    // 上殿的人流：沿路來回（到了盡頭轉身，不會瞬間消失）
    for (let i = 0; i < 150; i++) {
      const dir = (r() < 0.65 ? 1 : -1) as 1 | -1
      add({ x: 28, z: 300, kind: 1, s: r() * ROUTE_LEN, sp: 0.95 + r() * 0.35, dir, lane: dir * (0.8 + r() * 4.2) })
    }
    // 王宮院子與城裡的人
    for (let i = 0; i < 70; i++) {
      const x = 14 + r() * 28
      const z = 60 + r() * 170
      if (Math.abs(x - 28) < 6.5) continue
      add({ x, z, yaw: r() * 6.28 })
    }
    for (let i = 0; i < 80; i++) {
      const x = 18 + r() * 20
      const z = 266 + r() * 200
      if (Math.abs(x - 28) < 2) continue
      add({ x, z, yaw: r() * 6.28 })
    }
    const fg = figureGeo()
    return { agents, body: fg.body, head: fg.head }
  }, [])
  const bRef = useRef<THREE.InstancedMesh>(null)
  const hRef = useRef<THREE.InstancedMesh>(null)
  const inst = useMemo(() => {
    const by = (r: number) => agents.map((a, i) => (a.role === r ? i : -1)).filter((i) => i >= 0)
    return { horn: by(1), cym: by(2), harp: by(3), lyre: by(4) }
  }, [agents])
  const geos = useMemo(() => ({ horn: silverTrumpet(), cym: cymbalGeo(), harp: harpGeo(), lyre: lyreGeo() }), [])
  const instMats = useMemo(() => {
    const m = dutyMats()
    return { silver: m.silver, bronze: new THREE.MeshStandardMaterial({ color: '#d7a25a', metalness: 1, roughness: 0.3 }), wood: new THREE.MeshStandardMaterial({ color: '#7a5634', roughness: 0.7 }) }
  }, [])
  const hornRef = useRef<THREE.InstancedMesh>(null)
  const cymRef = useRef<THREE.InstancedMesh>(null)
  const harpRef = useRef<THREE.InstancedMesh>(null)
  const lyreRef = useRef<THREE.InstancedMesh>(null)
  const tmp = useMemo(() => ({ A: new THREE.Matrix4(), L: new THREE.Matrix4(), R: new THREE.Matrix4(), E: new THREE.Euler(), Q: new THREE.Quaternion(), P: new THREE.Vector3(), S: new THREE.Vector3(1, 1, 1) }), [])
  const bodyMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.95 }), [])
  const headMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.7 }), [])
  useEffect(() => {
    const c = new THREE.Color()
    agents.forEach((a, i) => {
      bRef.current!.setColorAt(i, c.set(a.white ? WHITE[i % 3] : ROBES[(i * 7 + (i >> 3)) % ROBES.length]))
      hRef.current!.setColorAt(i, c.set(a.white ? '#f1ece2' : SKIN[i % SKIN.length]))
    })
    bRef.current!.instanceColor!.needsUpdate = true
    hRef.current!.instanceColor!.needsUpdate = true
  }, [agents])
  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = state.clock.elapsedTime
    const B = bRef.current
    const H = hRef.current
    if (!B || !H) return
    const ba = B.instanceMatrix.array as Float32Array
    const ha = H.instanceMatrix.array as Float32Array
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i]
      let moving = false
      if (a.kind === 1) {
        a.s += a.sp * dt * a.dir
        if (a.s > ROUTE_LEN) {
          a.s = ROUTE_LEN
          a.dir = -1
          a.lane = -Math.abs(a.lane)
        } else if (a.s < 0) {
          a.s = 0
          a.dir = 1
          a.lane = Math.abs(a.lane)
        }
        const [px, pz] = routeAt(a.s)
        const [qx, qz] = routeAt(a.s + 1)
        const fx = qx - px
        const fz = qz - pz
        const fl = Math.hypot(fx, fz) || 1
        a.x = px + (fz / fl) * a.lane
        a.z = pz - (fx / fl) * a.lane
        a.y = surfaceY(a.x, a.z)
        a.yaw = Math.atan2(fx * a.dir, fz * a.dir)
        moving = true
      }
      const bob = moving ? Math.abs(Math.sin(t * 6 * a.sp + i)) * 0.035 : 0
      const sway = moving ? Math.sin(t * 3 * a.sp + i) * 0.03 : Math.sin(t * 0.6 + i) * 0.018
      const cs = Math.cos(a.yaw)
      const sn = Math.sin(a.yaw)
      const k = 0.92 + ((i * 37) % 17) / 100
      const o = i * 16
      ba[o] = cs * k
      ba[o + 1] = sway * k
      ba[o + 2] = -sn * k
      ba[o + 3] = 0
      ba[o + 4] = -sway * cs * k
      ba[o + 5] = k
      ba[o + 6] = sway * sn * k
      ba[o + 7] = 0
      ba[o + 8] = sn * k
      ba[o + 9] = 0
      ba[o + 10] = cs * k
      ba[o + 11] = 0
      ba[o + 12] = a.x
      ba[o + 13] = a.y + bob
      ba[o + 14] = a.z
      ba[o + 15] = 1
      for (let j = 0; j < 16; j++) ha[o + j] = ba[o + j]
    }
    B.instanceMatrix.needsUpdate = true
    H.instanceMatrix.needsUpdate = true
    // 樂器跟著拿著它的人；獻殿時舉起銀號、鈸相擊、撥琴
    const { A, L, E, Q, P, S: SC } = tmp
    const local = (mesh: THREE.InstancedMesh | null, list: number[], pose: (i: number, k: number) => [number, number, number, number, number], per = 1) => {
      if (!mesh) return
      for (let j = 0; j < list.length; j++) {
        const i = list[j]
        A.fromArray(ba, i * 16)
        for (let k = 0; k < per; k++) {
          const [px, py, pz, rx, ry] = pose(i, k)
          P.set(px, py, pz)
          Q.setFromEuler(E.set(rx, ry, 0))
          L.compose(P, Q, SC)
          L.premultiply(A)
          L.toArray(mesh.instanceMatrix.array as Float32Array, (j * per + k) * 16)
        }
      }
      mesh.instanceMatrix.needsUpdate = true
    }
    const h = dedLive.horn
    const pl = dedLive.play
    // 銀號：平常斜斜地拿在身側（號口朝下），吹的時候舉到嘴邊、號口朝前上方
    local(hornRef.current, inst.horn, (i) => {
      const w = Math.min(1, h * (1.1 + ((i * 13) % 7) / 20))
      return [0.16 * (1 - w), 1.05 + 0.48 * w, 0.08 + 0.04 * w, 1.15 * (1 - w) - 0.28 * w, 0]
    })
    // 鈸：兩片在胸前，演奏時一拍一拍地相擊
    local(
      cymRef.current,
      inst.cym,
      (i, k) => {
        const beat = Math.max(0, Math.sin(t * 6.8 + i * 0.3))
        const open = 0.05 + (pl > 0 ? 0.16 * Math.pow(1 - beat, 2) * pl : 0.12)
        return [(k ? 1 : -1) * open, 1.25, 0.28, 0, (k ? -1 : 1) * Math.PI / 2]
      },
      2,
    )
    // 瑟：抱在左肩前；琴：斜抱在胸前，演奏時輕輕晃
    local(harpRef.current, inst.harp, (i) => [-0.12, 0.62, 0.3, Math.sin(t * 3 + i) * 0.03 * pl, 0.05])
    local(lyreRef.current, inst.lyre, (i) => [0.05, 1.05, 0.3, -0.35 + Math.sin(t * 5 + i) * 0.05 * pl, 0.2])
  })
  return (
    <>
      <instancedMesh ref={bRef} args={[body, bodyMat, agents.length]} castShadow={quality !== 'low'} receiveShadow frustumCulled={false} />
      <instancedMesh ref={hRef} args={[head, headMat, agents.length]} frustumCulled={false} />
      <instancedMesh ref={hornRef} args={[geos.horn, instMats.silver, inst.horn.length]} frustumCulled={false} />
      <instancedMesh ref={cymRef} args={[geos.cym, instMats.bronze, inst.cym.length * 2]} frustumCulled={false} />
      <instancedMesh ref={harpRef} args={[geos.harp, instMats.wood, inst.harp.length]} frustumCulled={false} />
      <instancedMesh ref={lyreRef} args={[geos.lyre, instMats.wood, inst.lyre.length]} frustumCulled={false} />
    </>
  )
}

/* ---------------- 近處的人物 ---------------- */
interface NpcDef {
  style: PersonStyle
  at: [number, number, number]
  yaw: number
  action: Action
  seed: number
  path?: [number, number][]
  /** 手上的樂器（獻殿時演奏） */
  held?: 'trumpet' | 'cymbal' | 'lyre'
}
const S = STYLES
/** 所羅門王：紫色外袍、金色腰帶（服色屬推測） */
const KING: PersonStyle = { kind: 'man', robe: '#efe6d2', sash: '#c49a4a', head: '#e9dcc0', mantle: '#5a2675', stripe: '#c49a4a', beard: true }
const W = -Math.PI / 2
const NPCS: NpcDef[] = [
  // 所羅門在銅臺上，當著會眾跪下，向天舉手（代下 6:13；王上 8:22、54）
  { style: KING, at: [cx(PLATFORM.u), cz(PLATFORM.h), cz(PLATFORM.v)], yaw: W, action: 'pray', seed: 1 },
  // 壇邊的祭司
  { style: S.priest, at: [cx(ALTAR.u) - 1, 0, cz(ALTAR.s) / 2 + 9], yaw: Math.PI, action: 'walk', seed: 2, path: [[cx(ALTAR.u) - 1, cz(ALTAR.s) / 2 + 12], [cx(ALTAR.u) - 1, cz(ALTAR.s) / 2 + 2]] },
  { style: S.priest, at: [cx(ALTAR.u) - cz(10) - 1.6, 0, -2], yaw: Math.PI / 2, action: 'bend', seed: 3 },
  { style: S.priest, at: [cx(ALTAR.u) - cz(10) - 1.6, 0, 3], yaw: Math.PI / 2, action: 'staff', seed: 4 },
  // 銅海邊沐浴的祭司（代下 4:6）與盆座旁洗燔祭牲的祭司
  { style: S.priest, at: [cx(SEA.u) - 3.4, 0, cz(SEA.v) - 1.2], yaw: 1.2, action: 'wash', seed: 5 },
  { style: S.priest, at: [cx(18) + 1.6, 0, cz(30) - 1.9], yaw: Math.PI, action: 'bend', seed: 6 },
  // 前廊的祭司
  { style: S.highPriest, at: [cx(54), TY, -1.8], yaw: Math.PI / 2, action: 'pray', seed: 7 },
  { style: S.priest, at: [cx(54), TY, 1.8], yaw: Math.PI / 2, action: 'idle', seed: 8 },
  // 利未歌唱者的領唱（亞薩、希幔、耶杜頓，代下 5:12）
  { style: S.levite, at: [cx(ALTAR.u + 12.4), 0, -4], yaw: W, action: 'pray', seed: 9 },
  { style: S.levite, at: [cx(ALTAR.u + 12.4), 0, 0], yaw: W, action: 'pray', seed: 10 },
  { style: S.levite, at: [cx(ALTAR.u + 12.4), 0, 4], yaw: W, action: 'pray', seed: 11 },
  // 近處的樂手：吹號的祭司、敲鈸與彈琴的利未人（代下 5:12；獻殿時才演奏）
  { style: S.priest, at: [cx(ALTAR.u + 12.4), 0, -8], yaw: W, action: 'idle', seed: 21, held: 'trumpet' },
  { style: S.priest, at: [cx(ALTAR.u + 12.4), 0, -6.4], yaw: W, action: 'idle', seed: 22, held: 'trumpet' },
  { style: S.priest, at: [cx(ALTAR.u + 12.4), 0, 6.4], yaw: W, action: 'idle', seed: 23, held: 'trumpet' },
  { style: S.priest, at: [cx(ALTAR.u + 12.4), 0, 8], yaw: W, action: 'idle', seed: 24, held: 'trumpet' },
  { style: S.levite, at: [cx(ALTAR.u + 12.4), 0, -2], yaw: W, action: 'idle', seed: 25, held: 'cymbal' },
  { style: S.levite, at: [cx(ALTAR.u + 12.4), 0, 2], yaw: W, action: 'idle', seed: 26, held: 'lyre' },
  // 內院南門的長老
  { style: S.elder, at: [24.5, 0, 32], yaw: 0.4, action: 'talk', seed: 12 },
  { style: S.elder, at: [33, 0, 31.4], yaw: -0.6, action: 'talk', seed: 13 },
  // 王宮南門的守衛
  { style: S.israelite2, at: [23.2, PALACE_Y, 231], yaw: Math.PI, action: 'staff', seed: 14 },
  { style: S.israelite3, at: [32.8, PALACE_Y, 231], yaw: Math.PI, action: 'staff', seed: 15 },
  // 從城裡上來的一家人
  { style: S.israelite1, at: [27, 0, 290], yaw: Math.PI, action: 'walk', seed: 16, path: [[27, 292], [27, 200], [26, 64]] },
  { style: S.woman, at: [28.4, 0, 291], yaw: Math.PI, action: 'walk', seed: 17, path: [[28.6, 293.4], [28.6, 201.4], [27.6, 65.4]] },
  { style: S.child, at: [29.6, 0, 291], yaw: Math.PI, action: 'walk', seed: 18, path: [[29.8, 292.6], [29.8, 200.6], [29, 65]] },
  { style: S.woman2, at: [35.5, 0, 276], yaw: -0.4, action: 'jar', seed: 19 },
]

function Npc({ d }: { d: NpcDef }) {
  const g = useRef<THREE.Group>(null)
  const speed = useRef(0)
  const action = useRef<Action>(d.action === 'walk' ? 'idle' : d.action)
  const st = useRef({ leg: 0, wait: 0, fwd: 1 })
  useEffect(() => {
    const gr = g.current
    if (!gr) return
    const y = d.at[1] === 0 ? surfaceY(d.at[0], d.at[2]) : d.at[1]
    gr.position.set(d.at[0], y, d.at[2])
    gr.rotation.y = d.yaw
  }, [d])
  useFrame((_, rawDt) => {
    const gr = g.current
    if (!gr || !d.path) return
    const dt = Math.min(rawDt, 0.05)
    const s = st.current
    if (s.wait > 0) {
      s.wait -= dt
      speed.current = 0
      action.current = 'idle'
      return
    }
    const [tx, tz] = d.path[s.leg]
    const dx = tx - gr.position.x
    const dz = tz - gr.position.z
    const dist = Math.hypot(dx, dz)
    if (dist < 0.3) {
      // 來回走：到頭就折返
      if (s.leg === d.path.length - 1) s.fwd = -1
      else if (s.leg === 0) s.fwd = 1
      s.leg += s.fwd
      s.wait = 2 + (d.seed % 4)
      return
    }
    const v = 1.1
    gr.position.x += (dx / dist) * v * dt
    gr.position.z += (dz / dist) * v * dt
    gr.position.y = surfaceY(gr.position.x, gr.position.z)
    let da = Math.atan2(dx, dz) - gr.rotation.y
    while (da > Math.PI) da -= Math.PI * 2
    while (da < -Math.PI) da += Math.PI * 2
    gr.rotation.y += da * Math.min(1, dt * 5)
    speed.current = v
    action.current = 'walk'
  })
  const horn = useRef<THREE.Group>(null)
  const cym = useRef<THREE.Group>(null)
  useFrame((state) => {
    if (!d.held) return
    const blowing = dedLive.horn > 0.5
    if (d.held === 'trumpet') {
      action.current = blowing ? 'trumpet' : 'idle'
      if (horn.current) horn.current.visible = blowing
    } else if (d.held === 'cymbal' && cym.current) {
      action.current = dedLive.play > 0.3 ? 'offer' : 'idle'
      const beat = Math.max(0, Math.sin(state.clock.elapsedTime * 6.8))
      const open = dedLive.play > 0.3 ? 0.05 + 0.16 * Math.pow(1 - beat, 2) : 0.12
      cym.current.children[0].position.x = -open
      cym.current.children[1].position.x = open
    }
  })
  const m = dutyMats()
  return (
    <group ref={g}>
      <Person style={d.style} speedRef={speed} actionRef={action as MutableRefObject<Action>} seed={d.seed} />
      {d.held === 'trumpet' && (
        <group ref={horn} position={[0, 1.53, 0.1]} rotation={[0.22, 0, 0]} visible={false}>
          <mesh geometry={silverTrumpet()} material={m.silver} castShadow />
        </group>
      )}
      {d.held === 'cymbal' && (
        <group ref={cym} position={[0, 1.2, 0.36]}>
          <mesh geometry={NEAR.cym} material={NEAR.bronze} />
          <mesh geometry={NEAR.cym} material={NEAR.bronze} rotation={[0, Math.PI, 0]} />
        </group>
      )}
      {d.held === 'lyre' && <mesh geometry={NEAR.lyre} material={NEAR.wood} position={[0.05, 0.95, 0.32]} rotation={[-0.35, 0, 0.2]} castShadow />}
    </group>
  )
}
const NEAR = {
  get cym() {
    return (this._c ??= cymbalGeo().rotateY(Math.PI / 2))
  },
  get lyre() {
    return (this._l ??= lyreGeo())
  },
  bronze: new THREE.MeshStandardMaterial({ color: '#d7a25a', metalness: 1, roughness: 0.3 }),
  wood: new THREE.MeshStandardMaterial({ color: '#7a5634', roughness: 0.7 }),
  _c: null as THREE.BufferGeometry | null,
  _l: null as THREE.BufferGeometry | null,
}

/* ---------------- 祭牲（代下 5:6；7:5：獻牛二萬二千、羊十二萬） ---------------- */
export function Sacrifices() {
  const herds = useMemo(() => {
    let sd = 909
    const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296)
    const OX_T = ['#ffffff', '#d8c8b8', '#b89c80', '#f0e6dc', '#c9b59e', '#e8d8c4']
    const SH_T = ['#ffffff', '#f4eee4', '#fffaf0', '#e8e0d2']
    // 壇北邊的公牛（等著宰殺；牽牛的人另見近處人物）
    const oxen: HerdAnimal[] = Array.from({ length: 16 }, (_, i) => ({ x: 36 + (i % 8) * 2 + r() * 0.6, z: -18.5 + Math.floor(i / 8) * 3.2 + r() * 0.8, yaw: Math.PI / 2 + (r() - 0.5) * 0.8, tint: OX_T[i % OX_T.length] }))
    // 壇南邊的羊群
    const sheep: HerdAnimal[] = Array.from({ length: 60 }, (_, i) => ({ x: 39.5 + r() * 11, z: 12.5 + r() * 6, yaw: r() * 6.28, tint: SH_T[i % SH_T.length] }))
    const goats: HerdAnimal[] = Array.from({ length: 14 }, () => ({ x: 40 + r() * 10, z: 12.8 + r() * 5.5, yaw: r() * 6.28, tint: '#ffffff' }))
    return { oxen, sheep, goats }
  }, [])
  return (
    <>
      <Herd kind="ox" animals={herds.oxen} bounds={[35, -20, 52, -11.5]} activity={0.35} y={surfaceY} />
      <Herd kind="sheep" animals={herds.sheep} bounds={[39, 12, 51.5, 19]} y={surfaceY} />
      <Herd kind="goat" animals={herds.goats} bounds={[39, 12, 51.5, 19]} y={surfaceY} />
    </>
  )
}

export function People() {
  return (
    <>
      {NPCS.map((d, i) => (
        <Npc key={i} d={d} />
      ))}
    </>
  )
}

void C
