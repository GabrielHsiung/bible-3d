/**
 * H-4 逾越節的人潮：遠景人群（InstancedMesh，會走動）、近處的程序人物（people/）、
 * 兌換銀錢的桌子、鴿籠、羊圈與牛、飛過院子的鴿子。
 */
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Person, STYLES, type Action, type PersonStyle } from '../../components/Person'
import { peopleMaterials } from '../../components/people/materials'
import { sheepGeometry } from '../../components/people/sheep'
import { woodMaps } from '../../pbr'
import { mat as baseMat } from '../../materials'
import { GB } from '../Jerusalem/builders'
import { AZ, C, DG, MOUNT, PLAZA_Y, PRIEST_LINE, SOREG, STAIR_TOP_Z, TUNNEL_N, WC, Y1, Y2, Y3, cx, cz, eastX, southZ, tunnelY } from './data'
import { groundH } from './terrain'
import { useStore } from '../../store'

/* ---------------- 遠景人群 ---------------- */

function figureGeo() {
  // 長袍（車旋）＋頭巾；身體與頭分兩個網格（頭用膚色）
  const prof: [number, number][] = [
    [0, 0],
    [0.27, 0.02],
    [0.25, 0.5],
    [0.2, 1.0],
    [0.22, 1.28],
    [0.14, 1.42],
    [0.0, 1.46],
  ]
  const body = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 6)
  body.scale(1, 1, 0.75)
  const hood = new THREE.SphereGeometry(0.125, 6, 3, 0, Math.PI * 2, 0, Math.PI * 0.62).translate(0, 1.57, -0.012)
  const head = new THREE.SphereGeometry(0.105, 5, 4).scale(0.95, 1.1, 1).translate(0, 1.56, 0.01)
  return { body: mergeTwo(body, hood), head }
}
function mergeTwo(a: THREE.BufferGeometry, b: THREE.BufferGeometry) {
  const A = a.toNonIndexed()
  const B = b.toNonIndexed()
  const n = A.attributes.position.count + B.attributes.position.count
  const pos = new Float32Array(n * 3)
  const nor = new Float32Array(n * 3)
  pos.set(A.attributes.position.array as Float32Array)
  pos.set(B.attributes.position.array as Float32Array, A.attributes.position.count * 3)
  nor.set(A.attributes.normal.array as Float32Array)
  nor.set(B.attributes.normal.array as Float32Array, A.attributes.position.count * 3)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  return g
}

const ROBES = ['#e6dcc6', '#d8ccb0', '#cdbb98', '#b9a27c', '#8a6c4e', '#6e4a36', '#7d3a34', '#3a4f72', '#c9b48e', '#efe8d8', '#a8957a', '#5b4a3c', '#e2d4b2']
const SKIN = ['#b07a52', '#a06c48', '#c08a62', '#8e5e3e', '#b98660']

const inMount = (x: number, z: number, m = 4) => {
  const [nw, ne, , sw] = MOUNT
  return z > Math.max(nw[1], ne[1]) + m && z < southZ(x) - m && x > nw[0] + ((sw[0] - nw[0]) * (z - nw[1])) / (sw[1] - nw[1]) + m && x < eastX(z) - m
}
// 內院（矮欄以內）與通道露天段不能走
const blocked = (x: number, z: number) =>
  (x > cx(SOREG.w) - 2 && x < cx(SOREG.e) + 2 && Math.abs(z) < cz(SOREG.half) + 2) || (Math.abs(x - DG.x) < DG.half + 1.5 && z > TUNNEL_N - 1)
const segBlocked = (ax: number, az: number, bx: number, bz: number) => {
  for (let t = 0.05; t < 1; t += 0.05) if (blocked(ax + (bx - ax) * t, az + (bz - az) * t)) return true
  return false
}

interface Agent {
  x: number
  y: number
  z: number
  tx: number
  tz: number
  sp: number
  ph: number
  yaw: number
  /** 0 外院走動 1 站著 2 沿路線（台階、通道） */
  kind: 0 | 1 | 2
  /** 路線參數 */
  s: number
  lane: number
  dir: 1 | -1
}

