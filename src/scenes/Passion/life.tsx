/**
 * 最後一週路線的人物與動物：
 * - 上房：十三個人坐在三面的臥榻上；猶大走出門、下外梯、走進夜裡（約 13:30）；街上拿水瓶的人（可 14:13）
 * - 大祭司的院子：炭火旁烤火的差役、彼得、使女（約 18:18）
 * - 城門與王宮前的守衛
 * - 客西馬尼：在大石頭前跪著禱告的人、睡著的三個門徒、門內坐著的八個門徒；拿著火把從城裡下來的一隊人（約 18:3）
 * - 清晨：帶著香膏往墳墓去的三個婦女（可 16:1–2）
 * - 動物（src/scenes/Herod/animals）：羊圈裡的羊、橄欖山上的山羊、園子裡的鴿子
 * 人物數量在進場時決定一次，不會因畫質自動調整而突然消失。受刑的場面不畫。
 */
import { useMemo, useRef, useState, type MutableRefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Person, type Action, type Carry, type PersonStyle } from '../../components/Person'
import { Herd, type HerdAnimal } from '../Herod/animals/Herd'
import { useStore } from '../../store'
import { CAIAPHAS, PALACE, ROCK, TGARDEN, WALL, YG, YQ, YW } from './data'
import type { Built } from './build'
import { dynFlames } from './state'
import { groundH, surfaceY } from './terrain'

/* ---------------- 衣著：大多是未染色的羊毛與亞麻 ---------------- */
export const PA_STYLES: PersonStyle[] = [
  { kind: 'man', robe: '#d8cdb5', sash: '#6a5040', head: '#e4dccb', mantle: '#8d7a60', stripe: '#3a2e24', beard: true }, // 0
  { kind: 'man', robe: '#bcaa88', sash: '#3a2e24', head: '#a38f72', beard: true }, // 1
  { kind: 'man', robe: '#cabd9f', sash: '#7a3b33', head: '#ddd3bc', mantle: '#71604c', stripe: '#3a2e24', beard: true }, // 2
  { kind: 'woman', robe: '#8d7a60', sash: '#d2c5a8', head: '#d8cdb5' }, // 3
  { kind: 'woman', robe: '#3d5274', sash: '#c7b896', head: '#e4dccb' }, // 4
  { kind: 'woman', robe: '#c7b896', sash: '#8a6a3a', head: '#e8e0cd' }, // 5
  { kind: 'elder', robe: '#ece6d8', sash: '#5d5248', head: '#f0ebe0', mantle: '#ece6d8', stripe: '#3d5274', beard: true }, // 6
  { kind: 'man', robe: '#e8e0cd', sash: '#8a6a3a', head: '#b09d7e', mantle: '#a38f72', stripe: '#3d5274', beard: true }, // 7
  { kind: 'man', robe: '#a38f72', sash: '#4a3a2c', head: '#cfc2a4', mantle: '#5d5248', stripe: '#d8ccb2', beard: true }, // 8
  { kind: 'woman', robe: '#7a3b33', sash: '#c7b896', head: '#d8cdb5' }, // 9
  { kind: 'man', robe: '#9b8a74', sash: '#3a3028', head: '#ddd3bc', beard: true }, // 10
]
const S = PA_STYLES
/** 耶穌：未染色的內袍、深一點的外袍（經文沒有描述，屬推測） */
const JESUS: PersonStyle = { kind: 'man', robe: '#e6ddca', sash: '#7a3b33', head: '#d8cdb5', mantle: '#8a5e40', stripe: '#3a2e24', beard: true }
/** 聖殿的差役與羅馬兵 */
const GUARD: PersonStyle = { kind: 'man', robe: '#6a5a48', sash: '#2a2420', head: '#4a4038', mantle: '#4a3e32', beard: true }
const ROMAN: PersonStyle = { kind: 'man', robe: '#8a3428', sash: '#3a2a20', head: '#7a7468', beard: false }

