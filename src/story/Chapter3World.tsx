/**
 * J-6 第 3 章「榮光與贖罪日」在 3D 世界裡的部分：
 * - 玩家的外觀換成大祭司亞倫：華美的衣服 →（贖罪日）細麻聖衣 → 華美的衣服；拿著香爐時手上有火炭與香煙
 * - 過場用的亞倫替身（近景：胸牌、以弗得、鈴鐺石榴；細麻聖衣；幔子內；按手在活山羊頭上）
 * - 摩西、營地的百姓（仰望雲柱、拔營、贖罪日刻苦己心）
 * - 雲彩遮蓋會幕、榮光充滿帳幕、夜間雲中有火、雲彩收上去
 * - 兩隻公山羊、鬮、送羊的人；活羊被帶往曠野
 * - 幔子內：打開幔子的碰撞（Tent 的 useVeilPass）、室內鏡頭、香的煙雲、彈血七次的光點（不畫血）
 * - 壇的四角在潔淨時亮一下
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { createPortal, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { input, view } from '../store'
import { Person, STYLES, type Action } from '../components/Person'
import { peopleMaterials } from '../components/people/materials'
import { animateSheep, makeSheep } from '../components/people/sheep'
import { FireLight, Flames, Smoke } from '../components/sacred/Flame'
import { useVeilPass } from '../components/structure/Tent'
import { FAST, currentStep, storySince, useStory } from './engine'
import { AZAZEL_WAIT, GOAT_A, GOAT_L, LOTS_AT } from './chapter3'

type P2 = [number, number]
const since = storySince
const happened = (id: string) => since(id) >= 0
const stepId = () => currentStep()?.id ?? null
const cineAt = () => {
  const s = useStory.getState()
  return s.phase === 'cine' && s.cine ? { id: s.cine.id, shot: s.shot } : null
}
/** 贖罪日當天（下半）：從細麻衣到換回華美的衣服之間穿細麻 */
const wearingLinen = () => happened('linen') && !happened('glory2')
const partB = () => happened('partB')

/* ---------------- 香爐 ---------------- */
let censerGeo: { pan: THREE.BufferGeometry; handle: THREE.BufferGeometry; coals: THREE.BufferGeometry } | null = null
function censerParts() {
  if (censerGeo) return censerGeo
  const prof = [new THREE.Vector2(0, 0), new THREE.Vector2(0.03, 0), new THREE.Vector2(0.075, 0.012), new THREE.Vector2(0.09, 0.04), new THREE.Vector2(0.085, 0.045)]
  const pan = new THREE.LatheGeometry(prof, 20)
  const handle = new THREE.BoxGeometry(0.02, 0.012, 0.22).translate(0, 0.03, -0.18)
  const coals = new THREE.SphereGeometry(0.075, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1).translate(0, 0.03, 0)
  censerGeo = { pan, handle, coals }
  return censerGeo
}
const censerMats = {
  gold: new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 1, roughness: 0.3 }),
  coals: new THREE.MeshStandardMaterial({ color: '#2a1008', emissive: '#ff5a14', emissiveIntensity: 2.2, roughness: 0.9 }),
}

function Censer({ smoke = true }: { smoke?: boolean }) {
  const g = censerParts()
  return (
    <group>
      <mesh geometry={g.pan} material={censerMats.gold} castShadow />
      <mesh geometry={g.handle} material={censerMats.gold} />
      <mesh geometry={g.coals} material={censerMats.coals} />
      {smoke && <Smoke count={14} spread={0.03} height={0.9} size={0.16} speed={0.06} swirl={0.4} opacity={0.18} color="#efe8de" warm="#d9c4a6" position={[0, 0.06, 0]} />}
      <pointLight color="#ff8a3a" intensity={0.5} distance={1.6} decay={2} position={[0, 0.12, 0]} />
    </group>
  )
}
const carryingCenser = () => happened('censer') && !happened('sprinkle')

