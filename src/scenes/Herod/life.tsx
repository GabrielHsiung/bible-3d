/**
 * H-4 近處的人物（people/ 的程序人物）、市集（兌換桌、天平、錢幣、鴿籠、羊圈、牛）、奉獻箱。
 * 遠景人潮在 crowd.tsx；牲畜在 animals/。
 */
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Person, STYLES, type Action, type PersonStyle } from '../../components/Person'
import { woodMaps } from '../../pbr'
import { mat as baseMat } from '../../materials'
import { GB } from '../Jerusalem/builders'
import { AZ, C, PRIEST_LINE, WC, Y1, Y2, Y3, cx, cz } from './data'
import { surfaceY } from './terrain'
import { useStore } from '../../store'
import { HEROD_STYLES } from './crowd'
import { DoveFlight, Herd, type HerdAnimal } from './animals/Herd'

export { surfaceY }

/* ---------------- 近處的人物 ---------------- */

interface NpcDef {
  style: PersonStyle
  at: [number, number, number]
  yaw: number
  action: Action
  seed: number
  /** 走動的路線（來回） */
  path?: [number, number, number][]
  /** 手上的道具 */
  prop?: 'lyre' | 'dove' | 'lamb'
}

const S = STYLES
const H = HEROD_STYLES
const LEVITE: PersonStyle = { kind: 'levite', robe: '#ece6d8', sash: '#5d5248', head: '#f0ebe0', mantle: '#e8e0cd', stripe: '#3d5274', beard: true }

/** 十五級台階上唱上行之詩的利未人（詩 120–134）：兩排半圓，面向婦女院 */
function levites(): NpcDef[] {
  const out: NpcDef[] = []
  const nx = cx(AZ.e)
  const r0 = 4.5
  const tr = 0.62
  const rise = (Y2 - Y1) / 15
  let k = 0
  for (const [step, angs] of [
    [5, [-1.15, -0.8, -0.45, 0.45, 0.8, 1.15]],
    [10, [-1.0, -0.55, 0.55, 1.0]],
  ] as [number, number[]][]) {
    for (const a of angs) {
      const rad = r0 + (14.5 - step) * tr
      out.push({
        style: LEVITE,
        at: [nx + Math.cos(a) * rad, Y1 + (step + 1) * rise, Math.sin(a) * rad],
        yaw: Math.atan2(Math.cos(a), Math.sin(a)),
        action: k % 3 === 1 ? 'receive' : 'pray',
        seed: 400 + k,
        prop: k % 3 === 1 ? 'lyre' : undefined,
      })
      k++
    }
  }
  return out
}

