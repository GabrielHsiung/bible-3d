/**
 * 加利利的生活：漁夫（撒網、補網、賣魚）、婦女（磨麵、打水、烤餅）、小孩、會堂裡的拉比與聽眾、
 * 彼得家：屋頂上拆了房頂縋下癱子的四個人（可 2:1–4）、屋裡聽道的人；稅關上的利未（可 2:14）；
 * 拿撒勒：木匠、泉邊打水的婦女、會堂、修葡萄樹的人；羊群、山羊、驢子（磨坊、路上）；
 * 湖上的漁船（照加利利海之船的形制）張帆、划槳，岸邊與船上的人撒網。
 *
 * 人物（people/ 的程序人物）數量在進場時決定一次，不會因畫質自動調整而突然消失。
 */
import { useMemo, useRef, useState, type MutableRefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Person, type Action, type Carry, type PersonStyle } from '../../components/Person'
import { scroll } from '../../components/people/duties'
import { peopleMaterials } from '../../components/people/materials'
import { Herd, DoveFlight, type HerdAnimal } from '../Herod/animals/Herd'
import { useStore } from '../../store'
import { BEACHED, MILL, NSYN, NZ, PETER_ROOM, ROOF_HOLE, ROOF_Y, SYN, TAX, TERR, VY, shoreZ } from './data'
import { Mesher, THWART_Y, boatGeometry, castNetGeometry, oarGeometry } from './boats'
import { boatPlace, type Built } from './build'
import { groundH, surfaceY, terraceTop } from './terrain'
import { netTex } from './tex'
import { useMaterials } from './World'

/* ---------------- 衣著：大多是未染色的羊毛與亞麻 ---------------- */
export const GAL_STYLES: PersonStyle[] = [
  { kind: 'man', robe: '#d8cdb5', sash: '#6a5040', head: '#e4dccb', beard: true }, // 0 漁夫（只穿內袍）
  { kind: 'man', robe: '#bcaa88', sash: '#3a2e24', head: '#a38f72', beard: true }, // 1 漁夫
  { kind: 'man', robe: '#cabd9f', sash: '#7a3b33', head: '#ddd3bc', mantle: '#71604c', stripe: '#3a2e24', beard: true }, // 2
  { kind: 'woman', robe: '#8d7a60', sash: '#d2c5a8', head: '#d8cdb5' }, // 3
  { kind: 'woman', robe: '#3d5274', sash: '#c7b896', head: '#e4dccb' }, // 4
  { kind: 'woman', robe: '#c7b896', sash: '#8a6a3a', head: '#e8e0cd' }, // 5
  { kind: 'elder', robe: '#ece6d8', sash: '#5d5248', head: '#f0ebe0', mantle: '#ece6d8', stripe: '#3d5274', beard: true }, // 6 拉比（白外袍、藍條紋）
  { kind: 'child', robe: '#d8cdb5', sash: '#7a3b33', head: '#000000' }, // 7
  { kind: 'girl', robe: '#d2c5a8', sash: '#3d5274', head: '#c7b896' }, // 8
  { kind: 'man', robe: '#e8e0cd', sash: '#8a6a3a', head: '#b09d7e', mantle: '#a38f72', stripe: '#3d5274', beard: true }, // 9
  { kind: 'man', robe: '#a38f72', sash: '#4a3a2c', head: '#cfc2a4', mantle: '#5d5248', stripe: '#d8ccb2', beard: true }, // 10
  { kind: 'woman', robe: '#7a3b33', sash: '#c7b896', head: '#d8cdb5' }, // 11
  { kind: 'man', robe: '#9b8a74', sash: '#3a3028', head: '#ddd3bc', beard: true }, // 12 雇工
]
const S = GAL_STYLES

interface NpcDef {
  style: PersonStyle
  at: [number, number, number]
  yaw: number
  action: Action
  seed: number
  path?: [number, number, number][]
  carry?: Carry
  prop?: 'scroll'
  /** 走路的速度 */
  v?: number
  /** 躺著（癱子） */
  lying?: boolean
}

/** 坐著：人物的原點在坐面下 0.42 m */
const SIT = 0.42

