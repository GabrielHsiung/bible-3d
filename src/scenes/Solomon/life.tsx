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
    for (let row = 0; row < 7; row++)
      for (let k = 0; k < 22; k++) {
        const x = cx(ALTAR.u + 14) + row * 0.95
        const z = -11 + k * 1.05 + (row % 2) * 0.5
        add({ x, z, yaw: -Math.PI / 2, white: true })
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
  })
  return (
    <>
      <instancedMesh ref={bRef} args={[body, bodyMat, agents.length]} castShadow={quality !== 'low'} receiveShadow frustumCulled={false} />
      <instancedMesh ref={hRef} args={[head, headMat, agents.length]} frustumCulled={false} />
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
  return (
    <group ref={g}>
      <Person style={d.style} speedRef={speed} actionRef={action as MutableRefObject<Action>} seed={d.seed} />
    </group>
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