/** 朝聖的路線：下城街道 → 南側台階 → 雙門 → 通道 → 外院 */
const ROUTE: [number, number][] = [
  [DG.x + 2, 440],
  [DG.x + 2, 300],
  [DG.x, 262],
  [DG.x, STAIR_TOP_Z],
  [DG.x, southZ(DG.x) + 1],
  [DG.x, TUNNEL_N],
  [DG.x, 140],
]
const routeLen = (() => {
  let L = 0
  for (let i = 1; i < ROUTE.length; i++) L += Math.hypot(ROUTE[i][0] - ROUTE[i - 1][0], ROUTE[i][1] - ROUTE[i - 1][1])
  return L
})()
function routeAt(s: number): [number, number] {
  let d = s
  for (let i = 1; i < ROUTE.length; i++) {
    const L = Math.hypot(ROUTE[i][0] - ROUTE[i - 1][0], ROUTE[i][1] - ROUTE[i - 1][1])
    if (d <= L) {
      const t = d / L
      return [ROUTE[i - 1][0] + (ROUTE[i][0] - ROUTE[i - 1][0]) * t, ROUTE[i - 1][1] + (ROUTE[i][1] - ROUTE[i - 1][1]) * t]
    }
    d -= L
  }
  return ROUTE[ROUTE.length - 1]
}
export function surfaceY(x: number, z: number) {
  const zs = southZ(x)
  if (Math.abs(x - DG.x) < DG.half && z > TUNNEL_N && z < zs + 0.5) return tunnelY(z)
  if (z < zs) return 0
  if (z < STAIR_TOP_Z && x > -70 && x < 90) return PLAZA_Y
  return groundH(x, z)
}