function npcList(built: Built): NpcDef[] {
  const FY = VY + SYN.podium
  const out: NpcDef[] = []
  const g = (x: number, z: number) => surfaceY(x, z)
  // ---- 會堂：拉比在讀經台後面教導（可 1:21–22），聽眾坐在石凳上 ----
  out.push({ style: S[6], at: [-17, FY + 0.18, -102.4], yaw: 0, action: 'teach', seed: 1, prop: 'scroll' })
  out.push({ style: S[10], at: [-14.2, FY, -95.6], yaw: Math.PI, action: 'idle', seed: 2 })
  const synSeats = built.parts.seats.filter(([x, , z]) => x > SYN.x0 && x < SYN.x1 && z > SYN.z0 && z < SYN.z1)
  synSeats.forEach(([x, y, z, yaw], i) => {
    if (i % 3 === 1) return
    out.push({ style: S[[2, 9, 10, 12, 0, 1][i % 6]], at: [x, y - SIT, z], yaw, action: i % 5 === 0 ? 'talk' : 'sit', seed: 10 + i })
  })
  // 站在後面聽的人
  for (let i = 0; i < 4; i++) out.push({ style: S[[9, 2, 12, 10, 1][i]], at: [-24.5 + i * 1.1 + (i > 1 ? 13.6 : 0), FY, -96.5 - (i % 2) * 0.8], yaw: Math.PI + (i - 2) * 0.12, action: 'idle', seed: 40 + i })

  // ---- 彼得的家 ----
  // 屋頂上的四個人，拉著繩子把褥子縋下去
  ;[
    [ROOF_HOLE.x0 - 0.45, ROOF_HOLE.z0 + 0.35, Math.PI / 2],
    [ROOF_HOLE.x0 - 0.45, ROOF_HOLE.z1 - 0.35, Math.PI / 2],
    [ROOF_HOLE.x1 + 0.45, ROOF_HOLE.z0 + 0.35, -Math.PI / 2],
    [ROOF_HOLE.x1 + 0.45, ROOF_HOLE.z1 - 0.35, -Math.PI / 2],
  ].forEach(([x, z, yaw], i) => out.push({ style: S[[0, 12, 1, 2][i]], at: [x, ROOF_Y, z], yaw, action: 'kneel', seed: 60 + i }))
  // 老師（東邊）與屋裡的人
  out.push({ style: { kind: 'man', robe: '#ddd3bc', sash: '#6a5040', head: '#e4dccb', mantle: '#8a7558', stripe: '#3a2e24', beard: true }, at: [PETER_ROOM.x1 - 1.4, VY, -23.3], yaw: -Math.PI / 2, action: 'teach', seed: 70 })
  built.parts.seats
    .filter(([x, , z]) => x > PETER_ROOM.x0 && x < PETER_ROOM.x1 && z > PETER_ROOM.z0 && z < PETER_ROOM.z1)
    .forEach(([x, y, z, yaw], i) => out.push({ style: S[[2, 9, 10, 3, 12, 5, 0, 11][i % 8]], at: [x, y, z], yaw, action: i % 3 === 0 ? 'kneel' : 'idle', seed: 80 + i }))
  // 彼得的岳母在院子裡服事（可 1:31）
  out.push({ style: S[5], at: [20, VY, -30], yaw: 0, action: 'walk', seed: 90, carry: 'jar', path: [[21.4, VY, -30], [22.0, VY, -23.6], [14, VY, -36]] })
  // ---- 院子裡磨麵的婦女（手推磨在 quern 的 +x 方向 0.62 m） ----
  built.parts.querns.forEach(([x, y, z], i) => {
    if (i % 2 === 1 && useStore.getState().quality === 'low') return
    out.push({ style: S[[3, 4, 5, 11][i % 4]], at: [x - 0.62, y, z], yaw: Math.PI / 2, action: 'grind', seed: 100 + i })
  })
  // 院子裡的小孩
  built.parts.courts.slice(0, 6).forEach((c, i) => {
    const cx = (c.x0 + c.x1) / 2
    const cz = (c.z0 + c.z1) / 2
    out.push({ style: S[i % 2 ? 7 : 8], at: [cx, VY, cz], yaw: 0, action: 'walk', seed: 120 + i, v: 1.8, path: [[cx - 2, VY, cz - 1.5], [cx + 2, VY, cz + 1], [cx - 1, VY, cz + 2]] })
  })

  // ---- 港口：補網、賣魚、搬魚 ----
  for (let i = 0; i < 3; i++) {
    const x = -82 + i * 5.5
    out.push({ style: S[[0, 1, 12][i]], at: [x, g(x, -7) - 0.02, -7], yaw: Math.PI, action: i === 1 ? 'reach' : 'sit', seed: 140 + i })
  }
  for (let i = 0; i < 4; i++) {
    const x = -29 + i * 6
    out.push({ style: S[[1, 3, 0, 11][i]], at: [x - 0.3, g(x, -10.5), -10.6], yaw: 0, action: 'talk', seed: 150 + i })
    out.push({ style: S[[4, 9, 5, 2][i]], at: [x + 0.4, g(x, -8.2), -8.2], yaw: Math.PI + 0.2, action: i % 2 ? 'inspect' : 'idle', seed: 160 + i })
  }
  out.push({ style: S[0], at: [-48, 0.95, 10], yaw: Math.PI, action: 'walk', seed: 170, carry: 'wood', path: [[-52, 0.95, 24], [-52, 0.95, 3], [-30, g(-30, -6), -6]] })
  out.push({ style: S[12], at: [-50, 0.95, 18], yaw: 0, action: 'bend', seed: 171 })
  // ---- 西庇太和兩個兒子在船上補網（可 1:19–20），雇工在旁 ----
  const bp = boatPlace(BEACHED[0])
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(bp.pitch, bp.yaw, 0, 'YXZ'))
  ;[
    [0, THWART_Y, 1.4, Math.PI, 6],
    [0.45, THWART_Y, -1.4, 0.4, 0],
    [-0.45, THWART_Y, -1.4, -0.4, 1],
  ].forEach(([lx, ly, lz, yaw, st], i) => {
    const v = new THREE.Vector3(lx, ly, lz).applyQuaternion(q)
    out.push({ style: i === 0 ? { kind: 'elder', robe: '#cabd9f', sash: '#4a3a2c', head: '#e8e0cd', beard: true } : S[st], at: [bp.x + v.x, bp.y + v.y - SIT, bp.z + v.z], yaw: bp.yaw + yaw, action: i === 0 ? 'talk' : 'sit', seed: 180 + i })
  })
  out.push({ style: S[12], at: [bp.x + 2.2, g(bp.x + 2.2, bp.z - 3), bp.z - 3], yaw: -1.2, action: 'bend', seed: 184 })
  out.push({ style: S[1], at: [bp.x + 3.6, g(bp.x + 3.6, bp.z - 1), bp.z - 1], yaw: -1.8, action: 'reach', seed: 185 })
  // ---- 稅關上的利未（可 2:14）與過路的商人 ----
  const ty = g(TAX.x, TAX.z) + 0.7
  out.push({ style: { kind: 'man', robe: '#e8e0cd', sash: '#3d5274', head: '#d8cdb5', mantle: '#3d5274', stripe: '#e8e0cd', beard: true }, at: [TAX.x, ty - SIT, TAX.z - 0.55], yaw: 0.2, action: 'talk', seed: 190 })
  out.push({ style: S[10], at: [TAX.x + 0.5, g(TAX.x + 0.5, TAX.z + 1.9), TAX.z + 1.9], yaw: Math.PI, action: 'talk', seed: 191 })
  // ---- 磨坊旁 ----
  out.push({ style: S[12], at: [MILL.x + 2.6, VY, MILL.z + 2.2], yaw: -2.2, action: 'idle', seed: 200 })
  // ---- 街上：頂著水罐去湖邊的婦女、走路的人 ----
  out.push({ style: S[4], at: [2, VY, -60], yaw: 0, action: 'walk', seed: 210, carry: 'jar', path: [[2, VY, -60], [2, VY, -16], [-6, g(-6, -1), -1], [2, VY, -16]] })
  out.push({ style: S[11], at: [-32.5, VY, -60], yaw: 0, action: 'walk', seed: 211, carry: 'jar', path: [[-32.5, VY, -72], [-32.5, VY, -17], [-40, g(-40, -1.5), -1.5], [-32.5, VY, -17]] })
  out.push({ style: S[2], at: [-1.5, VY, -75], yaw: 0, action: 'walk', seed: 212, path: [[-1.5, VY, -88], [-1.5, VY, -20], [40, VY, -72.5], [-1.5, VY, -72.5]] })
  out.push({ style: S[7], at: [1, VY, -40], yaw: 0, action: 'walk', seed: 213, v: 2.4, path: [[1, VY, -48.5], [-28, VY, -48.5], [-28, VY, -49], [1, VY, -49]] })
  out.push({ style: S[8], at: [2, VY, -40], yaw: 0, action: 'walk', seed: 214, v: 2.2, path: [[2, VY, -49], [-27, VY, -48], [-26, VY, -49.5], [2.5, VY, -48]] })

  // ---- 拿撒勒 ----
  const Y = NZ.y
  out.push({ style: { kind: 'man', robe: '#cfc2a4', sash: '#5a3a22', head: '#bcaa88', beard: true }, at: [NZ.x - 6.2, Y, NZ.z - 12.8], yaw: 0, action: 'bend', seed: 300 })
  out.push({ style: S[7], at: [NZ.x - 3.6, Y, NZ.z - 10], yaw: 0, action: 'walk', seed: 301, carry: 'wood', v: 1.1, path: [[NZ.x - 2.2, Y, NZ.z - 11], [NZ.x - 4, Y, NZ.z - 9.6], [NZ.x + 0.5, Y, NZ.z - 8]] })
  out.push({ style: S[3], at: [NZ.x - 13.6, Y, NZ.z + 21.4], yaw: Math.PI / 2, action: 'reach', seed: 302 })
  out.push({ style: S[5], at: [NZ.x - 12, Y, NZ.z + 18], yaw: 0, action: 'walk', seed: 303, carry: 'jar', path: [[NZ.x - 12, Y, NZ.z + 19.6], [NZ.x - 20, Y, NZ.z + 4], [NZ.x - 3, Y, NZ.z - 4]] })
  out.push({ style: S[8], at: [NZ.x - 10.4, Y, NZ.z + 23.6], yaw: -2.4, action: 'idle', seed: 304 })
  const nsx = (NSYN.x0 + NSYN.x1) / 2
  out.push({ style: S[6], at: [nsx, Y, NSYN.z0 + 2.2], yaw: 0, action: 'teach', seed: 305, prop: 'scroll' })
  built.parts.seats
    .filter(([x, , z]) => x > NSYN.x0 && x < NSYN.x1 && z > NSYN.z0 && z < NSYN.z1)
    .forEach(([x, y, z, yaw], i) => {
      if (i % 2) return
      out.push({ style: S[[2, 9, 10, 12][i % 4]], at: [x, y - SIT, z], yaw, action: 'sit', seed: 310 + i })
    })
  out.push({ style: S[12], at: [TERR.x0 + 8, terraceTop(2), TERR.z0 + 2 * TERR.d + 3], yaw: 0.4, action: 'bend', seed: 320 })
  out.push({ style: S[1], at: [NZ.x + 29, Y, NZ.z - 6.2], yaw: -2.6, action: 'reach', seed: 321 })
  out.push({ style: S[4], at: [NZ.x - 18.5, Y, NZ.z - 27.2 + 2], yaw: Math.PI, action: 'grind', seed: 322 })
  return out
}