/* ---------------- 玩家外觀：大祭司亞倫 ---------------- */
/** 找到 Player 的外觀群組（位置跟著 input.player、往下 0.8 公尺） */
function findPlayerVisual(scene: THREE.Scene): THREE.Group | null {
  let found: THREE.Group | null = null
  const p = input.player
  scene.traverse((o) => {
    if (found || !(o instanceof THREE.Group)) return
    if (Math.abs(o.position.x - p.x) < 0.02 && Math.abs(o.position.z - p.z) < 0.02 && Math.abs(o.position.y - (p.y - 0.8)) < 0.05 && o.children.length > 0) found = o
  })
  return found
}

/** 過場替身出現時，玩家本身就藏起來 */
const stageVisible = { on: false }

function PlayerOutfit() {
  const scene = useThree((s) => s.scene)
  const [vis, setVis] = useState<THREE.Group | null>(null)
  const orig = useRef<THREE.Object3D[]>([])
  const speed = useRef(0)
  const last = useRef({ x: 0, z: 0, init: false })
  const glory = useRef<THREE.Group>(null)
  const linen = useRef<THREE.Group>(null)
  const censer = useRef<THREE.Group>(null)
  const act = useRef<Action>('idle')
  useFrame((_, dt) => {
    if (!vis) {
      const f = findPlayerVisual(scene)
      if (f) {
        orig.current = [...f.children]
        orig.current.forEach((c) => (c.visible = false))
        setVis(f)
      }
      return
    }
    const p = input.player
    const l = last.current
    if (l.init && dt > 0) {
      const v = Math.hypot(p.x - l.x, p.z - l.z) / dt
      speed.current += (Math.min(v, 6) - speed.current) * Math.min(1, dt * 10)
    }
    l.x = p.x
    l.z = p.z
    l.init = true
    const lin = wearingLinen()
    const hide = stageVisible.on
    if (glory.current) glory.current.visible = !lin && !hide
    if (linen.current) linen.current.visible = lin && !hide
    if (censer.current) censer.current.visible = carryingCenser() && !hide
    const id = stepId()
    const s = useStory.getState()
    act.current = speed.current > 0.3 ? 'walk' : s.holding && (id === 'd-sprinkle' || id === 'd-altar') ? 'reach' : s.holding && (id === 'd-wash' || id === 'a-wash' || id === 'd-change') ? 'wash' : 'idle'
  })
  useEffect(
    () => () => {
      orig.current.forEach((c) => (c.visible = true))
    },
    [],
  )
  if (!vis) return null
  return createPortal(
    <>
      <group ref={glory}>
        <Person style={STYLES.highPriest} seed={5} speedRef={speed} actionRef={act} detail="high" />
      </group>
      <group ref={linen} visible={false}>
        <Person style={STYLES.highPriestLinen} seed={5} speedRef={speed} actionRef={act} detail="high" />
      </group>
      <group ref={censer} position={[0.26, 0.98, 0.3]} visible={false}>
        <Censer />
      </group>
    </>,
    vis,
  )
}

/* ---------------- 過場替身 ---------------- */
interface StagePose {
  at: P2
  yaw: number
  linen: boolean
  act: Action
  censer?: boolean
}
function stagePose(): StagePose | null {
  const c = cineAt()
  if (!c) return null
  if (c.id === 'opening' && c.shot >= 2) return { at: [12, -4], yaw: Math.PI / 2, linen: false, act: 'idle' }
  if (c.id === 'linen') return { at: [11, -3.5], yaw: Math.PI / 2, linen: true, act: 'idle' }
  if (c.id === 'holy') return { at: [-22.0, -1.6], yaw: -Math.PI / 2 - 0.5, linen: true, act: 'offer', censer: true }
  if (c.id === 'azazel' && c.shot === 0) return { at: [32.6, 3.5], yaw: Math.atan2(AZAZEL_WAIT[0] - 32.6, AZAZEL_WAIT[1] - 3.5), linen: true, act: 'bend' }
  return null
}