const NPCS: NpcDef[] = [
  // 兌換銀錢的人（坐在矮桌後）與排隊換錢的朝聖者
  { style: S.elder, at: [24, 0, 168.2], yaw: Math.PI, action: 'sit', seed: 1 },
  { style: H[1], at: [32, 0, 168.2], yaw: Math.PI, action: 'sit', seed: 2 },
  { style: H[11], at: [40, 0, 168.2], yaw: Math.PI, action: 'sit', seed: 3 },
  { style: H[0], at: [24.3, 0, 164.8], yaw: 0, action: 'reach', seed: 4 },
  { style: H[3], at: [24.6, 0, 163.6], yaw: 0.1, action: 'idle', seed: 41 },
  { style: H[4], at: [32.5, 0, 164.6], yaw: 0.2, action: 'talk', seed: 5 },
  { style: H[2], at: [40, 0, 164.9], yaw: -0.1, action: 'receive', seed: 6 },
  { style: H[7], at: [40.4, 0, 163.7], yaw: -0.2, action: 'idle', seed: 42 },
  // 賣鴿子的、賣羊的、賣牛的
  { style: H[11], at: [57.5, 0, 163.2], yaw: Math.PI * 0.9, action: 'talk', seed: 7 },
  { style: H[10], at: [60.5, 0, 163.4], yaw: 0.3, action: 'receive', seed: 8, prop: 'dove' },
  { style: H[5], at: [61.4, 0, 163.9], yaw: -0.4, action: 'talk', seed: 43 },
  { style: S.levite, at: [86.6, 0, 152], yaw: 0.4, action: 'staff', seed: 9 },
  { style: H[0], at: [94, 0, 154.8], yaw: -0.6, action: 'receive', seed: 10, prop: 'lamb' },
  { style: H[1], at: [111, 0, 150.6], yaw: Math.PI + 0.2, action: 'staff', seed: 44 },
  // 一家人在羊圈前挑羔羊（逾越節：一家一隻羊羔，出 12:3）
  { style: H[7], at: [80, 0, 151.6], yaw: Math.PI, action: 'talk', seed: 45 },
  { style: H[9], at: [79, 0, 151.1], yaw: Math.PI - 0.4, action: 'idle', seed: 46 },
  { style: H[8], at: [80.9, 0, 152.6], yaw: Math.PI + 0.3, action: 'reach', seed: 47 },
  { style: H[6], at: [78.2, 0, 150.4], yaw: Math.PI - 0.7, action: 'staff', seed: 48 },
  { style: H[10], at: [81.6, 0, 151.0], yaw: Math.PI + 0.6, action: 'idle', seed: 49 },
  // 在所羅門廊：坐在教師中間的孩子（路 2:46）
  { style: S.elder, at: [161.8, 0, 80.5], yaw: 1.0, action: 'sit', seed: 11 },
  { style: S.elder, at: [161.5, 0, 83.8], yaw: 2.2, action: 'sit', seed: 12 },
  { style: S.levite, at: [165.6, 0, 84.6], yaw: -2.6, action: 'sit', seed: 13 },
  { style: H[6], at: [166.2, 0, 80.2], yaw: -0.8, action: 'sit', seed: 14 },
  { style: S.child, at: [163.8, 0, 82.4], yaw: 2.9, action: 'talk', seed: 15 },
  { style: H[3], at: [156.5, 0, 77.5], yaw: 1.0, action: 'talk', seed: 16 },
  { style: H[2], at: [155.6, 0, 78.6], yaw: 1.2, action: 'idle', seed: 17 },
  // 婦女院：奉獻箱旁的寡婦與富人（可 12:41–44）、女先知亞拿（路 2:36–38）、說話的婦女
  { style: { kind: 'woman', robe: '#5d5248', sash: '#3a3028', head: '#3a3028' }, at: [cx(203.4), Y1, cz(-WC.half) + 7.2], yaw: Math.PI, action: 'reach', seed: 18 },
  { style: S.israelite3, at: [cx(211), Y1, cz(-WC.half) + 7.4], yaw: Math.PI, action: 'reach', seed: 19 },
  { style: H[4], at: [cx(196), Y1, cz(-WC.half) + 9], yaw: 2.7, action: 'talk', seed: 20 },
  { style: { kind: 'elder', robe: '#71604c', sash: '#3a3028', head: '#e8e0cd', beard: false }, at: [cx(230), Y1, cz(-30)], yaw: -Math.PI / 2, action: 'pray', seed: 50 },
  { style: H[5], at: [cx(236), Y1, cz(28)], yaw: 0.6, action: 'talk', seed: 51 },
  { style: H[3], at: [cx(238.5), Y1, cz(30.5)], yaw: -2.4, action: 'talk', seed: 52 },
  { style: H[9], at: [cx(235), Y1, cz(31.5)], yaw: 2.6, action: 'idle', seed: 53 },
  // 十五級台階上唱詩的利未人
  ...levites(),
  // 以色列人院：站在欄杆前禱告的人
  ...[-9, -6.5, -3.5, 3.5, 6.5, 9].map(
    (z, i): NpcDef => ({ style: H[[0, 1, 2, 7, 11, 6][i]], at: [cx(PRIEST_LINE) + 1.3 + (i % 2) * 0.6, Y2, z], yaw: -Math.PI / 2 + (i - 2.5) * 0.04, action: 'pray', seed: 60 + i }),
  ),
  // 祭司院的祭司
  { style: S.priest, at: [cx(118), Y3, cz(22)], yaw: Math.PI, action: 'walk', seed: 24, path: [[cx(118), Y3, cz(46)], [cx(111), Y3 + 9 * C * 0.75, cz(22)]] },
  { style: S.priest, at: [cx(105), Y3, cz(-24)], yaw: 0, action: 'bend', seed: 25 },
  { style: S.priest, at: [cx(86), Y3, cz(10)], yaw: 0, action: 'wash', seed: 26 },
  { style: S.priest, at: [cx(124), Y3, cz(-26)], yaw: -1.2, action: 'carry', seed: 27 },
  // 從通道上來的一家人（走動）
  { style: H[0], at: [-22, 0, 150], yaw: 0, action: 'walk', seed: 28, path: [[-22, 0, 152], [60, 0, 60], [128, 0, 4]] },
  { style: H[3], at: [-23, 0, 151], yaw: 0, action: 'walk', seed: 29, path: [[-23.4, 0, 153.5], [58.6, 0, 61.5], [127, 0, 6]] },
  { style: S.child, at: [-21, 0, 151], yaw: 0, action: 'walk', seed: 30, path: [[-20.8, 0, 153], [61.2, 0, 61], [128.2, 0, 6.2]] },
  { style: H[10], at: [-21.6, 0, 153], yaw: 0, action: 'walk', seed: 31, path: [[-21.8, 0, 154.6], [59.8, 0, 62.6], [127.4, 0, 7.6]] },
  // 街上往台階走的人
  { style: H[1], at: [-21, 0, 300], yaw: Math.PI, action: 'walk', seed: 32, path: [[-21, 0, 325], [-21, 0, 266]] },
  { style: H[4], at: [-25, 0, 300], yaw: Math.PI, action: 'jar', seed: 33 },
]

