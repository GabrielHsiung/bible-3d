/**
 * J-4 第 2 章「五種祭」在 3D 世界裡的部分：
 * - 獻祭的一家人（父親以利押、母親米利暗、兒子約押）依目前步驟走到定點、做動作
 * - 四隻牲畜（燔祭公羊羔、平安祭的羊、贖罪祭母山羊、贖愆祭公綿羊）跟在父親身後，宰殺時不出現在畫面上
 * - 帳幕門口的亞倫（結尾為百姓祝福）
 * - 壇東北的小桌：素祭、祭司的分（蓋著細麻布）、銀子
 * - 壇上的血跡：燔祭／平安祭／贖愆祭灑在壇的周圍，贖罪祭抹在四角（只用暗紅色的痕跡表現）
 * - 結尾：一家人在營地同吃平安祭
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Person, STYLES, type Action } from '../components/Person'
import { peopleMaterials } from '../components/people/materials'
import { animateSheep, makeSheep, type SheepKind } from '../components/people/sheep'
import { coveredPortion, dutyMats, flourMound, frankincense, grainBowl, oilJug, pouch, silverPieces, smallTable } from '../components/people/duties'
import { FAST, storySince, useStory } from './engine'
import { TRAY_AT } from './chapter2'

type P2 = [number, number]
const since = storySince
const happened = (id: string) => since(id) >= 0

/* ---------------- 一家人的站位（肘）：依步驟 ---------------- */
interface Pose {
  at: P2
  look: P2
}
type Who = 'father' | 'mother' | 'son'
const GATE: Record<Who, Pose> = { father: { at: [46.6, 3.6], look: [40, 2] }, mother: { at: [47.6, 5.2], look: [40, 2] }, son: { at: [48.4, 4.2], look: [40, 2] } }
const NORTH_F: Pose = { at: [21.6, -7.7], look: [20, 0] }
const BACK_F: Pose = { at: [24.6, -8.8], look: [20, 0] }
const MOM: Pose = { at: [26.2, -8.6], look: [20, 0] }
const SON: Pose = { at: [27.1, -9.5], look: [20, 0] }
const STAGE: Record<string, Partial<Record<Who, Pose>>> = {
  opening: GATE,
  'b-meet': GATE,
  'b-hand': { father: NORTH_F, mother: MOM, son: SON },
  'b-blood': { father: BACK_F, mother: MOM, son: SON },
  'b-burn': { father: BACK_F, mother: MOM, son: SON },
  'g-take': { father: { at: [27.2, -9.2], look: [20, 0] }, mother: { at: [25.5, -7.6], look: [22, -4] }, son: SON },
  'g-burn': { father: { at: [27.2, -9.2], look: [20, 0] }, mother: MOM, son: SON },
  'p-hand': { father: NORTH_F, mother: MOM, son: SON },
  'p-fat': { father: BACK_F, mother: MOM, son: SON },
  'p-wave': { father: { at: [26.2, -5.3], look: [TRAY_AT[0], TRAY_AT[1]] }, mother: MOM, son: SON },
  's-hand': { father: NORTH_F, mother: MOM, son: SON },
  's-horns': { father: BACK_F, mother: MOM, son: SON },
  'a-pay': { father: { at: [23.4, -8.4], look: [22, -5] }, mother: MOM, son: SON },
  'a-ram': { father: BACK_F, mother: MOM, son: SON },
}
const BLESS: Record<Who, Pose> = { father: { at: [12, -3.2], look: [3, 0] }, mother: { at: [12.8, -4.6], look: [3, 0] }, son: { at: [11.6, -4.4], look: [3, 0] } }
/** 營地裡同吃平安祭的地方（肘） */
const MEAL: P2 = [60, 12]
const MEAL_POSE: Record<Who, Pose> = {
  father: { at: [MEAL[0] - 1.6, MEAL[1]], look: MEAL },
  mother: { at: [MEAL[0] + 1.5, MEAL[1] + 0.6], look: MEAL },
  son: { at: [MEAL[0], MEAL[1] + 1.7], look: MEAL },
}
const START: Record<Who, P2> = { father: [90, 9], mother: [91.6, 10.4], son: [92.4, 9.2] }

function stageId() {
  const s = useStory.getState()
  if (!s.chapter) return 'opening'
  if (s.step < 0) return 'opening'
  if (s.step >= s.chapter.steps.length) return 'a-ram'
  return s.chapter.steps[s.step].id
}

function poseOf(who: Who): Pose {
  if (happened('meal')) return MEAL_POSE[who]
  if (happened('bless')) return BLESS[who]
  return STAGE[stageId()]?.[who] ?? GATE[who]
}