function Npc({ d, scrollGeo }: { d: NpcDef; scrollGeo: THREE.BufferGeometry }) {
  const g = useRef<THREE.Group>(null)
  const speed = useRef(0)
  const action = useRef<Action>(d.action === 'walk' ? 'idle' : d.action)
  const carry = useRef<Carry>(d.carry ?? null)
  const st = useRef({ leg: 0, wait: 0, init: false })
  const pm = useMemo(() => peopleMaterials(), [])
  useFrame((_, rawDt) => {
    const gr = g.current
    if (!gr) return
    const s = st.current
    if (!s.init) {
      s.init = true
      gr.position.set(...d.at)
      gr.rotation.y = d.yaw
      if (d.lying) gr.rotation.x = -Math.PI / 2
    }
    if (!d.path) return
    const dt = Math.min(rawDt, 0.05)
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
      s.wait = 1.5 + (d.seed % 4)
      return
    }
    const v = d.v ?? 1.05
    gr.position.x += (dx / dist) * v * dt
    gr.position.z += (dz / dist) * v * dt
    gr.position.y = surfaceY(gr.position.x, gr.position.z)
    const want = Math.atan2(dx, dz)
    let da = want - gr.rotation.y
    while (da > Math.PI) da -= Math.PI * 2
    while (da < -Math.PI) da += Math.PI * 2
    gr.rotation.y += da * Math.min(1, dt * 5)
    speed.current = v
    action.current = 'walk'
  })
  return (
    <group ref={g} position={d.at} rotation={[0, d.yaw, 0]}>
      <Person style={d.style} speedRef={speed} actionRef={action as MutableRefObject<Action>} carryRef={carry} seed={d.seed} />
      {d.prop === 'scroll' && <mesh geometry={scrollGeo} material={pm.wood} position={[0, 1.08, 0.32]} rotation={[0, 0, Math.PI / 2]} castShadow />}
    </group>
  )
}

