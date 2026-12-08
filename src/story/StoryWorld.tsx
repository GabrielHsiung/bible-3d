/**
 * 故事系統在 3D 世界裡的部分（掛在 <Canvas> 裡）：
 * - StoryDriver：每幀推進任務與過場
 * - CineCam：過場運鏡（只在過場中掛上，所以它的 useFrame 排在 Player 之後，覆寫相機）
 * - Nudge：步驟完成時相機輕推
 * - Marker：目標的地面光圈＋光柱＋浮動箭頭
 * - 第 1 章的人物與特效：牽羊羔的以色列人、跟著祭司的羊羔、燔祭的火焰與煙柱、燈臺、香煙
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { input, view } from '../store'
import { Person, STYLES, type Action } from '../components/Person'
import { peopleMaterials } from '../components/people/materials'
import { animateSheep, makeSheep } from '../components/people/sheep'
import { FireLight, Flames, Smoke, Embers } from '../components/sacred/Flame'
import { clock, currentStep, storySince, shotProgress, storyTick, useStory } from './engine'
import { Chapter2World } from './Chapter2World'
import { Chapter3World } from './Chapter3World'
import type { Shot } from './types'

const ease = (t: number) => t * t * (3 - 2 * t)

function StoryDriver({ C }: { C: number }) {
  useFrame((_, dt) => storyTick(dt, input.player.x / C, input.player.z / C))
  return null
}

/* ---------------- 過場運鏡 ---------------- */
function shotCurves(sh: Shot, C: number) {
  const P = (p: [number, number, number]) => new THREE.Vector3(p[0] * C, p[1], p[2] * C)
  const pos = sh.keys.map((k) => P(k.pos))
  const look = sh.keys.map((k) => P(k.look))
  const mk = (pts: THREE.Vector3[]) => (pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal') : new THREE.LineCurve3(pts[0], pts[pts.length - 1]))
  return { pos: mk(pos), look: mk(look), fov: sh.keys.map((k) => k.fov ?? 45) }
}

function CineCam({ C }: { C: number }) {
  const cine = useStory((s) => s.cine)
  const shot = useStory((s) => s.shot)
  const { camera } = useThree()
  const curves = useMemo(() => (cine ? shotCurves(cine.shots[shot], C) : null), [cine, shot, C])
  const lk = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    if (!curves || !cine) return
    const u = ease(shotProgress())
    curves.pos.getPoint(u, camera.position)
    curves.look.getPoint(u, lk)
    camera.lookAt(lk)
    const f = curves.fov
    const fov = f.length > 1 ? f[0] + (f[f.length - 1] - f[0]) * u : f[0]
    const persp = camera as THREE.PerspectiveCamera
    if (Math.abs(persp.fov - fov) > 0.01) {
      persp.fov = fov
      persp.updateProjectionMatrix()
    }
    view.focus.x = lk.x
    view.focus.y = lk.y
    view.focus.z = lk.z
    view.dof = cine.shots[shot].dof ?? 0.5
  })
  return null
}

/** 步驟完成：相機往前輕推再回來（約 0.7 秒） */
function Nudge() {
  const { camera } = useThree()
  const t = useRef(0)
  const dir = useMemo(() => new THREE.Vector3(), [])
  useFrame((_, dt) => {
    t.current += dt
    const k = Math.sin(Math.min(1, t.current / 0.7) * Math.PI)
    camera.getWorldDirection(dir)
    camera.position.addScaledVector(dir, k * 0.05)
  })
  return null
}