function StageAaron({ C }: { C: number }) {
  const root = useRef<THREE.Group>(null)
  const glory = useRef<THREE.Group>(null)
  const linen = useRef<THREE.Group>(null)
  const censer = useRef<THREE.Group>(null)
  const speed = useRef(0)
  const act = useRef<Action>('idle')
  useFrame(() => {
    const p = stagePose()
    stageVisible.on = !!p
    if (!root.current) return
    root.current.visible = !!p
    if (!p) return
    root.current.position.set(p.at[0] * C, 0, p.at[1] * C)
    root.current.rotation.y = p.yaw
    act.current = p.act
    if (glory.current) glory.current.visible = !p.linen
    if (linen.current) linen.current.visible = p.linen
    if (censer.current) censer.current.visible = !!p.censer
  })
  useEffect(() => () => void (stageVisible.on = false), [])
  return (
    <group ref={root} visible={false}>
      <group ref={glory}>
        <Person style={STYLES.highPriest} seed={5} speedRef={speed} actionRef={act} detail="high" />
      </group>
      <group ref={linen}>
        <Person style={STYLES.highPriestLinen} seed={5} speedRef={speed} actionRef={act} detail="high" />
      </group>
      <group ref={censer} position={[0.05, 1.0, 0.42]}>
        <Censer />
      </group>
    </group>
  )
}

/* ---------------- 走動的人物（共用） ---------------- */
interface Pose {
  at: P2
  look: P2
  act: Action
  hidden?: boolean
}
function Walker({ C, style, seed, pose, speedMax = 1.15, detail = 'high' }: { C: number; style: (typeof STYLES)[keyof typeof STYLES]; seed: number; pose: () => Pose; speedMax?: number; detail?: 'high' | 'low' | 'auto' }) {
  const g = useRef<THREE.Group>(null)
  const speed = useRef(0)
  const act = useRef<Action>('idle')
  const st = useRef<{ x: number; z: number; yaw: number } | null>(null)
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1) * FAST
    const p = pose()
    if (!g.current) return
    g.current.visible = !p.hidden
    if (p.hidden) return
    const tx = p.at[0] * C
    const tz = p.at[1] * C
    if (!st.current) st.current = { x: tx, z: tz, yaw: 0 }
    const s = st.current
    let dx = tx - s.x
    let dz = tz - s.z
    let d = Math.hypot(dx, dz)
    // 剪接：太遠就直接換位置
    if (d > 9) {
      s.x = tx
      s.z = tz
      dx = dz = d = 0
    }
    const moving = d > 0.08
    const v = moving ? Math.min(speedMax, d * 2) : 0
    if (moving) {
      s.x += (dx / d) * v * dt
      s.z += (dz / d) * v * dt
    }
    const want = moving ? Math.atan2(dx, dz) : Math.atan2(p.look[0] * C - s.x, p.look[1] * C - s.z)
    let dy = want - s.yaw
    dy = Math.atan2(Math.sin(dy), Math.cos(dy))
    s.yaw += dy * Math.min(1, dt * 4)
    speed.current = v
    act.current = moving && d > 0.3 ? (p.act === 'staff' ? 'staff' : 'walk') : p.act
    g.current.position.set(s.x, 0, s.z)
    g.current.rotation.y = s.yaw
  })
  return (
    <group ref={g}>
      <Person style={style} seed={seed} speedRef={speed} actionRef={act} detail={detail} />
    </group>
  )
}