/** 利未人的琴（kinnor）：兩根彎臂、橫木、共鳴箱、弦 */
function lyreGeo() {
  const b = new GB()
  b.box(0, 0, 0, 0.2, 0.12, 0.05, '#7a5636')
  for (const s of [-1, 1]) b.box(s * 0.085, 0.1, 0, 0.03, 0.34, 0.03, '#6a4a2e', s * 0.0)
  b.box(0, 0.42, 0, 0.26, 0.03, 0.035, '#5a3e26')
  for (let i = 0; i < 6; i++) b.box(-0.055 + i * 0.022, 0.1, 0.012, 0.003, 0.32, 0.003, '#e8dcc0')
  return b.geometry()
}

function Npc({ d, lyre, dove, lamb }: { d: NpcDef; lyre: THREE.BufferGeometry; dove: THREE.BufferGeometry; lamb: THREE.BufferGeometry }) {
  const g = useRef<THREE.Group>(null)
  const speed = useRef(0)
  const action = useRef<Action>(d.action === 'walk' ? 'idle' : d.action)
  const st = useRef({ leg: 0, s: 0, wait: 0 })
  const wood = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), [])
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
      {d.prop === 'lyre' && <mesh geometry={lyre} material={wood} position={[0, 0.82, 0.36]} rotation={[-0.35, 0, 0]} castShadow />}
      {d.prop === 'dove' && <mesh geometry={dove} position={[0, 1.0, 0.34]} castShadow material={wood} />}
      {d.prop === 'lamb' && <mesh geometry={lamb} position={[0, 0.98, 0.3]} rotation={[0, Math.PI / 2, 0]} scale={0.55} castShadow material={wood} />}
    </group>
  )
}

export function People({ chapter }: { chapter?: number }) {
  // 進場時決定一次：畫質自動調整時不會讓人突然消失
  const [quality] = useState(() => useStore.getState().quality)
  const list = quality === 'low' ? NPCS.filter((_, i) => i % 2 === 0) : NPCS
  void chapter
  const lyre = useMemo(lyreGeo, [])
  // 手上的鴿子、羔羊：用簡單的頂點色幾何（遠看即可）
  const dove = useMemo(() => {
    const b = new GB()
    b.box(0, 0, 0, 0.1, 0.09, 0.2, '#c9cbd0')
    b.box(0, 0.06, 0.1, 0.06, 0.06, 0.06, '#8a9890')
    return b.geometry()
  }, [])
  const lamb = useMemo(() => {
    const b = new GB()
    b.box(0, 0, 0, 0.32, 0.28, 0.55, '#ece4d2')
    b.box(0, 0.12, 0.3, 0.14, 0.16, 0.18, '#7a5a40')
    return b.geometry()
  }, [])
  return (
    <>
      {list.map((d, i) => (
        <Npc key={i} d={d} lyre={lyre} dove={dove} lamb={lamb} />
      ))}
    </>
  )
}

