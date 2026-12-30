/**
 * 曠野的地面與遠山、會幕（共用元件，拔營時收起來）、拔營的時間軸（雲彩收上去 → 吹號 → 拆帳棚 → 起行 → 雲彩停住 → 再安營）、
 * 拔營時的運鏡、截圖用的固定鏡頭。
 *
 * 再安營的做法：百姓跟著雲柱往東走 MARCH_D 公尺；雲彩停住之後，把新營地（雲、人、鏡頭）整個挪回原點，
 * 地面與遠山同時往西挪同樣的距離，所以畫面連續、會幕永遠在原點（共用的會幕元件與碰撞都不必移動）。
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { sandMaps } from '../../pbr'
import { input, useStore } from '../../store'
import { CUBITS } from '../../data/tabernacle'
import { Tabernacle } from '../../components/Tabernacle'
import { J_LEN, MARCH_D, MARCH_END, clock, marchRate, shotCam, ss, usePillar, type Journey } from './state'
import { HERO_FIRE } from './layout'
import { PILLAR } from './pillar'
import { trumpetAlarm, trumpetCall, updateRoar } from './audio'

/* ---------------- 地面與遠山 ---------------- */
function hash(x: number, y: number) {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return h - Math.floor(h)
}
function vnoise(x: number, y: number) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  let fx = x - ix
  let fy = y - iy
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  const a = hash(ix, iy)
  const b = hash(ix + 1, iy)
  const c = hash(ix, iy + 1)
  const d = hash(ix + 1, iy + 1)
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}
function ridged(x: number, y: number) {
  let v = 0
  let amp = 0.55
  let f = 1
  for (let o = 0; o < 5; o++) {
    const n = 1 - Math.abs(vnoise(x * f, y * f) * 2 - 1)
    v += n * n * amp
    f *= 2.03
    amp *= 0.5
  }
  return v
}

/** 遠山：一圈紅褐色花崗岩山（西乃的山在南邊較高） */
function mountainGeo() {
  const g = new THREE.RingGeometry(1500, 7000, 220, 18)
  g.rotateX(-Math.PI / 2)
  const pos = g.attributes.position as THREE.BufferAttribute
  const col = new Float32Array(pos.count * 3)
  const sand = new THREE.Color('#b8956a')
  const rock = new THREE.Color('#8e4f3b')
  const dark = new THREE.Color('#4e2e24')
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const r = Math.hypot(x, z)
    const mask = ss(1700, 3200, r) * (1 - ss(5600, 7000, r))
    const south = 0.7 + 0.6 * Math.max(0, z / r)
    const h = mask * south * (ridged(x / 900 + 3.1, z / 900 - 1.7) * 620 + vnoise(x / 260, z / 260) * 60) - (1 - mask) * 2
    pos.setY(i, h)
    const k = ss(30, 200, h)
    c.copy(sand).lerp(rock, k).lerp(dark, k * vnoise(x / 120, z / 120) * 0.8)
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

export function Ground() {
  const g = useRef<THREE.Group>(null)
  const near = useMemo(() => new THREE.PlaneGeometry(3600, 3600, 1, 1).rotateX(-Math.PI / 2), [])
  const nearMat = useMemo(() => new THREE.MeshStandardMaterial({ ...sandMaps([3600 / 3.5, 3600 / 3.5]), roughness: 1 }), [])
  const mtn = useMemo(mountainGeo, [])
  const mtnMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), [])
  useFrame(() => {
    if (!g.current) return
    // 再安營後地面往西挪（取沙地貼圖週期的整數倍，看不出接縫）
    g.current.position.x = -clock.shift
  })
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[2000, 0.5, 2000]} position={[0, -0.5, 0]} />
      </RigidBody>
      <group ref={g}>
        <mesh geometry={near} material={nearMat} receiveShadow />
        <mesh geometry={mtn} material={mtnMat} receiveShadow position={[0, -0.3, 0]} />
      </group>
    </>
  )
}