/* ---------------- 摩西 ---------------- */
function mosesPose(): Pose {
  const c = cineAt()
  const id = stepId()
  if (partB()) return { at: [0, 0], look: [0, 0], act: 'idle', hidden: true }
  if (c?.id === 'opening') return c.shot <= 1 ? { at: [-16, -2.6], look: [-18, 0], act: 'reach' } : { at: [24.5, -3.5], look: [20, 0], act: 'idle' }
  if (c?.id === 'glory') return c.shot === 0 ? { at: [3.4, -2.6], look: [0, 0], act: 'pray' } : { at: [8.6, -3.2], look: [0, 0], act: 'pray' }
  if (c?.id === 'night' || id === 'a-camp' || happened('glory')) return { at: [55.5, 12.5], look: [0, 0], act: happened('cloud') && !happened('dawn') ? 'pray' : 'staff' }
  if (id === 'a-altar') return { at: [24.5, -3.5], look: [20, 0], act: happened('aAltar') ? 'offer' : 'talk' }
  if (id === 'a-wash') return { at: [8, -3], look: [8, 0], act: 'wash' }
  return { at: [3.4, -2.6], look: [12, 2], act: 'talk' }
}

/* ---------------- 營地的百姓 ---------------- */
const CROWD: { at: P2; style: keyof typeof STYLES; seed: number }[] = [
  { at: [54, 8.5], style: 'israelite1', seed: 701 },
  { at: [56, 10.8], style: 'woman', seed: 703 },
  { at: [58.5, 7.4], style: 'israelite3', seed: 705 },
  { at: [60, 11.6], style: 'child', seed: 707 },
  { at: [61.5, 9.2], style: 'elder', seed: 709 },
  { at: [54.5, -8.4], style: 'israelite2', seed: 711 },
  { at: [57, -10.6], style: 'woman2', seed: 713 },
  { at: [59.5, -7.8], style: 'israelite1', seed: 715 },
  { at: [62, -10], style: 'girl', seed: 717 },
]
function crowdPose(i: number): Pose {
  const home = CROWD[i].at
  const look: P2 = [0, 0]
  // 拔營：往東走
  if (happened('dawn') && !partB()) {
    const t = since('dawn')
    return { at: [home[0] + Math.min(60, t * 1.4), home[1] + (home[1] > 0 ? 4 : -4)], look: [200, home[1]], act: 'staff' }
  }
  if (happened('cloud') || partB()) return { at: home, look, act: CROWD[i].style === 'child' || CROWD[i].style === 'girl' ? 'idle' : 'pray' }
  return { at: home, look, act: i % 3 === 0 ? 'talk' : 'idle' }
}

/* ---------------- 兩隻公山羊、鬮、送羊的人 ---------------- */
const MAN_PATH: P2[] = [[35.4, 5.4], [50, 1.6], [270, 32]]
function manAt(C: number): { p: P2; moving: boolean } {
  const t = since('azazel')
  if (t < 0) return { p: MAN_PATH[0], moving: false }
  let d = Math.max(0, t - 2) * (1.5 / C)
  for (let i = 0; i < MAN_PATH.length - 1; i++) {
    const a = MAN_PATH[i]
    const b = MAN_PATH[i + 1]
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (d <= L) return { p: [a[0] + ((b[0] - a[0]) * d) / L, a[1] + ((b[1] - a[1]) * d) / L], moving: t > 2 }
    d -= L
  }
  return { p: MAN_PATH[MAN_PATH.length - 1], moving: false }
}

function manPose(C: number): Pose {
  if (!partB() || since('azazel') > 120) return { at: [0, 0], look: [0, 0], act: 'idle', hidden: true }
  const m = manAt(C)
  return { at: m.p, look: AZAZEL_WAIT, act: m.moving ? 'lead' : 'idle' }
}