interface NpcDef {
  style: PersonStyle
  at: [number, number, number]
  yaw: number
  action: Action
  seed: number
  path?: [number, number, number][]
  carry?: Carry
  v?: number
  lying?: boolean
  /** 停留的秒數；有 stops 時只在那幾個路徑點停留，否則每個點都停 1.5–4.5 秒 */
  wait?: number
  stops?: number[]
}

/** 坐著：人物的原點在坐面下 0.42 m */
const SIT = 0.42

function npcList(built: Built): NpcDef[] {
  const out: NpcDef[] = []
  // ---- 上房：十三個人（中間那位是耶穌，旁邊靠著的是約翰） ----
  built.parts.seats.forEach(([x, y, z, yaw], i) => {
    const who = i === 3 ? JESUS : S[[0, 2, 7, 0, 8, 10, 1, 2, 7, 8, 0, 10, 1][i]]
    const act: Action = i === 3 ? 'teach' : i === 2 || i === 4 || i === 9 ? 'talk' : 'sit'
    out.push({ style: who, at: [x, y - SIT, z], yaw, action: act === 'teach' ? 'talk' : act === 'talk' ? 'talk' : 'sit', seed: 10 + i })
  })
  // 猶大出去（約 13:30）：從門口下外梯，往東走到城門，再回來（循環）
  out.push({
    style: { kind: 'man', robe: '#a89878', sash: '#4a3a2c', head: '#8d7a60', mantle: '#5a4a3a', stripe: '#2a2420', beard: true },
    at: [-108, 0, -19.4],
    yaw: Math.PI,
    action: 'walk',
    seed: 40,
    v: 1.25,
    wait: 8,
    stops: [0, 5],
    path: [
      [-108, 0, -19.4],
      [-108, 0, -16.5],
      [-106.3, 0, -16.5],
      [-99.6, 0, -16.5],
      [-96, 0, -10.6],
      [-74, 0, -10.6],
      [-96, 0, -10.6],
      [-99.6, 0, -16.5],
      [-106.3, 0, -16.5],
      [-108, 0, -16.5],
    ],
  })
  // 拿水瓶的人（可 14:13）
  out.push({ style: S[10], at: [-160, 0, -8.5], yaw: Math.PI / 2, action: 'walk', seed: 41, carry: 'jar', v: 1.0, path: [[-160, 0, -8.5], [-108, 0, -8.5], [-160, 0, -8.5]] })

  // ---- 大祭司的院子：炭火旁 ----
  const [fx, fz] = CAIAPHAS.fire
  const ring: [number, number, PersonStyle, Action][] = [
    [0.4, 1.6, GUARD, 'idle'],
    [1.3, 1.5, GUARD, 'talk'],
    [2.3, 1.55, S[3], 'talk'], // 使女
    [3.6, 1.6, GUARD, 'idle'],
    [4.6, 1.5, S[10], 'idle'],
  ]
  ring.forEach(([a, r, st, act], i) => {
    const x = fx + Math.cos(a) * r
    const z = fz + Math.sin(a) * r
    out.push({ style: st, at: [x, YW + 0.05, z], yaw: Math.atan2(fx - x, fz - z), action: act, seed: 50 + i })
  })
  // 彼得坐在石凳上烤火
  out.push({ style: S[1], at: [fx - 2.8, YW + 0.05 + 0.45 - SIT, fz + 0.3], yaw: Math.PI / 2, action: 'sit', seed: 56 })

  // ---- 城門、王宮前的守衛 ----
  out.push({ style: GUARD, at: [WALL.east - 3.2, YW + 0.05, -12.2], yaw: 0, action: 'idle', seed: 60, carry: 'staff' })
  out.push({ style: GUARD, at: [WALL.west + 3.2, YW + 0.05, -12.2], yaw: 0, action: 'idle', seed: 61, carry: 'staff' })
  out.push({ style: ROMAN, at: [-175.6, YW + 0.05, PALACE.z1 + 0.9], yaw: 0, action: 'idle', seed: 62, carry: 'staff' })
  out.push({ style: ROMAN, at: [-169.4, YW + 0.05, PALACE.z1 + 0.9], yaw: 0, action: 'idle', seed: 63, carry: 'staff' })

  // ---- 客西馬尼 ----
  out.push({ style: JESUS, at: [ROCK.x - 0.2, YG, ROCK.z + 1.45], yaw: Math.PI, action: 'kneel', seed: 70 })
  // 睡著的彼得、雅各、約翰
  ;[
    [47, -19, S[1]],
    [48.4, -18.2, S[0]],
    [45.6, -19.6, S[2]],
  ].forEach(([x, z, st], i) => out.push({ style: st as PersonStyle, at: [x as number, YG + 0.14, z as number], yaw: 0, action: 'idle', seed: 71 + i, lying: true }))
  // 門內坐著的八個門徒（坐在石頭上，面向中間）
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 1.6 + 0.5
    const x = 37 + Math.cos(a) * 2.6
    const z = 3 + Math.sin(a) * 2.2
    out.push({ style: S[[2, 7, 8, 10, 0, 1, 7, 8][i]], at: [x, YG - 0.1 + 0.52 - SIT, z], yaw: Math.atan2(37 - x, 3 - z), action: i % 3 === 1 ? 'pray' : 'sit', seed: 80 + i })
  }
  // 羊圈旁的牧人
  out.push({ style: S[10], at: [12.6, groundH(12.6, 26), 26], yaw: Math.PI / 2, action: 'idle', seed: 90, carry: 'staff' })

  // ---- 清晨：帶著香膏往墳墓去的三個婦女（抹大拉的馬利亞、雅各的母親馬利亞、撒羅米） ----
  const W: [number, number][] = [
    [-209, -9.4],
    [-236.5, -3.6],
    [-249.5, -8.4],
    [-252.4, -9.6],
    [-249.5, -8.4],
    [-236.5, -3.6],
  ]
  ;[0, 1, 2].forEach((k) => {
    const dx = [0, 0.8, -0.6][k]
    const dz = [0, 0.7, 0.9][k]
    out.push({ style: [S[4], S[9], S[3]][k], at: [W[0][0] + dx, 0, W[0][1] + dz], yaw: -Math.PI / 2, action: 'walk', seed: 100 + k * 4, carry: 'jar', v: 0.95, wait: 14, stops: [0, 3], path: W.map(([x, z]) => [x + dx, 0, z + dz] as [number, number, number]) })
  })
  return out
}