export function Crowd() {
  const quality = useStore((s) => s.quality)
  const n = quality === 'high' ? 1.0 : quality === 'medium' ? 0.65 : 0.35
  const { agents, body, head } = useMemo(() => {
    let sd = 4242
    const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296)
    const agents: Agent[] = []
    const pick = (): [number, number] => {
      for (let k = 0; k < 60; k++) {
        // 偏向南邊與皇家柱廊（逾越節市集一帶）
        const x = -140 + r() * 310
        const z = r() < 0.55 ? 60 + r() * 150 : -250 + r() * 460
        if (inMount(x, z) && !blocked(x, z)) return [x, z]
      }
      return [0, 150]
    }
    const add = (a: Partial<Agent> & { x: number; z: number; y: number; kind: 0 | 1 | 2 }) =>
      agents.push({ tx: a.x, tz: a.z, sp: 1 + r() * 0.5, ph: r() * 10, yaw: r() * 6.28, s: 0, lane: 0, dir: 1, ...a })
    const nWalk = Math.round(800 * n)
    for (let i = 0; i < nWalk; i++) {
      const [x, z] = pick()
      add({ x, z, y: 0, kind: 0 })
    }
    // 站著的人：成群（家族、聽講的人、排隊換錢的人）
    const nGroups = Math.round(70 * n)
    for (let gI = 0; gI < nGroups; gI++) {
      const [x, z] = pick()
      const k = 3 + Math.floor(r() * 7)
      for (let j = 0; j < k; j++) {
        const a = (j / k) * Math.PI * 2
        const rr = 1.0 + r() * 0.8
        const px = x + Math.cos(a) * rr
        const pz = z + Math.sin(a) * rr
        if (!inMount(px, pz) || blocked(px, pz)) continue
        add({ x: px, z: pz, y: 0, kind: 1, yaw: Math.atan2(x - px, z - pz) })
      }
    }
    // 婦女院、以色列人院
    const wx0 = cx(WC.w) + 8
    const wx1 = cx(WC.e) - 9
    const wz = cz(WC.half) - 9
    for (let i = 0; i < Math.round(240 * n); i++) {
      const x = wx0 + r() * (wx1 - wx0)
      const z = -wz + r() * wz * 2
      if (x < cx(WC.w) + 16 && Math.abs(z) < 15) continue
      if ((x < wx0 + 13 || x > wx1 - 13) && Math.abs(z) > wz - 13) continue
      add({ x, z, y: Y1, kind: 1, yaw: Math.PI / 2 + (r() - 0.5) * 1.5 })
    }
    for (let i = 0; i < Math.round(70 * n); i++) {
      const x = cx(PRIEST_LINE) + 1.4 + r() * (cx(AZ.e) - cx(PRIEST_LINE) - 3.5)
      const z = -cz(AZ.half) + 4 + r() * (cz(AZ.half) * 2 - 8)
      if (Math.abs(z) < 4) continue
      add({ x, z, y: Y2, kind: 1, yaw: Math.PI / 2 + (r() - 0.5) * 0.4 })
    }
    // 台階與通道上的人流（上行在右、下行在左；米示拿：從右邊進、左邊出）
    for (let i = 0; i < Math.round(220 * n); i++) {
      const dir = (r() < 0.62 ? 1 : -1) as 1 | -1
      add({ x: 0, z: 0, y: 0, kind: 2, s: r() * routeLen, lane: dir * (1 + r() * 4.5), dir, sp: 0.9 + r() * 0.4 })
    }
    const fg = figureGeo()
    return { agents, body: fg.body, head: fg.head }
  }, [n])
  const bRef = useRef<THREE.InstancedMesh>(null)
  const hRef = useRef<THREE.InstancedMesh>(null)
  const bodyMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.95 }), [])
  const headMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.7 }), [])
  useEffect(() => {
    const c = new THREE.Color()
    agents.forEach((_, i) => {
      bRef.current!.setColorAt(i, c.set(ROBES[(i * 7 + (i >> 3)) % ROBES.length]))
      hRef.current!.setColorAt(i, c.set(SKIN[i % SKIN.length]))
    })
    bRef.current!.instanceColor!.needsUpdate = true
    hRef.current!.instanceColor!.needsUpdate = true
  }, [agents])
  const rnd = useRef(99)
  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = state.clock.elapsedTime
    const B = bRef.current
    const H = hRef.current
    if (!B || !H) return
    const ba = B.instanceMatrix.array as Float32Array
    const ha = H.instanceMatrix.array as Float32Array
    const r = () => ((rnd.current = (rnd.current * 1664525 + 1013904223) >>> 0) / 4294967296)
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i]
      let moving = false
      if (a.kind === 0) {
        const dx = a.tx - a.x
        const dz = a.tz - a.z
        const d = Math.hypot(dx, dz)
        if (d < 0.6) {
          // 換一個目標（有時停下來一會兒）
          for (let k = 0; k < 6; k++) {
            const nx = a.x + (r() - 0.5) * 90
            const nz = a.z + (r() - 0.5) * 90
            if (inMount(nx, nz) && !blocked(nx, nz) && !segBlocked(a.x, a.z, nx, nz)) {
              a.tx = nx
              a.tz = nz
              break
            }
          }
          a.ph = t + r() * 4
        } else if (t > a.ph) {
          const step = Math.min(d, a.sp * dt)
          a.x += (dx / d) * step
          a.z += (dz / d) * step
          a.yaw = Math.atan2(dx, dz)
          moving = true
        }
      } else if (a.kind === 2) {
        a.s += a.sp * dt * a.dir
        if (a.s > routeLen) a.s -= routeLen
        if (a.s < 0) a.s += routeLen
        const [px, pz] = routeAt(a.s)
        const [qx, qz] = routeAt(Math.min(routeLen, a.s + 1))
        const fx = qx - px
        const fz = qz - pz
        const fl = Math.hypot(fx, fz) || 1
        // 通道裡兩條走道（中間有柱子）
        const inT = pz < southZ(px) + 1 && pz > TUNNEL_N
        const lane = inT ? Math.sign(a.lane) * (1.5 + (Math.abs(a.lane) % 3.5)) : a.lane
        a.x = px + (fz / fl) * lane
        a.z = pz - (fx / fl) * lane
        a.y = surfaceY(a.x, a.z)
        a.yaw = Math.atan2(fx * a.dir, fz * a.dir)
        moving = true
      }
      const bob = moving ? Math.abs(Math.sin(t * 6 * a.sp + i)) * 0.035 : 0
      const sway = moving ? Math.sin(t * 3 * a.sp + i) * 0.03 : Math.sin(t * 0.6 + i) * 0.02
      const cs = Math.cos(a.yaw)
      const sn = Math.sin(a.yaw)
      const s = 0.92 + ((i * 37) % 17) / 100
      const o = i * 16
      // 旋轉 y（加一點左右擺）＋縮放
      const k = s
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
      <instancedMesh ref={bRef} args={[body, bodyMat, agents.length]} castShadow receiveShadow frustumCulled={false} />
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
  /** 走動的路線（來回） */
  path?: [number, number, number][]
}