function tagTexture(text: string, gold: boolean) {
  const cv = document.createElement('canvas')
  cv.width = 256
  cv.height = 80
  const g = cv.getContext('2d')!
  g.fillStyle = gold ? 'rgba(60,40,10,0.82)' : 'rgba(30,30,34,0.82)'
  g.beginPath()
  g.roundRect(4, 4, 248, 72, 14)
  g.fill()
  g.strokeStyle = gold ? '#e8c060' : '#c9c2b4'
  g.lineWidth = 3
  g.stroke()
  g.fillStyle = gold ? '#ffe7a8' : '#efe9dc'
  g.font = 'bold 34px "Noto Serif TC", "Songti TC", serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, 128, 42)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function Goat({ C, who }: { C: number; who: 'lord' | 'azazel' }) {
  const s = useMemo(() => makeSheep('goat', peopleMaterials().wool), [])
  const tag = useMemo(() => new THREE.SpriteMaterial({ map: tagTexture(who === 'lord' ? '歸耶和華' : '歸阿撒瀉勒', who === 'lord'), depthWrite: false, toneMapped: false }), [who])
  const sprite = useRef<THREE.Sprite>(null)
  const o = useRef({ x: 0, z: 0, yaw: 0, phase: 0, walk: 0, t: 0, init: false })
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1) * FAST
    const st = o.current
    st.t += dt
    let visible = partB()
    let tx: number
    let tz: number
    let lookYaw = -Math.PI / 2
    if (who === 'lord') {
      visible &&= !happened('sprinkle')
      tx = GOAT_L[0] * C
      tz = GOAT_L[1] * C
    } else {
      visible &&= since('azazel') < 120
      if (happened('azazel')) {
        // 跟在送羊的人右前方
        const m = manAt(C)
        const n = MAN_PATH[Math.min(2, m.p[0] < 50 ? 1 : 2)]
        const dir = Math.atan2(n[0] - m.p[0], n[1] - m.p[1])
        tx = m.p[0] * C + Math.sin(dir) * 0.8 + Math.cos(dir) * 0.45
        tz = m.p[1] * C + Math.cos(dir) * 0.8 - Math.sin(dir) * 0.45
        lookYaw = dir
      } else if (happened('lots') && since('lots') > 6) {
        tx = AZAZEL_WAIT[0] * C
        tz = AZAZEL_WAIT[1] * C
        lookYaw = Math.PI * 0.75
      } else {
        tx = GOAT_A[0] * C
        tz = GOAT_A[1] * C
      }
    }
    s.group.visible = visible
    if (sprite.current) {
      const tagOn = happened('lots') && (who === 'lord' ? true : since('azazel') < 8)
      sprite.current.visible = visible && tagOn
    }
    if (!visible) {
      st.init = false
      return
    }
    if (!st.init) {
      st.x = tx
      st.z = tz
      st.yaw = lookYaw
      st.init = true
    }
    const dx = tx - st.x
    const dz = tz - st.z
    let d = Math.hypot(dx, dz)
    if (d > 6) {
      st.x = tx
      st.z = tz
      d = 0
    }
    const v = Math.min(d * 2.4, 2.4)
    if (d > 0.04) {
      st.x += (dx / d) * v * dt
      st.z += (dz / d) * v * dt
    }
    const want = d > 0.2 ? Math.atan2(dx, dz) : lookYaw
    let dy = want - st.yaw
    dy = Math.atan2(Math.sin(dy), Math.cos(dy))
    st.yaw += dy * Math.min(1, dt * 4)
    const moving = d > 0.2 ? 1 : 0
    st.walk += (moving - st.walk) * Math.min(1, dt * 6)
    st.phase += dt * 9 * Math.max(0.3, Math.min(v, 1.4)) * moving
    s.group.position.set(st.x, 0, st.z)
    s.group.rotation.y = st.yaw
    animateSheep(s.bones, s.rest, st.phase, st.walk, moving ? 0 : 0.2, st.t)
  })
  return (
    <>
      <primitive object={s.group} scale={0.7} />
      <sprite ref={sprite} material={tag} scale={[0.8, 0.25, 1]} visible={false} position={[(who === 'lord' ? GOAT_L : GOAT_A)[0] * C, 1.25, (who === 'lord' ? GOAT_L : GOAT_A)[1] * C]} />
      <TagFollow C={C} sprite={sprite} target={s.group} />
    </>
  )
}
/** 鬮的標籤跟著羊 */
function TagFollow({ sprite, target }: { C: number; sprite: RefObject<THREE.Sprite | null>; target: THREE.Object3D }) {
  useFrame(() => {
    if (sprite.current) sprite.current.position.set(target.position.x, 1.0, target.position.z)
  })
  return null
}