/** 癱子躺在褥子上，被四個人用繩子從屋頂的洞縋下去（慢慢降下、停在半空、再回到洞口重來） */
function Lowering() {
  const g = useRef<THREE.Group>(null)
  const speed = useRef(0)
  const action = useRef<Action>('idle')
  const hx = (ROOF_HOLE.x0 + ROOF_HOLE.x1) / 2
  const hz = (ROOF_HOLE.z0 + ROOF_HOLE.z1) / 2
  const ropes = useRef<THREE.Mesh>(null)
  const ropeGeo = useMemo(() => {
    const M = new Mesher()
    for (const [x, z] of [[-0.75, -0.42], [-0.75, 0.42], [0.75, -0.42], [0.75, 0.42]]) M.rod(new THREE.Vector3(x, 0, z), new THREE.Vector3(x * 1.35, 1, z * 1.6), 0.012, '#c8b898', 3)
    return M.geometry()
  }, [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), [])
  const matG = useMemo(() => new THREE.BoxGeometry(1.7, 0.08, 0.8), [])
  const matM = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b8a27c', roughness: 1 }), [])
  useFrame((st) => {
    const t = st.clock.elapsedTime % 40
    // 0–20 s 慢慢降下；20–36 s 停在快到地面處；36–40 s 回到洞口（屋頂下）
    const top = ROOF_Y - 0.55
    const bottom = VY + 0.55
    const y = t < 20 ? top - (top - bottom) * (t / 20) : t < 36 ? bottom : bottom + (top - bottom) * ((t - 36) / 4)
    if (g.current) g.current.position.set(hx, y, hz)
    if (ropes.current) {
      ropes.current.position.set(hx, y + 0.04, hz)
      ropes.current.scale.set(1, ROOF_Y + 0.6 - y, 1)
    }
  })
  return (
    <>
      <group ref={g}>
        <mesh geometry={matG} material={matM} castShadow receiveShadow />
        <group position={[0.78, 0.05, 0]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
          <Person style={{ kind: 'man', robe: '#d2c5a8', sash: '#6a5040', head: '#000000', beard: true }} speedRef={speed} actionRef={action} seed={77} />
        </group>
      </group>
      <mesh ref={ropes} geometry={ropeGeo} material={mat} />
    </>
  )
}

export function People({ built }: { built: Built }) {
  const [list] = useState(() => {
    const all = npcList(built)
    return useStore.getState().quality === 'low' ? all.filter((d, i) => i % 3 !== 2 || !!d.path || d.prop) : all
  })
  const scrollGeo = useMemo(() => scroll(), [])
  return (
    <>
      {list.map((d, i) => (
        <Npc key={i} d={d} scrollGeo={scrollGeo} />
      ))}
      <Lowering />
    </>
  )
}

/* ---------------- 驢子 ---------------- */
function donkeyParts() {
  const body = new Mesher()
  const coat = '#8a7e72'
  const light = '#d6cec2'
  const dark = '#3e3832'
  const sph = (x: number, y: number, z: number, sx: number, sy: number, sz: number, c: string) => {
    const g = new THREE.SphereGeometry(1, 12, 8)
    body.add(g, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)), c)
  }
  sph(0, 0.98, 0, 0.27, 0.3, 0.62, coat) // 軀幹
  sph(0, 0.88, 0.02, 0.24, 0.2, 0.5, light) // 肚子
  sph(0, 1.02, 0.42, 0.24, 0.3, 0.25, coat) // 胸
  sph(0, 1.02, -0.45, 0.25, 0.28, 0.26, coat) // 臀
  // 頸
  body.rod(new THREE.Vector3(0, 1.1, 0.5), new THREE.Vector3(0, 1.42, 0.78), 0.14, coat, 8, 0.1)
  // 頭（長臉、淺色口鼻）
  sph(0, 1.44, 0.86, 0.1, 0.12, 0.16, coat)
  sph(0, 1.34, 1.04, 0.08, 0.09, 0.14, light)
  sph(0, 1.27, 1.12, 0.07, 0.06, 0.07, '#4a4440')
  // 長耳朵
  for (const s of [-1, 1]) {
    const e = new THREE.ConeGeometry(0.05, 0.3, 6)
    body.add(e, new THREE.Matrix4().compose(new THREE.Vector3(s * 0.07, 1.68, 0.8), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.3, 0, s * 0.35)), new THREE.Vector3(1, 1, 0.6)), coat)
    sph(s * 0.085, 1.56, 0.92, 0.018, 0.018, 0.018, '#111111') // 眼
  }
  // 鬃毛與肩上的十字紋
  body.rod(new THREE.Vector3(0, 1.22, 0.5), new THREE.Vector3(0, 1.58, 0.76), 0.035, dark, 5)
  body.rod(new THREE.Vector3(0, 1.29, 0.35), new THREE.Vector3(0, 1.28, -0.5), 0.02, dark, 4)
  body.rod(new THREE.Vector3(-0.27, 1.05, 0.38), new THREE.Vector3(0.27, 1.05, 0.38), 0.022, dark, 4)
  // 尾巴
  body.rod(new THREE.Vector3(0, 1.08, -0.68), new THREE.Vector3(0, 0.62, -0.76), 0.025, coat, 5)
  body.rod(new THREE.Vector3(0, 0.66, -0.76), new THREE.Vector3(0, 0.48, -0.77), 0.05, dark, 5, 0.02)
  // 鞍墊與兩邊的籃子
  const pack = new Mesher()
  pack.box(0, 1.27, 0, 0.6, 0.06, 0.6, '#7a3b33')
  for (const s of [-1, 1]) pack.add(new THREE.CylinderGeometry(0.2, 0.16, 0.4, 10), new THREE.Matrix4().makeTranslation(s * 0.38, 1.05, 0), '#a8875a')
  // 腿（樞軸在上端）
  const leg = new Mesher()
  leg.rod(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.45, 0), 0.06, coat, 6, 0.045)
  leg.rod(new THREE.Vector3(0, -0.45, 0), new THREE.Vector3(0, -0.84, 0), 0.04, '#7a6e62', 6, 0.035)
  leg.rod(new THREE.Vector3(0, -0.84, 0), new THREE.Vector3(0, -0.92, 0.02), 0.045, '#2a2622', 6, 0.04)
  return { body: body.geometry(), pack: pack.geometry(), leg: leg.geometry() }
}