const S = STYLES
const NPCS: NpcDef[] = [
  // 兌換銀錢的人（坐在矮桌後）與排隊的人
  { style: S.elder, at: [24, 0, 168.2], yaw: Math.PI, action: 'sit', seed: 1 },
  { style: S.israelite2, at: [32, 0, 168.2], yaw: Math.PI, action: 'sit', seed: 2 },
  { style: S.israelite3, at: [40, 0, 168.2], yaw: Math.PI, action: 'sit', seed: 3 },
  { style: S.israelite1, at: [24.3, 0, 164.8], yaw: 0, action: 'reach', seed: 4 },
  { style: S.woman2, at: [32.5, 0, 164.6], yaw: 0.2, action: 'talk', seed: 5 },
  { style: S.israelite1, at: [40, 0, 164.9], yaw: -0.1, action: 'receive', seed: 6 },
  // 賣鴿子的、賣羊的
  { style: S.israelite2, at: [58, 0, 163.5], yaw: Math.PI * 0.9, action: 'talk', seed: 7 },
  { style: S.girl, at: [60.5, 0, 160.2], yaw: 0.3, action: 'idle', seed: 8 },
  { style: S.levite, at: [86, 0, 152], yaw: 0.4, action: 'staff', seed: 9 },
  { style: S.israelite1, at: [94, 0, 151.5], yaw: -0.6, action: 'lead', seed: 10 },
  // 在所羅門廊：坐在教師中間的孩子（路 2:46）
  { style: S.elder, at: [161.8, 0, 80.5], yaw: 1.0, action: 'sit', seed: 11 },
  { style: S.elder, at: [161.5, 0, 83.8], yaw: 2.2, action: 'sit', seed: 12 },
  { style: S.levite, at: [165.6, 0, 84.6], yaw: -2.6, action: 'sit', seed: 13 },
  { style: S.elder, at: [166.2, 0, 80.2], yaw: -0.8, action: 'sit', seed: 14 },
  { style: S.child, at: [163.8, 0, 82.4], yaw: 2.9, action: 'talk', seed: 15 },
  { style: S.woman, at: [156.5, 0, 77.5], yaw: 1.0, action: 'talk', seed: 16 },
  { style: S.israelite3, at: [155.6, 0, 78.6], yaw: 1.2, action: 'idle', seed: 17 },
  // 婦女院：奉獻箱旁的寡婦與富人（可 12:41–44）
  { style: S.woman, at: [cx(203.4), Y1, cz(-WC.half) + 7.2], yaw: Math.PI, action: 'reach', seed: 18 },
  { style: S.israelite3, at: [cx(211), Y1, cz(-WC.half) + 7.4], yaw: Math.PI, action: 'reach', seed: 19 },
  { style: S.woman2, at: [cx(196), Y1, cz(-WC.half) + 9], yaw: 2.7, action: 'talk', seed: 20 },
  // 十五級台階上唱詩的利未人
  { style: S.levite, at: [cx(AZ.e) + 7.5, Y1 + 1.6, -3], yaw: -Math.PI / 2, action: 'pray', seed: 21 },
  { style: S.levite, at: [cx(AZ.e) + 7.8, Y1 + 1.5, 1], yaw: -Math.PI / 2, action: 'pray', seed: 22 },
  { style: S.levite, at: [cx(AZ.e) + 7.2, Y1 + 1.7, 4.5], yaw: -Math.PI / 2, action: 'pray', seed: 23 },
  // 祭司院的祭司
  { style: S.priest, at: [cx(118), Y3, cz(22)], yaw: Math.PI, action: 'walk', seed: 24, path: [[cx(118), Y3, cz(46)], [cx(111), Y3 + 9 * C * 0.75, cz(22)]] },
  { style: S.priest, at: [cx(105), Y3, cz(-24)], yaw: 0, action: 'bend', seed: 25 },
  { style: S.priest, at: [cx(86), Y3, cz(10)], yaw: 0, action: 'wash', seed: 26 },
  // 從通道上來的一家人（走動）
  { style: S.israelite1, at: [-22, 0, 150], yaw: 0, action: 'walk', seed: 27, path: [[-22, 0, 152], [60, 0, 60], [128, 0, 4]] },
  { style: S.woman, at: [-23, 0, 151], yaw: 0, action: 'walk', seed: 28, path: [[-23.4, 0, 153.5], [58.6, 0, 61.5], [127, 0, 6]] },
  { style: S.child, at: [-21, 0, 151], yaw: 0, action: 'walk', seed: 29, path: [[-20.8, 0, 153], [61.2, 0, 61], [128.2, 0, 6.2]] },
  // 街上往台階走的人
  { style: S.israelite2, at: [-21, 0, 300], yaw: Math.PI, action: 'walk', seed: 30, path: [[-21, 0, 325], [-21, 0, 266]] },
  { style: S.woman2, at: [-25, 0, 300], yaw: Math.PI, action: 'jar', seed: 31 },
]