/** 父親身後的牲畜（同一時間只有一隻） */
function currentAnimal(): SheepKind | 'ram' | null {
  const id = stageId()
  if (happened('bless')) return null
  if (!happened('cut1')) return 'awassi' // 燔祭：一歲的公羊羔
  if (id === 'p-hand' && !happened('cut3')) return 'cream' // 平安祭
  if (id === 's-hand' && !happened('cut4')) return 'goat' // 贖罪祭：母山羊
  if (id === 'a-pay') return 'ram' // 贖愆祭：公綿羊
  return null
}

function familyAction(who: Who, moving: boolean): Action {
  if (happened('meal')) return 'kneel'
  if (happened('bless')) return 'pray'
  if (moving) return who === 'father' && currentAnimal() ? 'lead' : 'walk'
  const id = stageId()
  if (who === 'father') {
    for (const h of ['hand1', 'hand3', 'hand4']) {
      const t = since(h)
      if (t >= 0 && t < 3.5) return 'bend' // 按手在牲畜頭上
      if (t >= 3.5 && t < 9) return 'pray' // 承認
    }
    if (id === 'p-wave' && !happened('wave')) return 'offer'
    if (id === 'a-pay' && !happened('pay')) return 'offer'
    if (id === 's-hand' || id === 'a-ram') return 'pray'
    return currentAnimal() ? 'lead' : 'idle'
  }
  if (who === 'mother' && id === 'g-take' && !happened('grainTake')) return 'offer'
  if (who === 'mother' && (id === 'b-burn' || id === 'g-burn')) return 'pray'
  return 'idle'
}

const STYLE = { father: STYLES.israelite1, mother: STYLES.woman, son: STYLES.child }
const SEED = { father: 501, mother: 503, son: 505 }

function FamilyMember({ who, C, reg }: { who: Who; C: number; reg: Map<Who, { x: number; z: number; yaw: number }> }) {
  const g = useRef<THREE.Group>(null)
  const speed = useRef(0)
  const act = useRef<Action>('idle')
  const held = useRef<THREE.Group>(null)
  const st = useRef<{ x: number; z: number; yaw: number; meal: boolean } | null>(null)
  useFrame((_, rawDt) => {
    // 測試加速（&fast=N）時一起加快，和過場同步
    const dt = Math.min(rawDt, 0.1) * FAST
    const pose = poseOf(who)
    const tx = pose.at[0] * C
    const tz = pose.at[1] * C
    if (!st.current) {
      const s0 = useStory.getState()
      const p = s0.step < 0 ? START[who] : pose.at
      st.current = { x: p[0] * C, z: p[1] * C, yaw: -Math.PI / 2, meal: false }
    }
    const s = st.current
    const meal = happened('meal')
    if (meal && !s.meal) {
      // 剪接到營地：直接換位置
      s.x = tx
      s.z = tz
    }
    s.meal = meal
    const dx = tx - s.x
    const dz = tz - s.z
    const d = Math.hypot(dx, dz)
    const moving = d > 0.08
    const v = moving ? Math.min(1.15, d * 2) : 0
    if (moving) {
      s.x += (dx / d) * v * dt
      s.z += (dz / d) * v * dt
    }
    const want = moving ? Math.atan2(dx, dz) : Math.atan2(pose.look[0] * C - s.x, pose.look[1] * C - s.z)
    let dy = want - s.yaw
    dy = Math.atan2(Math.sin(dy), Math.cos(dy))
    s.yaw += dy * Math.min(1, dt * 4)
    speed.current = v
    act.current = familyAction(who, moving && d > 0.3)
    if (g.current) {
      g.current.position.set(s.x, 0, s.z)
      g.current.rotation.y = s.yaw
    }
    if (held.current) held.current.visible = act.current === 'offer'
    reg.set(who, { x: s.x, z: s.z, yaw: s.yaw })
  })
  const m = dutyMats()
  return (
    <group ref={g}>
      <Person style={STYLE[who]} seed={SEED[who]} speedRef={speed} actionRef={act} detail="high" />
      {/* 捧在手上的東西：母親捧素祭、父親捧胸或銀子 */}
      <group ref={held} position={[0, 1.0, 0.4]} visible={false}>
        {who === 'mother' ? (
          <>
            <mesh geometry={grainBowl()} material={m.clay} castShadow />
            <mesh geometry={flourMound()} material={m.flour} />
            <mesh geometry={frankincense()} material={m.incense} />
          </>
        ) : (
          <FatherHeld />
        )}
      </group>
    </group>
  )
}

function FatherHeld() {
  const m = dutyMats()
  const a = useRef<THREE.Group>(null)
  const b = useRef<THREE.Group>(null)
  useFrame(() => {
    const pay = useStory.getState().chapter?.steps[useStory.getState().step]?.id === 'a-pay'
    if (a.current) a.current.visible = pay
    if (b.current) b.current.visible = !pay
  })
  return (
    <>
      <group ref={a}>
        <mesh geometry={pouch()} material={m.pouch} castShadow />
      </group>
      <group ref={b}>
        <mesh geometry={coveredPortion()} material={m.linen} castShadow />
      </group>
    </>
  )
}