function LotsUrn({ C }: { C: number }) {
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    if (g.current) g.current.visible = partB() && !happened('censer')
  })
  return (
    <group ref={g} position={[LOTS_AT[0] * C, 0, LOTS_AT[1] * C]} visible={false}>
      {/* 放鬮的木箱（形狀是推測） */}
      <mesh position={[0, 0.4, 0]} castShadow>
        <boxGeometry args={[0.36, 0.8, 0.3]} />
        <meshStandardMaterial color="#6a4a2c" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.83, 0]}>
        <boxGeometry args={[0.3, 0.06, 0.24]} />
        <meshStandardMaterial color="#d9a441" metalness={1} roughness={0.35} />
      </mesh>
    </group>
  )
}

/* ---------------- 雲彩、榮光、火柱 ---------------- */
const TENT_X = -15

function Cloud({ C }: { C: number }) {
  const g = useRef<THREE.Group>(null)
  const [stage, setStage] = useState(0)
  useFrame(() => {
    const on = happened('cloud')
    const want = !on ? 0 : 1
    if (want !== stage) setStage(want)
    if (!g.current) return
    let y = 0
    let s = 1
    const t = since('cloud')
    if (t >= 0 && t < 6) s = 0.3 + (t / 6) * 0.7
    // 雲彩收上去（拔營），到了贖罪日又停在會幕上
    const lift = since('dawn')
    if (lift >= 0 && !partB()) y = Math.min(60, lift * 2.4)
    g.current.position.y = y
    g.current.scale.setScalar(s)
  })
  if (!stage) return null
  return (
    <group position={[TENT_X * C, 0, 0]} scale={C}>
      <group ref={g}>
        {/* 停在帳幕上的雲 */}
        <Smoke count={64} spread={11} height={5} size={20} speed={0.012} swirl={0.3} opacity={0.75} color="#f6f3ee" warm="#e8dcc8" position={[0, 10, 0]} />
        {/* 雲柱 */}
        <Smoke count={56} spread={4} height={90} size={16} speed={0.02} swirl={0.25} opacity={0.6} color="#f3f0ea" warm="#ddd2c2" position={[0, 13, 0]} />
      </group>
    </group>
  )
}

const PILLAR = Array.from({ length: 12 }, (_, i) => ({ p: [Math.sin(i * 2.1) * 1.2, 9 + i * 6, Math.cos(i * 1.7) * 1.2] as [number, number, number], w: 11 - i * 0.3, h: 14 }))

/** 夜色由 DOM 疊一層深藍（Chapter3HUD 的 .at-night）；這裡把火柱在螢幕上的位置寫進 CSS 變數，讓那一條不被壓暗 */
function NightMask({ C }: { C: number }) {
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera }) => {
    // 用百分比（介面可能有縮放）
    camera.updateMatrixWorld()
    v.set(TENT_X * C, 30 * C, 0).project(camera)
    document.documentElement.style.setProperty('--at-px', `${(((v.x + 1) / 2) * 100).toFixed(2)}%`)
  })
  return null
}

function FirePillar({ C }: { C: number }) {
  const [on, setOn] = useState(false)
  useFrame(() => {
    const v = happened('night') && !happened('dawn')
    if (v !== on) setOn(v)
  })
  if (!on) return null
  return (
    <>
    <NightMask C={C} />
    <group position={[TENT_X * C, 0, 0]} scale={C}>
      <Flames items={PILLAR} turbulence={1.4} intensity={1.8} seed={77} />
      <FireLight position={[0, 20, 0]} color="#ff9a48" intensity={60} distance={160} decay={1.2} />
    </group>
    </>
  )
}