function Npc({ d }: { d: NpcDef }) {
  const g = useRef<THREE.Group>(null)
  const speed = useRef(0)
  const action = useRef<Action>(d.action === 'walk' ? 'idle' : d.action)
  const carry = useRef<Carry>(d.carry ?? null)
  const st = useRef({ leg: 1, wait: 0, init: false })
  useFrame((_, rawDt) => {
    const gr = g.current
    if (!gr) return
    const s = st.current
    if (!s.init) {
      s.init = true
      gr.position.set(d.at[0], d.path ? surfaceY(d.at[0], d.at[2]) : d.at[1], d.at[2])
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
    if (dist < 0.25) {
      s.wait = d.stops ? (d.stops.includes(s.leg) ? d.wait ?? 4 : 0) : 1.5 + (d.seed % 4)
      s.leg = (s.leg + 1) % d.path.length
      return
    }
    const v = d.v ?? 1.05
    const step = Math.min(dist, v * dt)
    gr.position.x += (dx / dist) * step
    gr.position.z += (dz / dist) * step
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
    </group>
  )
}

/* ---------------- 火把隊（約 18:3） ---------------- */
const BAND_PATH: [number, number][] = [
  [-60, -10],
  [-14.6, -10],
  [0, -10],
  [10, -10],
  [27.6, -10],
]
/** 隊形：兩人一排 */
const FORM: [number, number][] = [
  [0, 0],
  [0.75, -1.1],
  [-0.75, -1.1],
  [0.7, -2.3],
  [-0.7, -2.3],
  [0.6, -3.5],
  [-0.6, -3.5],
  [0, -4.6],
]
export const BAND_TORCHES = 4

export function TorchBand() {
  const [n] = useState(() => (useStore.getState().quality === 'low' ? 6 : 8))
  const members = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => ({
        style: i === 0 ? { kind: 'man' as const, robe: '#a89878', sash: '#4a3a2c', head: '#8d7a60', mantle: '#5a4a3a', stripe: '#2a2420', beard: true } : i % 3 === 0 ? ROMAN : GUARD,
        speed: { current: 0 } as MutableRefObject<number>,
        action: { current: 'walk' } as MutableRefObject<Action>,
        carry: { current: (i === 3 || i === 6 ? 'staff' : null) as Carry } as MutableRefObject<Carry>,
        g: null as THREE.Group | null,
        torch: i === 1 || i === 2 || i === 4 || i === 7,
      })),
    [n],
  )
  const torchGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.03, 0.025, 0.85, 6)
    g.translate(0, 0.42, 0)
    const head = new THREE.CylinderGeometry(0.055, 0.04, 0.16, 7)
    head.translate(0, 0.86, 0)
    const pos = [...(g.toNonIndexed().attributes.position.array as Float32Array), ...(head.toNonIndexed().attributes.position.array as Float32Array)]
    const out = new THREE.BufferGeometry()
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    out.computeVertexNormals()
    return out
  }, [])
  const torchMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3a2c20', roughness: 1 }), [])
  const st = useRef({ s: 0, dir: 1, wait: 0 })
  const tmp = useMemo(() => new THREE.Vector3(), [])
  // 路徑的總長與每段長度
  const segs = useMemo(() => {
    const L: number[] = []
    let tot = 0
    for (let i = 0; i < BAND_PATH.length - 1; i++) {
      const l = Math.hypot(BAND_PATH[i + 1][0] - BAND_PATH[i][0], BAND_PATH[i + 1][1] - BAND_PATH[i][1])
      L.push(l)
      tot += l
    }
    return { L, tot }
  }, [])
  const at = (s: number): [number, number, number] => {
    let d = Math.max(0, Math.min(segs.tot, s))
    for (let i = 0; i < segs.L.length; i++) {
      if (d <= segs.L[i] || i === segs.L.length - 1) {
        const t = Math.min(1, d / segs.L[i])
        const [ax, az] = BAND_PATH[i]
        const [bx, bz] = BAND_PATH[i + 1]
        return [ax + (bx - ax) * t, az + (bz - az) * t, Math.atan2(bx - ax, bz - az)]
      }
      d -= segs.L[i]
    }
    return [BAND_PATH[0][0], BAND_PATH[0][1], 0]
  }
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const s = st.current
    const v = 1.1
    let moving = true
    if (s.wait > 0) {
      s.wait -= dt
      moving = false
    } else {
      s.s += s.dir * v * dt
      if (s.s >= segs.tot) {
        s.s = segs.tot
        s.dir = -1
        s.wait = 24
      } else if (s.s <= 0) {
        s.s = 0
        s.dir = 1
        s.wait = 10
      }
    }
    let k = 0
    members.forEach((m, i) => {
      const [ox, oz] = FORM[i]
      // 每個人沿路徑落後一點
      const [x, z, yaw0] = at(s.s + s.dir * oz)
      const yaw = s.dir > 0 ? yaw0 : yaw0 + Math.PI
      const px = x + Math.cos(yaw0) * ox
      const pz = z - Math.sin(yaw0) * ox
      const py = surfaceY(px, pz)
      const g = m.g
      if (g) {
        g.position.set(px, py, pz)
        let da = (moving ? yaw : yaw0 + (s.dir > 0 ? 0 : Math.PI)) - g.rotation.y
        while (da > Math.PI) da -= Math.PI * 2
        while (da < -Math.PI) da += Math.PI * 2
        g.rotation.y += da * Math.min(1, dt * 4)
      }
      m.speed.current = moving ? v : 0
      m.action.current = moving ? 'walk' : i === 0 ? 'talk' : 'idle'
      if (m.torch && g) {
        // 火把拿在右手，往前上方舉著；火焰在頂端
        tmp.set(-0.3, 1.0, 0.3).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y).add(g.position)
        const f = dynFlames[k] ?? (dynFlames[k] = { x: 0, y: 0, z: 0, s: 0.42 })
        f.x = tmp.x + Math.sin(g.rotation.y) * 0.1
        f.y = tmp.y + 0.92
        f.z = tmp.z + Math.cos(g.rotation.y) * 0.1
        k++
      }
    })
    dynFlames.length = k
  })
  return (
    <>
      {members.map((m, i) => (
        <group key={i} ref={(g) => void (m.g = g)}>
          <Person style={m.style} speedRef={m.speed} actionRef={m.action} carryRef={m.carry} seed={200 + i * 3} />
          {m.torch && <mesh geometry={torchGeo} material={torchMat} position={[-0.3, 1.0, 0.3]} rotation={[0.25, 0, 0.12]} castShadow />}
        </group>
      ))}
    </>
  )
}