/* ---------------- 目標指引 ---------------- */
const ringVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
const ringFrag = /* glsl */ `
uniform float uTime; uniform float uOp;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float ring = smoothstep(0.80, 0.9, r) * (1.0 - smoothstep(0.93, 1.0, r));
  float wave = fract(uTime * 0.45);
  float pulse = smoothstep(0.08, 0.0, abs(r - wave)) * (1.0 - wave) * 0.8;
  float fill = (1.0 - smoothstep(0.0, 0.9, r)) * 0.12;
  float a = (ring + pulse + fill) * uOp;
  gl_FragColor = vec4(vec3(1.0, 0.82, 0.45) * 1.6, a);
}
`
const beamFrag = /* glsl */ `
uniform float uTime; uniform float uOp;
varying vec2 vUv;
void main() {
  float a = pow(1.0 - vUv.y, 1.6) * (0.55 + 0.15 * sin(uTime * 2.0 + vUv.y * 8.0)) * uOp;
  gl_FragColor = vec4(vec3(1.0, 0.86, 0.55) * 1.4, a * 0.35);
}
`

function Marker({ C }: { C: number }) {
  const phase = useStory((s) => s.phase)
  const step = useStory((s) => s.step)
  const st = currentStep()
  const g = useRef<THREE.Group>(null)
  const arrow = useRef<THREE.Mesh>(null)
  const uni = useMemo(() => ({ uTime: { value: 0 }, uOp: { value: 0 } }), [])
  const mats = useMemo(() => {
    const base = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: uni }
    return {
      ring: new THREE.ShaderMaterial({ ...base, vertexShader: ringVert, fragmentShader: ringFrag }),
      beam: new THREE.ShaderMaterial({ ...base, vertexShader: ringVert, fragmentShader: beamFrag, side: THREE.DoubleSide }),
      arrow: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.25, 0.7), transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false }),
    }
  }, [uni])
  const show = phase === 'play' && !!st
  const at = st ? (st.marker ?? st.goal.at) : [0, 0]
  const indoor = at[0] < 0
  const r = st ? Math.min(1.5, Math.max(0.7, st.goal.r * C * 0.45)) : 1
  useEffect(() => {
    uni.uOp.value = 0
  }, [step, uni])
  useFrame((state, dt) => {
    uni.uTime.value = state.clock.elapsedTime
    const want = show ? 1 : 0
    uni.uOp.value += (want - uni.uOp.value) * Math.min(1, dt * 3)
    mats.arrow.opacity = uni.uOp.value * 0.9
    if (g.current) g.current.visible = uni.uOp.value > 0.01
    if (arrow.current) {
      arrow.current.position.y = (indoor ? 2.3 : 3.0) + Math.sin(state.clock.elapsedTime * 2.2) * 0.15
      arrow.current.rotation.y += dt * 1.4
    }
  })
  return (
    <group ref={g} position={[at[0] * C, 0.03, at[1] * C]} userData={{ noPathTrace: true }}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} scale={r} material={mats.ring} renderOrder={6} userData={{ noPathTrace: true }}>
        <planeGeometry args={[2, 2]} />
      </mesh>
      <mesh position={[0, indoor ? 1.1 : 2.2, 0]} material={mats.beam} renderOrder={6} userData={{ noPathTrace: true }}>
        <cylinderGeometry args={[r * 0.55, r * 0.75, indoor ? 2.2 : 4.4, 24, 1, true]} />
      </mesh>
      <mesh ref={arrow} rotation={[Math.PI, 0, 0]} material={mats.arrow} renderOrder={7} userData={{ noPathTrace: true }}>
        <coneGeometry args={[0.16, 0.34, 4]} />
      </mesh>
    </group>
  )
}

/* ---------------- 第 1 章：牽羊羔的以色列人與羊羔 ---------------- */
const GIVER: [number, number] = [23, -10.4]

function Giver({ C }: { C: number }) {
  const g = useRef<THREE.Group>(null)
  const speed = useRef(0)
  const act = useRef<Action>('lead')
  useFrame(() => {
    const f = useStory.getState().flags
    const gx = GIVER[0] * C
    const gz = GIVER[1] * C
    if (f.lamb !== undefined) act.current = clock.t - f.lamb < 4 && f.lamb > 0 ? 'pray' : 'idle'
    else act.current = Math.hypot(input.player.x - gx, input.player.z - gz) < 6 ? 'receive' : 'lead'
    if (g.current) {
      const want = Math.atan2(input.player.x - gx, input.player.z - gz)
      let d = want - g.current.rotation.y
      d = Math.atan2(Math.sin(d), Math.cos(d))
      if (Math.hypot(input.player.x - gx, input.player.z - gz) < 12) g.current.rotation.y += d * 0.05
    }
  })
  return (
    <group ref={g} position={[GIVER[0] * C, 0, GIVER[1] * C]}>
      <Person style={STYLES.israelite3} speedRef={speed} actionRef={act} seed={417} />
    </group>
  )
}