/* ---------------- 會幕（拆卸與再立起） ---------------- */
export function FoldingTabernacle({ C }: { C: number }) {
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    const k = clock.tabFold
    if (!g.current) return
    g.current.visible = k < 0.995
    g.current.scale.set(1, Math.max(0.002, 1 - k), 1)
  })
  return (
    <group ref={g}>
      <Tabernacle C={C} />
    </group>
  )
}

/* ---------------- 拔營的時間軸 ---------------- */
const NEXT: Record<Journey, Journey> = { camped: 'lift', lift: 'strike', strike: 'march', march: 'stop', stop: 'pitch', pitch: 'camped' }
const LEN: Record<Journey, number> = { camped: 0, ...J_LEN }

/** 開始拔營（HUD 的按鈕、T 鍵、或自動播放到了早上） */
export function startJourney() {
  const st = usePillar.getState()
  if (st.journey !== 'camped') return
  clock.jt = 0
  st.setJourney('lift')
  trumpetCall()
}
/** 跳到下一段（或直接完成） */
export function skipJourney() {
  const st = usePillar.getState()
  if (st.journey === 'camped') return
  finishPitch()
  st.setJourney('camped')
}
function finishPitch() {
  if (clock.cloudX > 0 || clock.march > 0) clock.shift += MARCH_D
  clock.cloudX = 0
  clock.march = 0
  clock.lift = 0
  clock.cover = 1
  clock.fold = 0
  clock.tabFold = 0
  clock.jt = 0
}

/** 傳送玩家之後，Player 會把鏡頭轉回面向西邊；這幾幀把鏡頭方向設回來 */
const keepYaw = { v: 0, n: 0 }
function teleportPlayer(x: number, z: number, yaw: number) {
  const C = CUBITS[useStore.getState().cubit].meters
  useStore.getState().teleportTo(x / C, z / C)
  keepYaw.v = yaw
  keepYaw.n = 8
}

export function JourneyDriver() {
  const nightSeen = useRef(false)
  const lastH = useRef(clock.h)
  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const st = usePillar.getState()
    const j = st.journey
    // 自動播放：過了一夜，早上 8:30 雲彩收上去
    if (clock.fire > 0.9) nightSeen.current = true
    if (j === 'camped' && st.playing && nightSeen.current && lastH.current < 8.5 && clock.h >= 8.5) {
      nightSeen.current = false
      startJourney()
    }
    lastH.current = clock.h
    if (keepYaw.n > 0) {
      keepYaw.n--
      input.yaw = keepYaw.v
    }
    updateRoar(clock.fire, Math.hypot(camera.position.x - PILLAR.x - clock.cloudX, camera.position.z - PILLAR.z))
    if (j === 'camped') return
    clock.jt += dt
    const t = clock.jt
    const ease = (a: number, b: number) => ss(a, b, t)
    switch (j) {
      case 'lift':
        clock.lift = 45 * ease(0.5, J_LEN.lift)
        clock.cover = 1 - ease(0.2, J_LEN.lift * 0.8)
        break
      case 'strike':
        if (t - dt <= 1e-9) trumpetAlarm()
        if (t - dt < 5 && t >= 5) trumpetAlarm()
        clock.fold = ease(0.5, 9)
        clock.tabFold = ease(2, 10)
        break
      case 'march':
        if (t - dt <= 1e-9 && st.follow) {
          // 跟著隊伍走：玩家如果離猶大營太遠，就把他放回營火旁（隊伍裡），面向東邊
          const p = input.player
          if (Math.hypot(p.x - HERO_FIRE[0], p.z - HERO_FIRE[1]) > 30) teleportPlayer(HERO_FIRE[0] + 2.5, HERO_FIRE[1] - 1.5, -Math.PI / 2)
          else keepYaw.v = -Math.PI / 2
          keepYaw.n = Math.max(keepYaw.n, 2)
        }
        clock.march += dt * marchRate(st.follow, st.fast)
        // 雲在前頭領路：比百姓先到
        clock.cloudX = MARCH_D * ss(0, 24, clock.march)
        break
      case 'stop':
        clock.lift = 45 * (1 - ease(0, J_LEN.stop))
        clock.cover = ease(1, J_LEN.stop)
        break
      case 'pitch':
        if (clock.march > 0) {
          // 把新營地挪回原點（地面與遠山往西挪），鏡頭也一起挪
          finishPitch()
          clock.fold = 1
          clock.tabFold = 1
          camera.position.x -= MARCH_D
          cine.look.x -= MARCH_D
          cine.pos.x -= MARCH_D
          // 跟著隊伍走：玩家也一起挪回來（畫面不變）
          if (st.follow) teleportPlayer(input.player.x - MARCH_D, input.player.z, input.yaw)
        }
        clock.fold = 1 - ease(0.5, 7.5)
        clock.tabFold = 1 - ease(1.5, 8.5)
        break
    }
    if (j === 'march' ? clock.march >= MARCH_END : t >= LEN[j]) {
      clock.jt = 0
      const n = NEXT[j]
      if (n === 'camped') finishPitch()
      st.setJourney(n)
    }
  })
  return null
}