export function People({ built }: { built: Built }) {
  const [list] = useState(() => {
    const all = npcList(built)
    return useStore.getState().quality === 'low' ? all.filter((d, i) => i % 3 !== 2 || !!d.path) : all
  })
  return (
    <>
      {list.map((d, i) => (
        <Npc key={i} d={d} />
      ))}
      <TorchBand />
    </>
  )
}

/* ---------------- 動物 ---------------- */
export function Animals() {
  const [quality] = useState(() => useStore.getState().quality)
  const k = quality === 'low' ? 0.5 : 1
  const sheep = useMemo(() => {
    const out: HerdAnimal[] = []
    let s = 5
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
    // 羊圈裡的羊（逾越節前趕進城的羔羊與羊群）
    for (let i = 0; i < Math.round(22 * k); i++) out.push({ x: 15.2 + r() * 9.6, z: 20.8 + r() * 10.4, tint: r() < 0.15 ? '#6a5a4a' : '#f2ece0', scale: 0.75 + r() * 0.3 })
    return out
  }, [k])
  const goats = useMemo(() => {
    const out: HerdAnimal[] = []
    let s = 9
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
    for (let i = 0; i < Math.round(14 * k); i++) out.push({ x: 104 + r() * 24, z: -30 + r() * 30, tint: r() < 0.7 ? '#2a2420' : '#7a5a40', scale: 0.9 + r() * 0.2 })
    return out
  }, [k])
  const doves = useMemo(() => {
    const out: HerdAnimal[] = []
    let s = 13
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
    for (let i = 0; i < 9; i++) out.push({ x: TGARDEN.x0 + 4 + r() * 8, z: 4 + r() * 8, tint: r() < 0.5 ? '#d8d0c4' : '#a8a098' })
    return out
  }, [])
  return (
    <>
      <Herd kind="sheep" animals={sheep} bounds={[15.0, 20.6, 25.2, 31.4]} y={groundH} activity={0.4} speed={0.3} />
      <Herd kind="goat" animals={goats} radius={8} y={groundH} activity={0.6} speed={0.35} />
      <Herd kind="dove" animals={doves} bounds={[TGARDEN.x0 + 3, 2, TGARDEN.x1 - 2, 12]} y={YQ} activity={0.8} castShadow={false} />
    </>
  )
}

/** 營火的位置（給人群） */
export function campFires(built: Built): [number, number][] {
  return built.parts.flames.filter((f) => f.x > 100 && f.s > 0.5).slice(0, 24).map((f) => [f.x, f.z])
}