function StoryLamb({ C }: { C: number }) {
  const s = useMemo(() => makeSheep('awassi', peopleMaterials().wool), [])
  const o = useRef({ x: (GIVER[0] + 1.6) * C, z: (GIVER[1] + 0.6) * C, yaw: 0, phase: 0, walk: 0, t: 0 })
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const f = useStory.getState().flags
    const st = o.current
    st.t += dt
    // 獻上之後就不再出現（過場中以火焰表現）
    s.group.visible = f.offer === undefined
    if (!s.group.visible) return
    let tx = (GIVER[0] + 1.6) * C
    let tz = (GIVER[1] + 0.6) * C
    if (f.lamb !== undefined) {
      // 跟在祭司右後方
      const fx = -Math.sin(input.yaw)
      const fz = -Math.cos(input.yaw)
      tx = input.player.x - fx * 1.1 - fz * 0.5
      tz = input.player.z - fz * 1.1 + fx * 0.5
    }
    const dx = tx - st.x
    const dz = tz - st.z
    const d = Math.hypot(dx, dz)
    const v = Math.min(d * 2.2, 3.4)
    if (d > 0.05) {
      st.x += (dx / d) * v * dt
      st.z += (dz / d) * v * dt
      let dy = Math.atan2(dx, dz) - st.yaw
      dy = Math.atan2(Math.sin(dy), Math.cos(dy))
      st.yaw += dy * Math.min(1, dt * 5)
    }
    const moving = d > 0.25 ? 1 : 0
    st.walk += (moving - st.walk) * Math.min(1, dt * 6)
    st.phase += dt * 9 * Math.max(0.3, Math.min(v, 1.4)) * moving
    s.group.position.set(st.x, 0, st.z)
    s.group.rotation.y = st.yaw
    animateSheep(s.bones, s.rest, st.phase, st.walk, moving ? 0 : 0.3, st.t)
  })
  return <primitive object={s.group} scale={0.62} />
}

/* ---------------- 特效 ---------------- */
const since = storySince

const BURST = [
  { p: [0, 2.9, 0] as [number, number, number], w: 2.2, h: 4.2 },
  { p: [0.9, 2.9, 0.6] as [number, number, number], w: 1.5, h: 3.2 },
  { p: [-0.8, 2.9, -0.5] as [number, number, number], w: 1.6, h: 3.4 },
  { p: [0.4, 2.9, -0.9] as [number, number, number], w: 1.2, h: 2.6 },
]