/* ---------------- 市集：兌換桌、天平、錢幣、鴿籠、羊圈、牛 ---------------- */

const TABLES = [24, 32, 40]
const PENS: [number, number, number, number][] = [
  [74, 154, 12, 8], // 綿羊
  [88, 156, 10, 9], // 山羊與綿羊
  [104, 152, 14, 7], // 牛
]

export function Market() {
  const { geo, bronze, coins, cages, doves } = useMemo(() => {
    const b = new GB()
    const br = new GB()
    const coins: [number, number, number, number][] = [] // x, y, z, 1 = 銀（推羅舍客勒）／0 = 銅
    let sd = 11
    const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296)
    for (const x of TABLES) {
      const z = 166.5
      // 矮桌：桌面＋四條腿＋橫撐
      b.box(x, 0.48, z, 2.4, 0.07, 1.1, '#7a5a3c')
      for (const [ox, oz] of [
        [-1.1, -0.45],
        [1.1, -0.45],
        [-1.1, 0.45],
        [1.1, 0.45],
      ])
        b.box(x + ox, 0, z + oz, 0.08, 0.48, 0.08, '#5e432c')
      b.box(x, 0.12, z, 2.2, 0.05, 0.05, '#5e432c')
      // 天平：立柱、橫樑、兩個秤盤（吊繩）
      const sx = x - 0.75
      br.box(sx, 0.55, z - 0.1, 0.12, 0.02, 0.12, '#9a7a4a')
      br.box(sx, 0.55, z - 0.1, 0.025, 0.46, 0.025, '#8a6a3a')
      br.box(sx, 1.0, z - 0.1, 0.56, 0.02, 0.02, '#a8844a', 0.06)
      for (const s of [-1, 1]) {
        const px = sx + s * 0.27
        const py = 1.0 + s * -0.016
        for (const k of [-1, 1]) b.box(px + k * 0.04, py - 0.25, z - 0.1, 0.004, 0.25, 0.004, '#3a2e22')
        br.cyl(px, py - 0.27, z - 0.1, 0.075, 0.02, '#b48a4e', 10, 0.085)
      }
      // 砝碼（石頭）
      for (let k = 0; k < 4; k++) b.box(sx + 0.15 + k * 0.08, 0.55, z + 0.25, 0.05 + k * 0.01, 0.04 + k * 0.01, 0.05 + k * 0.01, '#5a554e')
      // 一疊疊的錢幣
      for (let st = 0; st < 6; st++) {
        const cx0 = x - 0.25 + (st % 3) * 0.22
        const cz0 = z - 0.2 + Math.floor(st / 3) * 0.24
        const h = 3 + Math.floor(r() * 9)
        for (let k = 0; k < h; k++) coins.push([cx0 + (r() - 0.5) * 0.01, 0.555 + k * 0.012, cz0 + (r() - 0.5) * 0.01, st < 4 ? 1 : 0])
      }
      // 散在桌上的錢
      for (let k = 0; k < 10; k++) coins.push([x + 0.3 + r() * 0.7, 0.553, z - 0.35 + r() * 0.7, r() < 0.6 ? 1 : 0])
      // 錢袋、錢箱
      b.cyl(x + 0.95, 0.55, z + 0.25, 0.13, 0.2, '#6b4d33', 8, 0.06)
      b.box(x + 0.85, 0.55, z - 0.25, 0.35, 0.18, 0.25, '#5a3e28')
      // 坐墊
      b.box(x, 0, z + 1.7, 0.7, 0.18, 0.6, '#8a6a4a')
    }
    // 遮陽布篷的柱子
    for (const x of [...TABLES, 60]) {
      for (const [ox, oz] of [
        [-1.6, -1.2],
        [1.6, -1.2],
        [-1.6, 1.4],
        [1.6, 1.4],
      ])
        b.box(x + ox, 0, (x === 60 ? 161.5 : 166.6) + oz, 0.1, 2.6, 0.1, '#5a4430')
    }
    // 鴿籠：柳條編的籠子（框＋直條，看得見裡面的鴿子），疊兩三層
    const cages: [number, number, number][] = []
    const doves: HerdAnimal[] = []
    for (let i = 0; i < 8; i++) {
      const x = 56 + (i % 4) * 1.5
      const z = 159.4 + Math.floor(i / 4) * 1.3
      const h = 1 + (i % 3 === 0 ? 2 : i % 2)
      for (let k = 0; k < h; k++) {
        const y0 = k * 0.52
        cages.push([x, y0, z])
        const col = k % 2 ? '#b09060' : '#a08050'
        b.box(x, y0, z, 1.2, 0.04, 0.85, col)
        b.box(x, y0 + 0.46, z, 1.2, 0.04, 0.85, col)
        for (let u = -0.58; u <= 0.59; u += 0.116) {
          b.box(x + u, y0, z + 0.41, 0.022, 0.46, 0.022, col)
          b.box(x + u, y0, z - 0.41, 0.022, 0.46, 0.022, col)
        }
        for (let w = -0.41; w <= 0.42; w += 0.137) {
          b.box(x + 0.59, y0, z + w, 0.022, 0.46, 0.022, col)
          b.box(x - 0.59, y0, z + w, 0.022, 0.46, 0.022, col)
        }
        for (let q = 0; q < 2; q++) doves.push({ x: x - 0.25 + q * 0.5, z: z + (q ? 0.1 : -0.1), y: y0 + 0.04, yaw: q * 2.5 + i, tint: r() < 0.3 ? '#c8c0b4' : '#ffffff', scale: 0.85 })
      }
    }
    // 羊圈：柱子與橫木、地上的乾草、水槽
    for (const [x0, z0, w, d] of PENS) {
      for (let x = x0; x <= x0 + w + 0.01; x += w / Math.round(w / 1.6)) for (const z of [z0, z0 + d]) b.box(x, 0, z, 0.12, 1.1, 0.12, '#6a5038')
      for (let z = z0; z <= z0 + d + 0.01; z += d / Math.round(d / 1.6)) for (const x of [x0, x0 + w]) b.box(x, 0, z, 0.12, 1.1, 0.12, '#6a5038')
      for (const y of [0.45, 0.95]) {
        for (const z of [z0, z0 + d]) b.box(x0 + w / 2, y, z, w, 0.07, 0.07, '#7a5a3c')
        for (const x of [x0, x0 + w]) b.box(x, y, z0 + d / 2, 0.07, 0.07, d, '#7a5a3c')
      }
      for (let k = 0; k < 9; k++) b.box(x0 + 1 + r() * (w - 2), 0, z0 + 1 + r() * (d - 2), 1 + r() * 1.5, 0.03, 0.8 + r(), r() < 0.5 ? '#c8ac6a' : '#b89a5a', r() * 3)
      b.box(x0 + w - 1.4, 0, z0 + 0.6, 2, 0.4, 0.5, '#8a7a62')
      b.box(x0 + w - 1.4, 0.36, z0 + 0.6, 1.8, 0.05, 0.36, '#4a5a5a')
    }
    return { geo: b.geometry(), bronze: br.geometry(), coins, cages, doves }
  }, [])
  const wood = useMemo(() => {
    const w = woodMaps([1, 1])
    return new THREE.MeshStandardMaterial({ map: w.map, normalMap: w.normalMap, roughnessMap: w.roughnessMap, vertexColors: true })
  }, [])
  const herds = useMemo(() => {
    let sd = 7
    const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296)
    const inPen = ([x0, z0, w, d]: [number, number, number, number], n: number, tints: string[]) =>
      Array.from({ length: n }, (_, i): HerdAnimal => ({ x: x0 + 0.8 + r() * (w - 1.6), z: z0 + 0.8 + r() * (d - 1.6), yaw: r() * 6.28, tint: tints[i % tints.length], scale: 0.9 + r() * 0.2 }))
    return {
      sheep: inPen(PENS[0], 22, ['#ffffff', '#f4eee4', '#fffaf0', '#e8e0d2']),
      sheep2: inPen([PENS[1][0], PENS[1][1], PENS[1][2] / 2, PENS[1][3]], 6, ['#ffffff', '#efe6d6']),
      goats: inPen([PENS[1][0] + PENS[1][2] / 2, PENS[1][1], PENS[1][2] / 2, PENS[1][3]], 7, ['#ffffff', '#e0d8d0', '#ffffff']),
      oxen: [
        { x: 106.5, z: 155, yaw: 0.3, tint: '#ffffff' },
        { x: 110, z: 156.5, yaw: -0.2, tint: '#d8c8b8' },
        { x: 113.6, z: 154.8, yaw: 0.15, tint: '#b89c80' },
        { x: 116.4, z: 156.6, yaw: 2.8, tint: '#f0e6dc' },
      ] as HerdAnimal[],
      groundDoves: Array.from({ length: 9 }, (_, i): HerdAnimal => ({ x: 55 + r() * 7, z: 157.4 - r() * 1.6, yaw: r() * 6.28, tint: i % 3 ? '#ffffff' : '#bdb6ac' })),
    }
  }, [])
  const coinRef = useRef<THREE.InstancedMesh>(null)
  const coinGeo = useMemo(() => new THREE.CylinderGeometry(0.012, 0.012, 0.01, 10), [])
  useEffect(() => {
    const m = coinRef.current
    if (!m) return
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    coins.forEach(([x, y, z, ag], i) => {
      o.position.set(x, y, z)
      o.rotation.set((i % 5) * 0.02, i, 0)
      o.scale.setScalar(1)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, c.set(ag ? '#e8e8ec' : '#c08050'))
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    m.computeBoundingSphere()
  }, [coins])
  void cages
  const pen = (i: number, inset = 0.35): [number, number, number, number] => [PENS[i][0] + inset, PENS[i][1] + inset, PENS[i][0] + PENS[i][2] - inset, PENS[i][1] + PENS[i][3] - inset]
  return (
    <>
      <mesh geometry={geo} material={wood} castShadow receiveShadow />
      <mesh geometry={bronze} material={baseMat.bronze} castShadow />
      {/* 布篷（未染色、少數染色） */}
      {[...TABLES, 60].map((x) => (
        <mesh key={x} position={[x, 2.62, x === 60 ? 161.6 : 166.7]} rotation={[-Math.PI / 2 + 0.06, 0, 0]} castShadow>
          <planeGeometry args={[3.6, 3]} />
          <meshStandardMaterial color={x === 60 ? '#8a5a3a' : x === 32 ? '#c9b48e' : '#ddd2bb'} roughness={1} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <instancedMesh ref={coinRef} args={[coinGeo, baseMat.silver, coins.length]} />
      <Herd kind="sheep" animals={herds.sheep} bounds={pen(0)} />
      <Herd kind="sheep" animals={herds.sheep2} bounds={[PENS[1][0] + 0.35, PENS[1][1] + 0.35, PENS[1][0] + PENS[1][2] / 2 - 0.2, PENS[1][1] + PENS[1][3] - 0.35]} />
      <Herd kind="goat" animals={herds.goats} bounds={[PENS[1][0] + PENS[1][2] / 2 + 0.2, PENS[1][1] + 0.35, PENS[1][0] + PENS[1][2] - 0.35, PENS[1][1] + PENS[1][3] - 0.35]} />
      <Herd kind="ox" animals={herds.oxen} bounds={pen(2, 0.9)} activity={0.25} />
      <Herd kind="dove" animals={doves} radius={0.12} activity={0.3} castShadow={false} speed={0.12} />
      <Herd kind="dove" animals={herds.groundDoves} radius={1.6} speed={0.35} />
      <DoveFlight centers={[[40, 20, 150], [cx(220), 26, 0], [90, 22, -120], [-20, 20, 40]]} count={44} />
    </>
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
    ref.current!.computeBoundingSphere()
  }, [])
  return <instancedMesh ref={ref} args={[geo, baseMat.bronze, 13]} castShadow receiveShadow />
}