interface DonkeyDef {
  /** 繞圈（磨坊）或沿路徑來回 */
  circle?: { x: number; z: number; r: number; speed: number }
  path?: [number, number][]
  at?: [number, number, number]
  pack?: boolean
}
function Donkey({ d, geo, mat }: { d: DonkeyDef; geo: ReturnType<typeof donkeyParts>; mat: THREE.Material }) {
  const g = useRef<THREE.Group>(null)
  const legs = useRef<(THREE.Mesh | null)[]>([])
  const head = useRef(0)
  const st = useRef({ leg: 0, wait: 0, ph: 0 })
  useFrame((s, rawDt) => {
    const gr = g.current
    if (!gr) return
    const dt = Math.min(rawDt, 0.05)
    const t = s.clock.elapsedTime
    let moving = false
    if (d.circle) {
      const a = t * d.circle.speed
      const x = d.circle.x + Math.cos(a) * d.circle.r
      const z = d.circle.z + Math.sin(a) * d.circle.r
      gr.position.set(x, groundH(x, z) + 0.02, z)
      gr.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI
      moving = true
    } else if (d.path) {
      const k = st.current
      if (k.wait > 0) k.wait -= dt
      else {
        const [tx, tz] = d.path[k.leg]
        const dx = tx - gr.position.x
        const dz = tz - gr.position.z
        const dist = Math.hypot(dx, dz)
        if (dist < 0.4) {
          k.leg = (k.leg + 1) % d.path.length
          k.wait = 4
        } else {
          gr.position.x += (dx / dist) * 0.9 * dt
          gr.position.z += (dz / dist) * 0.9 * dt
          gr.position.y = surfaceY(gr.position.x, gr.position.z)
          gr.rotation.y = Math.atan2(dx, dz)
          moving = true
        }
      }
    } else if (d.at && gr.position.lengthSq() === 0) gr.position.set(...d.at)
    if (moving) st.current.ph += dt * 6.5
    const ph = st.current.ph
    legs.current.forEach((l, i) => {
      if (!l) return
      const off = [0, Math.PI, Math.PI * 0.5, Math.PI * 1.5][i]
      l.rotation.x = moving ? Math.sin(ph + off) * 0.38 : 0
    })
    head.current = moving ? 0 : Math.sin(t * 0.4) * 0.5
  })
  const legPos: [number, number, number][] = [
    [-0.15, 0.92, 0.42],
    [0.15, 0.92, 0.42],
    [-0.15, 0.92, -0.45],
    [0.15, 0.92, -0.45],
  ]
  return (
    <group ref={g} position={d.at ?? [0, 0, 0]}>
      <mesh geometry={geo.body} material={mat} castShadow receiveShadow />
      {d.pack && <mesh geometry={geo.pack} material={mat} castShadow />}
      {legPos.map((p, i) => (
        <mesh key={i} ref={(m) => void (legs.current[i] = m)} geometry={geo.leg} material={mat} position={p} castShadow />
      ))}
    </group>
  )
}