function gradientTex() {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const g = cv.getContext('2d')!
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grd.addColorStop(0, 'rgba(255,250,232,1)')
  grd.addColorStop(0.4, 'rgba(255,236,190,0.55)')
  grd.addColorStop(1, 'rgba(255,230,180,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** 榮光充滿帳幕：帳幕裡極亮的暖白光，從門口透出來 */
function Glory({ C }: { C: number }) {
  const lights = useRef<THREE.Group>(null)
  const door = useRef<THREE.Mesh>(null)
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: gradientTex(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, color: new THREE.Color(2.2, 2, 1.7) }), [])
  const [smoke, setSmoke] = useState(false)
  useFrame(() => {
    const t = since('glory')
    const on = t >= 0 && !happened('night')
    const k = on ? Math.min(1, t / 3) : 0
    if (lights.current) {
      lights.current.visible = k > 0.01
      lights.current.children.forEach((l) => ((l as THREE.PointLight).intensity = k * 26))
    }
    mat.opacity = k * 0.85
    if (door.current) door.current.visible = k > 0.01
    if (on !== smoke) setSmoke(on)
  })
  return (
    <group>
      <group ref={lights} visible={false}>
        <pointLight position={[-4 * C, 2.2, 0]} color="#fff2cc" intensity={0} distance={16} decay={1.3} />
        <pointLight position={[-12 * C, 2.2, 0]} color="#fff2cc" intensity={0} distance={16} decay={1.3} />
        <pointLight position={[3 * C, 2, 0]} color="#fff0c8" intensity={0} distance={12} decay={1.5} />
      </group>
      <mesh ref={door} material={mat} position={[0.6 * C, 2.2, 0]} rotation={[0, Math.PI / 2, 0]} visible={false} userData={{ noPathTrace: true }}>
        <planeGeometry args={[14 * C, 9 * C]} />
      </mesh>
      {smoke && (
        <group position={[-10 * C, 0, 0]} scale={C}>
          <Smoke count={40} spread={4} height={9} size={4} speed={0.03} swirl={0.3} opacity={0.4} color="#fff6dc" warm="#ffd88a" position={[0, 1, 0]} />
        </group>
      )}
    </group>
  )
}

/* ---------------- 幔子內 ---------------- */
const HOLY_STEPS = new Set(['d-enter', 'd-sprinkle', 'd-altar'])

/** 室內鏡頭：在至聖所裡時，從東北角看著亞倫和法櫃（只在需要時掛上，所以排在 Player 之後覆寫相機） */
function HolyCam({ C }: { C: number }) {
  const { camera } = useThree()
  const look = useMemo(() => new THREE.Vector3(), [])
  const init = useRef(false)
  useFrame((_, dt) => {
    const want = new THREE.Vector3(-20.9 * C, 2.2, 2.5 * C)
    const lx = (input.player.x + -25 * C) / 2
    const target = new THREE.Vector3(lx, 0.95, input.player.z * 0.5)
    if (!init.current) {
      camera.position.copy(want)
      look.copy(target)
      init.current = true
    }
    camera.position.lerp(want, Math.min(1, dt * 4))
    look.lerp(target, Math.min(1, dt * 4))
    camera.lookAt(look)
    view.focus.x = look.x
    view.focus.y = look.y
    view.focus.z = look.z
  })
  return null
}