function Npc({ d }: { d: NpcDef }) {
  const g = useRef<THREE.Group>(null)
  const speed = useRef(0)
  const action = useRef<Action>(d.action === 'walk' ? 'idle' : d.action)
  const st = useRef({ leg: 0, s: 0, wait: 0 })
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
      return
    }
    const tgt = d.path[s.leg]
    const dx = tgt[0] - gr.position.x
    const dz = tgt[2] - gr.position.z
    const dist = Math.hypot(dx, dz)
    if (dist < 0.3) {
      s.leg = (s.leg + 1) % d.path.length
      s.wait = 2 + (d.seed % 4)
      return
    }
    const v = 1.05
    gr.position.x += (dx / dist) * v * dt
    gr.position.z += (dz / dist) * v * dt
    const fy = tgt[1] === 0 ? surfaceY(gr.position.x, gr.position.z) : gr.position.y + (tgt[1] - gr.position.y) * Math.min(1, dt / Math.max(0.3, dist / v))
    gr.position.y = fy
    const want = Math.atan2(dx, dz)
    let da = want - gr.rotation.y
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

export function People({ chapter }: { chapter?: number }) {
  const quality = useStore((s) => s.quality)
  const list = quality === 'low' ? NPCS.filter((_, i) => i % 2 === 0 || (i >= 10 && i <= 18)) : NPCS
  void chapter
  return (
    <>
      {list.map((d, i) => (
        <Npc key={i} d={d} />
      ))}
    </>
  )
}

/* ---------------- 市集：桌子、錢幣、鴿籠、羊圈、牛 ---------------- */