/* ---------------- 拔營時的運鏡、截圖鏡頭 ---------------- */
const cine = { pos: new THREE.Vector3(), look: new THREE.Vector3(), on: false }
const wantPos = new THREE.Vector3()
const wantLook = new THREE.Vector3()

function journeyShot(j: Journey, t: number) {
  const cx = PILLAR.x + clock.cloudX
  const portrait = typeof window !== 'undefined' && window.innerWidth < window.innerHeight
  const far = portrait ? 1.45 : 1
  switch (j) {
    case 'lift':
      wantPos.set(150 * far, 14 + t * 1.5, 95 * far)
      wantLook.set(cx, 110 + clock.lift * 1.4, 0)
      break
    case 'strike':
      wantPos.set(165 * far, 34, 120 * far)
      wantLook.set(40, 12 + (1 - t / J_LEN.strike) * 60, 0)
      break
    case 'march':
      wantPos.set(cx + 110 * far, 18, 210 * far)
      wantLook.set(cx - 40, 72 + clock.lift * 0.4, 0)
      break
    case 'stop':
      wantPos.set(cx + 90 * far, 40, 170 * far)
      wantLook.set(cx - 30, 40 + clock.lift * 0.5, 0)
      break
    case 'pitch':
      wantPos.set(120 * far, 42, 150 * far)
      wantLook.set(0, 18, 0)
      break
    default:
      break
  }
}

/** 掛在 Player 之後，需要時覆寫相機 */
export function CineCam() {
  const { camera } = useThree()
  useEffect(() => () => void (cine.on = false), [])
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const s = shotCam.v
    if (s) {
      camera.position.set(...s.pos)
      camera.lookAt(...s.look)
      return
    }
    const pst = usePillar.getState()
    const j = pst.journey
    // 跟著隊伍走：行進到再安營都交給玩家自己的第三人稱鏡頭
    if (j === 'camped' || (pst.follow && (j === 'march' || j === 'stop' || j === 'pitch'))) {
      cine.on = false
      return
    }
    journeyShot(j, clock.jt)
    if (!cine.on) {
      cine.on = true
      cine.pos.copy(camera.position)
      camera.getWorldDirection(cine.look).multiplyScalar(60).add(camera.position)
    }
    const k = 1 - Math.exp(-dt * 0.9)
    cine.pos.lerp(wantPos, k)
    cine.look.lerp(wantLook, k * 1.3)
    camera.position.copy(cine.pos)
    camera.lookAt(cine.look)
    // 讓 Player 的鏡頭在拔營結束時從玩家身後接回來
    void input
  })
  return null
}