/* ---------------- 羊群、山羊、驢子、鳥 ---------------- */
export function Animals() {
  const [quality] = useState(() => useStore.getState().quality)
  const k = quality === 'low' ? 0.5 : 1
  const sheep = useMemo(() => {
    const out: HerdAnimal[] = []
    let s = 5
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
    for (let i = 0; i < Math.round(36 * k); i++) out.push({ x: -30 + r() * 60, z: -185 + r() * 30, tint: r() < 0.15 ? '#6a5a4a' : '#f2ece0', scale: 0.9 + r() * 0.2 })
    return out
  }, [k])
  const goats = useMemo(() => {
    const out: HerdAnimal[] = []
    let s = 9
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
    for (let i = 0; i < Math.round(18 * k); i++) out.push({ x: NZ.x + 45 + r() * 30, z: NZ.z - 20 + r() * 40, tint: r() < 0.7 ? '#2a2420' : '#7a5a40', scale: 0.9 + r() * 0.2 })
    for (let i = 0; i < Math.round(10 * k); i++) out.push({ x: 40 + r() * 30, z: -175 + r() * 20, tint: '#2a2420', scale: 0.9 + r() * 0.2 })
    return out
  }, [k])
  const dg = useMemo(donkeyParts, [])
  const dm = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), [])
  return (
    <>
      <Herd kind="sheep" animals={sheep} bounds={[-40, -192, 40, -150]} y={groundH} activity={0.6} speed={0.35} />
      <Herd kind="goat" animals={goats} radius={7} y={groundH} activity={0.7} speed={0.4} />
      {/* 牧羊人 */}
      <Donkey d={{ circle: { x: MILL.x, z: MILL.z, r: 2.0, speed: 0.35 } }} geo={dg} mat={dm} />
      <Donkey d={{ at: [TAX.x + 3.2, groundH(TAX.x + 3.2, TAX.z + 2.4), TAX.z + 2.4], pack: true }} geo={dg} mat={dm} />
      <Donkey d={{ path: [[60, -16], [-10, -16.5], [-60, -15.5]], pack: true }} geo={dg} mat={dm} />
      <Donkey d={{ at: [NZ.x + 2, NZ.y, NZ.z - 4], pack: true }} geo={dg} mat={dm} />
      {/* 湖上的海鷗、村子上空的鴿子 */}
      <DoveFlight centers={[[-30, 14, 30], [60, 18, 60], [0, 22, -60]]} count={quality === 'low' ? 14 : 30} seed={3} />
    </>
  )
}