function Holy({ C }: { C: number }) {
  const [smoke, setSmoke] = useState(false)
  const [cam, setCam] = useState(false)
  const dots = useRef<THREE.Group>(null)
  const dotMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 1.0), transparent: true, opacity: 0, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending }), [])
  useFrame(() => {
    const s = useStory.getState()
    const id = stepId()
    // 幔子的碰撞：只有進幔子內的這幾步打開
    const open = (s.phase === 'play' || s.phase === 'between' || s.phase === 'cine') && !!id && HOLY_STEPS.has(id)
    if (useVeilPass.getState().open !== open) useVeilPass.setState({ open })
    const inside = s.phase === 'play' && !!id && HOLY_STEPS.has(id) && input.player.x / C < -20.3
    if (inside !== cam) setCam(inside)
    const sm = happened('holy') && !happened('glory2')
    if (sm !== smoke) setSmoke(sm)
    // 彈血七次：只用光點表示
    let n = 0
    let a = 0
    if (id === 'd-sprinkle' && s.phase === 'play') {
      n = Math.floor(s.prog * 7 + 0.001)
      a = 1
    } else if (happened('sprinkle')) {
      n = 7
      a = Math.max(0, 1 - since('sprinkle') / 25)
    }
    dotMat.opacity = a * 0.9
    if (dots.current) dots.current.children.forEach((d, i) => (d.visible = i < n && a > 0.01))
  })
  useEffect(() => () => useVeilPass.setState({ open: false }), [])
  return (
    <>
      {cam && <HolyCam C={C} />}
      <group position={[-25 * C, 0, 0]} scale={C}>
        {smoke && (
          <>
            <Smoke count={60} spread={2.6} height={7} size={2.4} speed={0.025} swirl={0.35} opacity={0.2} color="#ebe4d8" warm="#d8c2a0" position={[0, 1.6, 0]} />
            <pointLight position={[0, 3.4, 0]} color="#ffd890" intensity={1.6} distance={6} decay={1.6} />
          </>
        )}
        {/* 施恩座東面與前面的七個光點 */}
        <group ref={dots}>
          {Array.from({ length: 7 }, (_, i) => (
            <mesh key={i} material={dotMat} position={[1.15 + (i % 2) * 0.12, 1.55 + Math.sin(i * 1.3) * 0.08, (i - 3) * 0.32]} visible={false} userData={{ noPathTrace: true }}>
              <sphereGeometry args={[0.07, 10, 8]} />
            </mesh>
          ))}
        </group>
      </group>
    </>
  )
}

/** 潔淨祭壇：四角亮一下（不畫血） */
function AltarHorns({ C }: { C: number }) {
  const g = useRef<THREE.Group>(null)
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 0.9), transparent: true, opacity: 0, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending }), [])
  useFrame(() => {
    const t = since('altarClean')
    const k = t < 0 ? 0 : t < 1 ? t : Math.max(0, 1 - (t - 1) / 10)
    mat.opacity = k * 0.7
    if (g.current) g.current.visible = k > 0.01
  })
  const W = 5
  return (
    <group ref={g} position={[20 * C, 0, 0]} scale={C} visible={false}>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => (
        <mesh key={i} material={mat} position={[(sx * (W - 0.46)) / 2, 3.15, (sz * (W - 0.46)) / 2]} userData={{ noPathTrace: true }}>
          <sphereGeometry args={[0.45, 12, 10]} />
        </mesh>
      ))}
    </group>
  )
}

/* ---------------- 掛載 ---------------- */
export function Chapter3World({ C }: { C: number }) {
  const runKey = useStory((s) => (s.step < 0 ? 'start' : 'run'))
  return (
    <group key={runKey}>
      <PlayerOutfit />
      <StageAaron C={C} />
      <Walker C={C} style={STYLES.elder} seed={9} pose={mosesPose} />
      {CROWD.map((p, i) => (
        <Walker key={i} C={C} style={STYLES[p.style]} seed={p.seed} pose={() => crowdPose(i)} detail="auto" />
      ))}
      <Walker C={C} style={STYLES.israelite2} seed={721} pose={() => manPose(C)} speedMax={1.6} detail="auto" />
      <Goat C={C} who="lord" />
      <Goat C={C} who="azazel" />
      <LotsUrn C={C} />
      <Cloud C={C} />
      <FirePillar C={C} />
      <Glory C={C} />
      <Holy C={C} />
      <AltarHorns C={C} />
    </group>
  )
}