/** 壇上的火：small 事件小幅變旺（加柴、燒脂油），big 事件火焰騰起（燔祭） */
function AltarFire({ C, big = ['offer'], small = ['wood'] }: { C: number; big?: string[]; small?: string[] }) {
  const g = useRef<THREE.Group>(null)
  const [stage, setStage] = useState(0)
  useFrame(() => {
    // 最近一次發生的事件
    const last = (ids: string[]) => ids.map(since).filter((t) => t >= 0).reduce((a, b) => Math.min(a, b), Infinity)
    const bigT = last(big)
    const off = bigT === Infinity ? -1 : bigT
    const smallT = last(small)
    const wood = smallT === Infinity ? -1 : smallT
    // 加柴：小幅變旺 4 秒；獻祭：火焰騰起約 25 秒，之後保持較高的煙柱
    let k = 0
    if (wood >= 0 && wood < 4) k = Math.max(k, Math.sin((wood / 4) * Math.PI) * 0.45)
    if (off >= 0 && off < 999) k = Math.max(k, off < 1.2 ? off / 1.2 : off < 22 ? 1 - ((off - 1.2) / 20.8) * 0.55 : Math.max(0, 0.45 - (off - 22) * 0.05))
    if (g.current) {
      g.current.visible = k > 0.01
      g.current.scale.set(0.6 + 0.4 * k, Math.max(0.01, k), 0.6 + 0.4 * k)
    }
    const want = off < 0 ? 0 : off < 30 ? 2 : 1
    if (want !== stage) setStage(want)
  })
  return (
    <group position={[20 * C, 0, 0]} scale={C}>
      <group ref={g} position={[0, 2.9, 0]}>
        <group position={[0, -2.9, 0]}>
          <Flames items={BURST} turbulence={1.3} intensity={1.15} seed={29} />
        </group>
      </group>
      {stage === 2 && (
        <>
          <Embers count={120} spread={3} height={14} size={0.07} position={[0, 3.2, 0]} />
          <FireLight position={[0, 5, 0]} color="#ff9040" intensity={14} distance={22} decay={1.5} />
        </>
      )}
      {/* 煙柱：獻祭之後整個早晨都在 */}
      {stage >= 1 && <Smoke count={44} spread={1.4} height={stage === 2 ? 46 : 30} size={3.4} speed={0.075} swirl={0.6} opacity={stage === 2 ? 0.55 : 0.4} color="#c4bdb2" position={[0, 4.4, 0]} />}
    </group>
  )
}

function LampGlow({ C }: { C: number }) {
  const l = useRef<THREE.PointLight>(null)
  useFrame(() => {
    const t = since('lamps')
    if (l.current) l.current.intensity = t < 0 ? 0 : Math.min(1, t / 2) * 3.5
  })
  return <pointLight ref={l} position={[-10 * C, 3.4 * C, 3 * C]} color="#ffbf70" intensity={0} distance={9} decay={1.5} />
}

function IncenseCloud({ C }: { C: number }) {
  const [on, setOn] = useState(false)
  useFrame(() => {
    const v = since('incense') >= 0
    if (v !== on) setOn(v)
  })
  if (!on) return null
  return (
    <group position={[-18 * C, 0, 0]} scale={C}>
      <Smoke count={70} spread={0.3} height={8} size={0.7} speed={0.045} swirl={0.4} opacity={0.1} color="#f1ebe2" warm="#e2d2bc" position={[0, 2.05, 0]} />
      <FireLight position={[0, 2.3, 0]} color="#ff8a3a" intensity={1.4} distance={4} decay={2} />
    </group>
  )
}

/* ---------------- 掛載 ---------------- */
export function StoryWorld({ C }: { C: number }) {
  const phase = useStory((s) => s.phase)
  const chapter = useStory((s) => s.chapter)
  const nudge = useStory((s) => s.nudge)
  const [nudgeOn, setNudgeOn] = useState(0)
  useEffect(() => {
    if (!nudge) return
    setNudgeOn(nudge)
    const t = setTimeout(() => setNudgeOn(0), 800)
    return () => clearTimeout(t)
  }, [nudge])
  if (!chapter) return null
  return (
    <>
      <StoryDriver C={C} />
      {phase === 'cine' && <CineCam C={C} />}
      {nudgeOn > 0 && phase !== 'cine' && <Nudge key={nudgeOn} />}
      <Marker C={C} />
      {chapter.n === 1 && (
        <>
          <Giver C={C} />
          <StoryLamb C={C} />
          <AltarFire C={C} />
          <LampGlow C={C} />
          <IncenseCloud C={C} />
        </>
      )}
      {chapter.n === 2 && (
        <>
          <Chapter2World C={C} />
          <AltarFire C={C} big={['burn']} small={['grain', 'fat3', 'horns', 'guilt']} />
        </>
      )}
      {chapter.n === 3 && (
        <>
          <Chapter3World C={C} />
          <AltarFire C={C} big={['aAltar', 'burn']} small={['bull', 'censer', 'altarClean']} />
        </>
      )}
    </>
  )
}