/* ---------------- 湖上的漁船 ---------------- */
interface LakeBoat {
  /** 橢圓路線：中心、半徑、速度（弧度／秒）、相位 */
  cx: number
  cz: number
  rx: number
  rz: number
  w: number
  ph: number
  sail: boolean
  rowers: boolean
  /** 停著撒網 */
  anchored?: boolean
}
const LAKE_BOATS: LakeBoat[] = [
  { cx: 260, cz: 520, rx: 420, rz: 260, w: 0.006, ph: 0.4, sail: true, rowers: false },
  { cx: -120, cz: 760, rx: 520, rz: 300, w: -0.0045, ph: 2.2, sail: true, rowers: false },
  { cx: 600, cz: 300, rx: 300, rz: 160, w: 0.007, ph: 4.0, sail: true, rowers: false },
  { cx: 20, cz: 110, rx: 120, rz: 45, w: 0.012, ph: 1.0, sail: false, rowers: true },
  { cx: -40, cz: 70, rx: 0, rz: 0, w: 0, ph: 0, sail: false, rowers: false, anchored: true },
  { cx: 150, cz: 140, rx: 90, rz: 40, w: -0.014, ph: 3.0, sail: false, rowers: true },
]
/** 停在防波堤邊的船 */
const MOORED: [number, number, number][] = [
  [-46.8, 0, 16],
  [-57.2, 0, 14],
  [39, 0, 18],
  [49.2, 0, 13],
]

function CastNet({ x, z, dir, period, offset, y = 0 }: { x: number; z: number; dir: number; period: number; offset: number; y?: number }) {
  const ref = useRef<THREE.Mesh>(null)
  const geo = useMemo(castNetGeometry, [])
  const mat = useMemo(() => {
    const t = netTex()
    t.repeat.set(6, 3)
    return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, transparent: false })
  }, [])
  useFrame((st) => {
    const m = ref.current
    if (!m) return
    const t = ((st.clock.elapsedTime + offset) % period) / period
    const fx = Math.sin(dir)
    const fz = Math.cos(dir)
    if (t < 0.15) {
      // 拋出去：圓錐在空中張開
      const k = t / 0.15
      const d = 0.6 + k * 3.2
      m.visible = true
      m.position.set(x + fx * d, y + 1.6 + Math.sin(k * Math.PI) * 1.2 - k * 1.5, z + fz * d)
      m.scale.set(0.3 + k * 1.5, 0.6 + k * 0.5, 0.3 + k * 1.5)
    } else if (t < 0.55) {
      // 落在水面上慢慢沉下
      const k = (t - 0.15) / 0.4
      m.position.set(x + fx * 3.8, y + 0.05 - k * 0.3, z + fz * 3.8)
      m.scale.set(1.8, 1.1 - k * 0.6, 1.8)
    } else if (t < 0.85) {
      // 收網：拉回來
      const k = (t - 0.55) / 0.3
      m.position.set(x + fx * (3.8 - k * 3.1), y + 0.2 + k * 0.9, z + fz * (3.8 - k * 3.1))
      m.scale.set(1.8 - k * 1.5, 0.5 + k * 0.7, 1.8 - k * 1.5)
    } else m.visible = false
  })
  return <mesh ref={ref} geometry={geo} material={mat} castShadow />
}