/* ---------------- 牲畜 ---------------- */
function Animal({ kind, C, reg }: { kind: SheepKind | 'ram'; C: number; reg: Map<Who, { x: number; z: number; yaw: number }> }) {
  const s = useMemo(() => makeSheep(kind === 'ram' ? 'awassi' : kind, peopleMaterials().wool), [kind])
  const o = useRef({ x: 0, z: 0, yaw: 0, phase: 0, walk: 0, t: 0, init: false })
  const scale = kind === 'ram' ? 0.85 : kind === 'goat' ? 0.7 : 0.62
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1) * FAST
    const st = o.current
    st.t += dt
    const f = reg.get('father')
    s.group.visible = currentAnimal() === kind && !!f
    if (!s.group.visible || !f) {
      st.init = false
      return
    }
    // 在父親右前方（被牽著）
    const fx = Math.sin(f.yaw)
    const fz = Math.cos(f.yaw)
    const tx = f.x + fx * 0.75 - fz * 0.45
    const tz = f.z + fz * 0.75 + fx * 0.45
    if (!st.init) {
      st.x = tx
      st.z = tz
      st.yaw = f.yaw
      st.init = true
    }
    const dx = tx - st.x
    const dz = tz - st.z
    const d = Math.hypot(dx, dz)
    const v = Math.min(d * 2.4, 3)
    if (d > 0.04) {
      st.x += (dx / d) * v * dt
      st.z += (dz / d) * v * dt
    }
    const want = d > 0.2 ? Math.atan2(dx, dz) : f.yaw
    let dy = want - st.yaw
    dy = Math.atan2(Math.sin(dy), Math.cos(dy))
    st.yaw += dy * Math.min(1, dt * 4)
    const moving = d > 0.2 ? 1 : 0
    st.walk += (moving - st.walk) * Math.min(1, dt * 6)
    st.phase += dt * 9 * Math.max(0.3, Math.min(v, 1.4)) * moving
    s.group.position.set(st.x, 0, st.z)
    s.group.rotation.y = st.yaw
    animateSheep(s.bones, s.rest, st.phase, st.walk, moving ? 0 : 0.15, st.t)
  })
  void C
  return <primitive object={s.group} scale={scale} />
}

/* ---------------- 亞倫（帳幕門口；結尾祝福） ---------------- */
function Aaron({ C }: { C: number }) {
  const speed = useRef(0)
  const act = useRef<Action>('idle')
  useFrame(() => {
    const b = since('bless')
    act.current = b >= 0 && b < 60 && !happened('meal') ? 'bless' : 'idle'
  })
  return (
    <group position={[3.4 * C, 0, 0.6 * C]} rotation={[0, Math.PI / 2, 0]}>
      <Person style={STYLES.highPriest} seed={5} speedRef={speed} actionRef={act} detail="high" />
    </group>
  )
}

/* ---------------- 壇東北的小桌 ---------------- */
function TrayTable({ C }: { C: number }) {
  const m = dutyMats()
  const grain = useRef<THREE.Group>(null)
  const mound = useRef<THREE.Mesh>(null)
  const frank = useRef<THREE.Mesh>(null)
  const portion = useRef<THREE.Group>(null)
  const silver = useRef<THREE.Group>(null)
  useFrame(() => {
    if (grain.current) grain.current.visible = happened('grainTake')
    // 取走一把細麵、所有的乳香（利 2:2）
    if (mound.current) mound.current.scale.setScalar(happened('grain') ? 0.8 : 1)
    if (frank.current) frank.current.visible = !happened('grain')
    if (portion.current) portion.current.visible = happened('wave')
    if (silver.current) silver.current.visible = happened('pay')
  })
  return (
    <group position={[TRAY_AT[0] * C, 0, TRAY_AT[1] * C]} rotation={[0, 0.3, 0]}>
      <mesh geometry={smallTable()} material={m.wood} castShadow receiveShadow />
      <group position={[0, 0.745, 0]}>
        <group ref={grain} position={[-0.22, 0, 0]} visible={false}>
          <mesh geometry={grainBowl()} material={m.clay} castShadow />
          <mesh ref={mound} geometry={flourMound()} material={m.flour} />
          <mesh ref={frank} geometry={frankincense()} material={m.incense} />
          <mesh geometry={oilJug()} material={m.clay} position={[0.2, 0, 0.12]} scale={0.8} />
        </group>
        <group ref={portion} position={[0.2, 0, -0.04]} visible={false}>
          <mesh geometry={coveredPortion()} material={m.linen} castShadow />
        </group>
        <group ref={silver} position={[0.12, 0, 0.16]} visible={false}>
          <mesh geometry={pouch()} material={m.pouch} scale={0.8} castShadow />
          <mesh geometry={silverPieces()} material={m.silver} />
        </group>
      </group>
    </group>
  )
}