export function Market() {
  const { geo, coins, sheep, oxen, doveCages } = useMemo(() => {
    const b = new GB()
    // 兌換銀錢的矮桌（每張桌子上有天平和一疊疊錢幣）
    const coins: [number, number, number][] = []
    for (const x of [24, 32, 40]) {
      b.box(x, 0, 166.5, 2.4, 0.55, 1.1, '#7a5a3c')
      b.box(x - 0.9, 0.55, 166.3, 0.04, 0.5, 0.04, '#4a3a2a')
      b.box(x - 0.9, 1.0, 166.3, 0.6, 0.03, 0.03, '#8a6a3a')
      for (let k = 0; k < 14; k++) coins.push([x - 0.6 + (k % 7) * 0.18, 0.56 + Math.floor(k / 7) * 0.02, 166.4 + (k % 3) * 0.15])
      // 錢袋
      b.box(x + 0.85, 0.55, 166.7, 0.3, 0.25, 0.3, '#6b4d33')
    }
    // 遮陽的布篷
    for (const x of [24, 32, 40, 62]) {
      for (const [ox, oz] of [
        [-1.6, -1.2],
        [1.6, -1.2],
        [-1.6, 1.4],
        [1.6, 1.4],
      ])
        b.box(x + ox, 0, (x === 62 ? 161.5 : 166.6) + oz, 0.1, 2.6, 0.1, '#5a4430')
    }
    // 鴿籠：一疊疊的編籃
    const doveCages: [number, number, number][] = []
    for (let i = 0; i < 9; i++) {
      const x = 56 + (i % 5) * 1.6
      const z = 159.6 + Math.floor(i / 5) * 1.5
      const h = 1 + (i % 3)
      for (let k = 0; k < h; k++) {
        b.box(x, k * 0.56, z, 1.2, 0.5, 0.9, k % 2 ? '#a88a5a' : '#9a7c4c')
        doveCages.push([x, k * 0.56 + 0.12, z + 0.47])
      }
    }
    // 羊圈：柱子與橫木
    const pen = (x0: number, z0: number, w: number, d: number) => {
      for (let x = x0; x <= x0 + w; x += 1.6) for (const z of [z0, z0 + d]) b.box(x, 0, z, 0.12, 1.1, 0.12, '#6a5038')
      for (let z = z0; z <= z0 + d; z += 1.6) for (const x of [x0, x0 + w]) b.box(x, 0, z, 0.12, 1.1, 0.12, '#6a5038')
      for (const y of [0.45, 0.95]) {
        for (const z of [z0, z0 + d]) b.box(x0 + w / 2, y, z, w, 0.08, 0.08, '#7a5a3c')
        for (const x of [x0, x0 + w]) b.box(x, y, z0 + d / 2, 0.08, 0.08, d, '#7a5a3c')
      }
    }
    pen(74, 154, 12, 8)
    pen(88, 156, 10, 9)
    // 牛：在柱廊前拴著（約 2:14「賣牛羊」）
    pen(104, 152, 14, 7)
    const geo = b.geometry()
    let sd = 7
    const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296)
    const sheep: [number, number, number, number][] = []
    for (let i = 0; i < 26; i++) sheep.push([75 + r() * 10.5, 0, 155 + r() * 6.5, r() * 6.28])
    for (let i = 0; i < 18; i++) sheep.push([89 + r() * 8.5, 0, 157 + r() * 7.5, r() * 6.28])
    const oxen: [number, number, number, number][] = [
      [107, 0, 155.5, 0.3],
      [111.5, 0, 154.5, -0.2],
      [115, 0, 156.5, 0.1],
    ]
    return { geo, coins, sheep, oxen, doveCages }
  }, [])
  const wood = useMemo(() => {
    const w = woodMaps([1, 1])
    return new THREE.MeshStandardMaterial({ map: w.map, normalMap: w.normalMap, roughnessMap: w.roughnessMap, vertexColors: true })
  }, [])
  const wool = useMemo(() => peopleMaterials().wool, [])
  const sheepGeo = useMemo(() => sheepGeometry('awassi'), [])
  const oxGeo = useMemo(() => {
    const body = new THREE.SphereGeometry(1, 10, 8).scale(0.62, 0.62, 1.25).translate(0, 1.15, 0)
    const head = new THREE.SphereGeometry(1, 8, 6).scale(0.26, 0.3, 0.38).translate(0, 1.25, 1.35)
    const legs = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => new THREE.CylinderGeometry(0.09, 0.08, 0.85, 5).translate(sx * 0.35, 0.42, sz * 0.75)))
    const horns = [-1, 1].map((sx) => new THREE.ConeGeometry(0.05, 0.35, 4).rotateZ(-sx * 1.1).translate(sx * 0.3, 1.5, 1.25))
    const parts = [body, head, ...legs, ...horns].map((g) => g.toNonIndexed())
    let n = 0
    for (const g of parts) n += g.attributes.position.count
    const pos = new Float32Array(n * 3)
    const nor = new Float32Array(n * 3)
    let o = 0
    for (const g of parts) {
      pos.set(g.attributes.position.array as Float32Array, o * 3)
      nor.set(g.attributes.normal.array as Float32Array, o * 3)
      o += g.attributes.position.count
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    return g
  }, [])
  const coinRef = useRef<THREE.InstancedMesh>(null)
  const sheepRef = useRef<THREE.InstancedMesh>(null)
  const oxRef = useRef<THREE.InstancedMesh>(null)
  const doveRef = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const o = new THREE.Object3D()
    coins.forEach(([x, y, z], i) => {
      o.position.set(x, y, z)
      o.rotation.set(0, 0, 0)
      o.scale.setScalar(1)
      o.updateMatrix()
      coinRef.current!.setMatrixAt(i, o.matrix)
    })
    sheep.forEach(([x, y, z, a], i) => {
      o.position.set(x, y, z)
      o.rotation.set(0, a, 0)
      o.updateMatrix()
      sheepRef.current!.setMatrixAt(i, o.matrix)
    })
    oxen.forEach(([x, y, z, a], i) => {
      o.position.set(x, y, z)
      o.rotation.set(0, a + Math.PI / 2, 0)
      o.updateMatrix()
      oxRef.current!.setMatrixAt(i, o.matrix)
    })
    doveCages.forEach(([x, y, z], i) => {
      o.position.set(x + ((i * 0.37) % 0.6) - 0.3, y, z - 0.25)
      o.rotation.set(0, i, 0)
      o.updateMatrix()
      doveRef.current!.setMatrixAt(i, o.matrix)
    })
    for (const m of [coinRef, sheepRef, oxRef, doveRef]) m.current!.instanceMatrix.needsUpdate = true
  }, [coins, sheep, oxen, doveCages])
  return (
    <>
      <mesh geometry={geo} material={wood} castShadow receiveShadow />
      {/* 布篷 */}
      {[24, 32, 40, 62].map((x) => (
        <mesh key={x} position={[x, 2.62, x === 62 ? 161.6 : 166.7]} rotation={[-Math.PI / 2 + 0.06, 0, 0]} castShadow>
          <planeGeometry args={[3.6, 3]} />
          <meshStandardMaterial color={x === 62 ? '#8a3a2a' : x === 32 ? '#3a4f72' : '#c9b48e'} roughness={1} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <instancedMesh ref={coinRef} args={[undefined, baseMat.silver, coins.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.045, 0.045, 0.02, 8]} />
      </instancedMesh>
      <instancedMesh ref={sheepRef} args={[sheepGeo, wool, sheep.length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={oxRef} args={[oxGeo, undefined, oxen.length]} castShadow receiveShadow frustumCulled={false}>
        <meshStandardMaterial color="#6b4a32" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={doveRef} args={[undefined, undefined, doveCages.length]} frustumCulled={false}>
        <sphereGeometry args={[0.12, 6, 4]} />
        <meshStandardMaterial color="#d8d4cc" roughness={0.8} />
      </instancedMesh>
      <Doves />
    </>
  )
}

/** 在院子上空盤旋的鴿子 */
function Doves() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const N = 60
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    // 身體＋兩片翅膀（三角形）
    const v = [0, 0, 0.18, -0.05, 0, -0.12, 0.05, 0, -0.12, 0, 0, 0.05, -0.32, 0.02, -0.02, 0, 0, -0.08, 0, 0, 0.05, 0.32, 0.02, -0.02, 0, 0, -0.08]
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
    g.computeVertexNormals()
    return g
  }, [])
  const birds = useMemo(
    () =>
      Array.from({ length: N }, (_, i) => ({
        cx: [40, cx(220), 90, -20][i % 4],
        cz: [150, 0, -120, 40][i % 4],
        r: 14 + (i % 7) * 4,
        h: 18 + (i % 5) * 5,
        w: 0.25 + (i % 3) * 0.06,
        ph: i * 1.7,
      })),
    [],
  )
  useFrame((state) => {
    const t = state.clock.elapsedTime
    const m = ref.current
    if (!m) return
    const o = new THREE.Object3D()
    birds.forEach((b, i) => {
      const a = t * b.w + b.ph
      o.position.set(b.cx + Math.cos(a) * b.r, b.h + Math.sin(a * 2.3) * 1.5, b.cz + Math.sin(a) * b.r)
      o.rotation.set(0, -a, Math.sin(t * 9 + i) * 0.5)
      o.scale.set(1, 1 + Math.sin(t * 12 + i) * 0.6, 1)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[geo, undefined, N]} frustumCulled={false}>
      <meshStandardMaterial color="#e8e4dc" side={THREE.DoubleSide} roughness={0.8} />
    </instancedMesh>
  )
}

/** 十三個號筒形的奉獻箱（米示拿〈舍客勒〉6:5；形狀推測） */
export function Treasury() {
  const geo = useMemo(() => {
    const prof: [number, number][] = [
      [0, 0],
      [0.42, 0],
      [0.44, 0.7],
      [0.3, 0.85],
      [0.13, 1.05],
      [0.08, 1.35],
      [0.17, 1.55],
      [0.14, 1.58],
      [0.06, 1.42],
      [0, 1.42],
    ]
    return new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 14)
  }, [])
  const ref = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const o = new THREE.Object3D()
    for (let i = 0; i < 13; i++) {
      o.position.set(cx(205) + (i - 6) * 3.0, Y1, cz(-WC.half) + 5.6)
      o.updateMatrix()
      ref.current!.setMatrixAt(i, o.matrix)
    }
    ref.current!.instanceMatrix.needsUpdate = true
  }, [])
  return <instancedMesh ref={ref} args={[geo, baseMat.bronze, 13]} castShadow receiveShadow frustumCulled={false} />
}