export function Boats() {
  const [quality] = useState(() => useStore.getState().quality)
  const set = useMemo(() => boatGeometry('set', true), [])
  const furled = useMemo(() => boatGeometry('furled', true), [])
  const bare = useMemo(() => boatGeometry('furled', false), [])
  const oar = useMemo(oarGeometry, [])
  const m = useMaterials()
  const sailM = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ece2c8', roughness: 0.95, side: THREE.DoubleSide }), [])
  const groups = useRef<(THREE.Group | null)[]>([])
  const oars = useRef<(THREE.Group | null)[]>([])
  const moored = useRef<(THREE.Group | null)[]>([])
  const speeds = useMemo(() => LAKE_BOATS.map(() => ({ current: 0 }) as MutableRefObject<number>), [])
  useFrame((st) => {
    const t = st.clock.elapsedTime
    LAKE_BOATS.forEach((b, i) => {
      const g = groups.current[i]
      if (!g) return
      if (b.anchored) {
        g.position.set(b.cx, -0.42 + Math.sin(t * 0.9) * 0.04, b.cz)
        g.rotation.set(Math.sin(t * 0.7) * 0.02, 0.6 + Math.sin(t * 0.1) * 0.1, Math.sin(t * 0.8 + 1) * 0.03)
        return
      }
      const a = b.ph + t * b.w
      const x = b.cx + Math.cos(a) * b.rx
      const z = b.cz + Math.sin(a) * b.rz
      const dx = -Math.sin(a) * b.rx * Math.sign(b.w)
      const dz = Math.cos(a) * b.rz * Math.sign(b.w)
      g.position.set(x, -0.42 + Math.sin(t * 1.1 + i) * 0.05, z)
      g.rotation.set(Math.sin(t * 0.9 + i) * 0.025, Math.atan2(dx, dz), Math.sin(t * 0.7 + i * 2) * 0.04 + (b.sail ? 0.06 : 0))
    })
    // 划槳：四支槳一起擺
    oars.current.forEach((o, k) => {
      if (!o) return
      const side = k % 2 ? -1 : 1
      const ph = t * 2.2
      o.rotation.set(0, side * (0.1 + Math.sin(ph) * 0.45), side * (-0.18 + Math.max(0, Math.cos(ph)) * 0.16))
    })
    MOORED.forEach(([x, , z], i) => {
      const g = moored.current[i]
      if (g) {
        g.position.set(x, -0.45 + Math.sin(t * 0.8 + i) * 0.03, z)
        g.rotation.set(Math.sin(t * 0.6 + i) * 0.015, i % 2 ? 0.05 : -0.04, Math.sin(t * 0.7 + i * 1.7) * 0.025)
      }
    })
  })
  let oarIdx = 0
  return (
    <>
      {LAKE_BOATS.map((b, i) => {
        const geo = b.sail ? set : b.rowers ? bare : furled
        return (
          <group key={i} ref={(g) => void (groups.current[i] = g)}>
            <mesh geometry={geo.wood} material={m.wood} castShadow receiveShadow />
            <mesh geometry={geo.sail} material={sailM} castShadow />
            {b.rowers &&
              [-1.4, 1.4].flatMap((z) =>
                [1, -1].map((side) => {
                  const k = oarIdx++
                  return (
                    <group key={`${z}${side}`} ref={(g) => void (oars.current[k] = g)} position={[side * 1.05, 1.18, z]} scale={[side, 1, 1]}>
                      <mesh geometry={oar} material={m.wood} castShadow />
                    </group>
                  )
                }),
              )}
            {/* 船上的人：划槳的坐著，撒網的站在船頭 */}
            {(b.rowers || b.anchored || (b.sail && quality !== 'low')) && (
              <>
                {b.rowers &&
                  [-1.4, 1.4].map((z, k) => (
                    <group key={z} position={[0, THWART_Y - SIT, z]} rotation={[0, Math.PI, 0]}>
                      <Person style={S[k ? 0 : 1]} speedRef={speeds[i]} actionRef={{ current: 'reach' }} seed={400 + i * 4 + k} />
                    </group>
                  ))}
                {b.anchored && (
                  <>
                    <group position={[0, 0.98, 3.1]} rotation={[0, 0, 0]}>
                      <Person style={S[0]} speedRef={speeds[i]} actionRef={{ current: 'reach' }} seed={430} />
                    </group>
                    <group position={[0.4, THWART_Y - SIT, -1.4]} rotation={[0, 0.4, 0]}>
                      <Person style={S[12]} speedRef={speeds[i]} actionRef={{ current: 'bend' }} seed={431} />
                    </group>
                  </>
                )}
                {b.sail && (
                  <group position={[0.3, 0.98, -3.2]}>
                    <Person style={S[1]} speedRef={speeds[i]} actionRef={{ current: 'idle' }} seed={440 + i} detail="low" />
                  </group>
                )}
              </>
            )}
          </group>
        )
      })}
      <CastNet x={LAKE_BOATS[4].cx + Math.sin(0.6) * 3.1} z={LAKE_BOATS[4].cz + Math.cos(0.6) * 3.1} dir={0.6} period={9} offset={0} y={1.0} />
      {MOORED.map((_, i) => (
        <group key={'m' + i} ref={(g) => void (moored.current[i] = g)}>
          <mesh geometry={furled.wood} material={m.wood} castShadow receiveShadow />
          <mesh geometry={furled.sail} material={sailM} castShadow />
        </group>
      ))}
    </>
  )
}

/** 在海裡撒網的西門和安得烈（可 1:16）：站在淺水裡，網一次一次撒出去 */
export function ShoreCasters() {
  const speed = useRef(0)
  const act = useRef<Action>('reach')
  const act2 = useRef<Action>('bend')
  const x = 132
  const z = shoreZ(132) + 4
  const y = groundH(x, z)
  return (
    <>
      <group position={[x, y, z]} rotation={[0, 0.25, 0]}>
        <Person style={S[0]} speedRef={speed} actionRef={act} seed={500} />
      </group>
      <group position={[x + 3, groundH(x + 3, z - 1.5), z - 1.5]} rotation={[0, 0.5, 0]}>
        <Person style={S[1]} speedRef={speed} actionRef={act2} seed={501} />
      </group>
      <CastNet x={x} z={z} dir={0.25} period={8} offset={3} y={y} />
    </>
  )
}