/* ---------------- 壇上的血跡（暗紅色、不寫實） ---------------- */
function stainTexture(seed: number) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const g = cv.getContext('2d')!
  let r = seed
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 26; i++) {
    const x = 10 + rnd() * 108
    const y = 20 + rnd() * 60
    const rad = 3 + rnd() * 9
    const grd = g.createRadialGradient(x, y, 0, x, y, rad)
    grd.addColorStop(0, 'rgba(255,255,255,0.9)')
    grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd
    g.beginPath()
    g.ellipse(x, y, rad, rad * (1 + rnd() * 1.5), 0, 0, Math.PI * 2)
    g.fill()
    // 往下流的細痕
    if (rnd() < 0.4) {
      g.fillStyle = 'rgba(255,255,255,0.5)'
      g.fillRect(x - 1, y, 2, 10 + rnd() * 25)
    }
  }
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function AltarMarks({ C }: { C: number }) {
  const around = useRef<THREE.Group>(null)
  const horns = useRef<THREE.Group>(null)
  const mats = useMemo(() => {
    const mk = (seed: number) => new THREE.MeshStandardMaterial({ color: '#741810', roughness: 0.4, transparent: true, alphaMap: stainTexture(seed), depthWrite: false, side: THREE.DoubleSide })
    return { side: [mk(11), mk(23), mk(37), mk(41)], horn: new THREE.MeshStandardMaterial({ color: '#5a0f0a', roughness: 0.4 }) }
  }, [])
  useFrame(() => {
    const a = ['blood1', 'cut3', 'guilt'].some(happened)
    if (around.current) around.current.visible = a
    if (horns.current) horns.current.visible = happened('horns')
  })
  const W = 5
  const H = 3
  const off = W / 2 + 0.04
  return (
    <group position={[20 * C, 0, 0]} scale={C}>
      <group ref={around} visible={false}>
        {[0, 1, 2, 3].map((i) => {
          const a = (i * Math.PI) / 2
          return (
            <mesh key={i} material={mats.side[i]} position={[Math.sin(a) * off, 2.2, Math.cos(a) * off]} rotation={[0, a, 0]} renderOrder={3}>
              <planeGeometry args={[W * 0.8, 1.1]} />
            </mesh>
          )
        })}
      </group>
      <group ref={horns} visible={false}>
        {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => (
          <mesh key={i} material={mats.horn} position={[(sx * (W - 0.46)) / 2, H + 0.1, (sz * (W - 0.46)) / 2]}>
            <cylinderGeometry args={[0.275, 0.275, 0.1, 14]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/* ---------------- 營地：同吃平安祭 ---------------- */
function Meal({ C }: { C: number }) {
  const g = useRef<THREE.Group>(null)
  const m = dutyMats()
  useFrame(() => {
    if (g.current) g.current.visible = happened('meal')
  })
  return (
    <group ref={g} position={[MEAL[0] * C, 0, MEAL[1] * C]} visible={false}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <circleGeometry args={[0.9, 24]} />
        <meshStandardMaterial color="#7a3a2a" roughness={1} />
      </mesh>
      <mesh geometry={grainBowl()} material={m.clay} position={[0, 0.01, 0]} scale={1.3} />
      <mesh geometry={coveredPortion()} material={m.bread} position={[0, 0.06, 0]} scale={0.7} />
      <mesh geometry={oilJug()} material={m.clay} position={[0.4, 0.01, -0.2]} scale={1.4} />
    </group>
  )
}

export function Chapter2World({ C }: { C: number }) {
  const reg = useMemo(() => new Map<Who, { x: number; z: number; yaw: number }>(), [])
  // 每次開始章節都重新放好一家人
  const runKey = useStory((s) => (s.step < 0 ? 'start' : 'run'))
  return (
    <group key={runKey}>
      <FamilyMember who="father" C={C} reg={reg} />
      <FamilyMember who="mother" C={C} reg={reg} />
      <FamilyMember who="son" C={C} reg={reg} />
      <Animal kind="awassi" C={C} reg={reg} />
      <Animal kind="cream" C={C} reg={reg} />
      <Animal kind="goat" C={C} reg={reg} />
      <Animal kind="ram" C={C} reg={reg} />
      <Aaron C={C} />
      <TrayTable C={C} />
      <AltarMarks C={C} />
      <Meal C={C} />
    </group>
  )
}
