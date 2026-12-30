/**
 * 所羅門聖殿的玩家：Rapier 角色控制器（自動上台階、爬坡、貼地）＋第三人稱鏡頭。
 * 會幕的 Player 綁著會幕的座標與區域，這裡另外寫一個；輸入共用 src/store.ts 的 input。
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CapsuleCollider, RigidBody, useRapier, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { Person, STYLES } from '../../components/Person'
import { input, view } from '../../store'
import { useStore } from '../../store'
import { GREAT, INNER, PAL, POIS, SPAWN, T, TY, cx, cz } from './data'
import { useS } from './state'
import { surfaceY } from './terrain'

const WALK = 1.35
const RUN = 3.6
const HALF = 0.8 // 膠囊中心到腳底

const angDiff = (a: number, b: number) => {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

/** 截圖用的自由鏡頭：window.__solomonCam([x,y,z],[lx,ly,lz])；傳 null 還原 */
const debugCam: { pos: [number, number, number]; look: [number, number, number] } = { pos: [0, 0, 0], look: [0, 0, 0] }
let debugCamOn = false
if (typeof window !== 'undefined')
  (window as unknown as Record<string, unknown>).__solomonCam = (pos: [number, number, number] | null, look?: [number, number, number]) => {
    debugCamOn = !!pos
    if (pos) {
      debugCam.pos = pos
      debugCam.look = look ?? [0, 0, 0]
    }
  }

export function areaOf(x: number, y: number, z: number): string {
  if (y > TY - 0.3 && x > cx(1) && x < cx(40) && Math.abs(z) < cz(T.half)) return '聖所'
  if (y > TY - 0.3 && x >= cx(40) && x < cx(T.porch[1] + 3) && Math.abs(z) < cz(T.half + 4)) return '殿前的廊子'
  if (x > cx(INNER.w) && x < cx(INNER.e) && Math.abs(z) < cz(INNER.half) && y > -0.5) return '內院'
  if (x > GREAT.x0 && x < GREAT.x1 && z > GREAT.z0 && z < GREAT.z1 && y > -0.5) return '大院'
  if (z < 60 && y > -6.5) return '上殿的台階'
  if (x > PAL.x0 && x < PAL.x1 && z > PAL.z0 && z < PAL.z1) return '王宮'
  return '俄斐勒城區'
}

/** 配樂區：聖所裡用聖所合唱 */
function zoneOf(area: string) {
  return area === '聖所' ? 'holy' : area === '內院' || area === '殿前的廊子' ? 'court' : 'camp'
}

export function SolomonPlayer({ background }: { background: boolean }) {
  const body = useRef<RapierRigidBody>(null)
  const col = useRef<RapierCollider>(null)
  const visual = useRef<THREE.Group>(null)
  const speed = useRef(0)
  const facing = useRef(Math.PI)
  const { world, rapier } = useRapier()
  const ctrl = useMemo(() => {
    const c = world.createCharacterController(0.06)
    c.setMaxSlopeClimbAngle((42 * Math.PI) / 180)
    c.setMinSlopeSlideAngle((55 * Math.PI) / 180)
    c.enableAutostep(0.45, 0.25, false)
    c.enableSnapToGround(0.7)
    c.setApplyImpulsesToDynamicBodies(false)
    return c
  }, [world])
  useEffect(() => () => world.removeCharacterController(ctrl), [world, ctrl])
  const st = useRef({ vy: 0, dist: 6, fov: 50, target: new THREE.Vector3(SPAWN[0], SPAWN[1] + 1.5, SPAWN[2]), bob: 0, t: 0, cut: false, saved: [0, 0.12] as [number, number] })
  const teleport = useS((s) => s.teleport)
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const camPos = useMemo(() => new THREE.Vector3(), [])
  const camTarget = useMemo(() => new THREE.Vector3(), [])
  const spawnY = useMemo(() => surfaceY(SPAWN[0], SPAWN[2]) + HALF + 0.2, [])

  // 進場：面向北（台階方向）
  useEffect(() => {
    input.yaw = 0
    input.pitch = 0.12
  }, [])

  useEffect(() => {
    const b = body.current
    if (!teleport || !b) return
    const [x, y, z] = teleport.at
    const yy = Math.max(y, surfaceY(x, z)) + HALF + 0.15
    b.setTranslation({ x, y: yy, z }, true)
    b.setNextKinematicTranslation({ x, y: yy, z })
    const [lx, ly, lz] = teleport.look
    input.yaw = Math.atan2(-(lx - x), -(lz - z))
    const d = Math.hypot(lx - x, lz - z)
    input.pitch = Math.min(0.7, Math.max(-0.15, 0.16 - Math.atan2(ly - (y + 1.5), d) * 0.55))
    st.current.target.set(x, yy + 0.8, z)
    st.current.vy = 0
    facing.current = Math.atan2(lx - x, lz - z)
  }, [teleport, spawnY])

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const b = body.current
    const c = col.current
    if (!b || !c) return
    const s = st.current
    const cam = state.camera as THREE.PerspectiveCamera
    if (debugCamOn) {
      cam.position.set(...debugCam.pos)
      cam.lookAt(...debugCam.look)
      return
    }
    const p = b.translation()

    // ---- 主選單背景：繞著聖殿慢慢空拍 ----
    if (background) {
      s.t += dt
      const a = 0.6 + s.t * 0.03
      cam.position.set(30 + Math.cos(a) * 160, 70, 60 + Math.sin(a) * 160)
      cam.lookAt(20, 4, 30)
      return
    }

    // ---- 剖面模式：鏡頭繞著殿轉（拖曳轉向），玩家停住 ----
    if (useS.getState().cutaway) {
      if (!s.cut) {
        // 進入剖面：從東南方上空看拆掉南牆的殿
        s.saved = [input.yaw, input.pitch]
        input.yaw = 0.18
        input.pitch = 0.72
      }
      const pc = Math.min(1.1, Math.max(0.35, input.pitch + 0.3))
      const r = 34
      const tx = cx(-2)
      const ty = TY + 5
      camPos.set(tx + Math.sin(input.yaw) * Math.cos(pc) * r, ty + Math.sin(pc) * r, Math.cos(input.yaw) * Math.cos(pc) * r)
      cam.position.lerp(camPos, 1 - Math.exp(-dt * 3))
      cam.lookAt(tx, ty, 0)
      s.cut = true
      speed.current = 0
      input.speed = 0
      return
    }
    if (s.cut) {
      s.cut = false
      ;[input.yaw, input.pitch] = s.saved
    }

    // ---- 移動 ----
    const k = input.keys
    let fx = 0
    let fz = 0
    if (k.has('KeyW') || k.has('ArrowUp')) fz += 1
    if (k.has('KeyS') || k.has('ArrowDown')) fz -= 1
    if (k.has('KeyA') || k.has('ArrowLeft')) fx -= 1
    if (k.has('KeyD') || k.has('ArrowRight')) fx += 1
    fx += input.joy.x
    fz += input.joy.y
    const mag = Math.min(Math.hypot(fx, fz), 1)
    const running = k.has('ShiftLeft') || k.has('ShiftRight') || Math.hypot(input.joy.x, input.joy.y) > 0.9
    const target = mag > 0.05 ? (running ? RUN : WALK) * mag : 0
    const fwdX = -Math.sin(input.yaw)
    const fwdZ = -Math.cos(input.yaw)
    let vx = 0
    let vz = 0
    if (mag > 0.05) {
      const n = Math.hypot(fx, fz)
      vx = ((fwdX * fz - fwdZ * fx) / n) * target
      vz = ((fwdZ * fz + fwdX * fx) / n) * target
      facing.current = Math.atan2(vx, vz)
    }
    const grounded = ctrl.computedGrounded()
    s.vy = grounded ? -1.5 : Math.max(-30, s.vy - 9.81 * dt)
    ctrl.computeColliderMovement(c, { x: vx * dt, y: s.vy * dt, z: vz * dt })
    const mv = ctrl.computedMovement()
    const nx = p.x + mv.x
    const ny = p.y + mv.y
    const nz = p.z + mv.z
    b.setNextKinematicTranslation({ x: nx, y: ny, z: nz })
    const real = Math.hypot(mv.x, mv.z) / Math.max(dt, 1e-4)
    speed.current = THREE.MathUtils.lerp(speed.current, Math.min(real, target + 0.2), 0.25)
    input.speed = speed.current
    input.player.x = nx
    input.player.y = ny - HALF
    input.player.z = nz
    if (ny < -120) {
      b.setTranslation({ x: SPAWN[0], y: spawnY, z: SPAWN[2] }, true)
      s.vy = 0
    }

    // ---- 外觀 ----
    if (visual.current) {
      visual.current.position.set(nx, ny - HALF, nz)
      const cur = visual.current.rotation.y
      visual.current.rotation.y = cur + angDiff(cur, facing.current) * Math.min(1, dt * 8)
    }

    // ---- 靠近哪個重點 ----
    let best: string | null = null
    let bestD = Infinity
    for (const it of POIS) {
      const d = Math.hypot(nx - it.pos[0], nz - it.pos[2])
      if (d < it.radius && Math.abs(ny - HALF - it.pos[1]) < 7 && d < bestD) {
        best = it.id
        bestD = d
      }
    }
    const h = useS.getState()
    h.setNear(best)
    const area = areaOf(nx, ny - HALF, nz)
    h.setArea(area)
    useStore.getState().setZone(zoneOf(area))

    // ---- 第三人稱鏡頭 ----
    const inside = h.area === '聖所'
    let wantDist = inside ? 4.2 : 5.6
    const portrait = state.size.width < state.size.height
    if (portrait) wantDist *= 1.3
    s.dist += (wantDist - s.dist) * Math.min(1, dt * 1.5)
    const moving = Math.min(1, speed.current / WALK)
    s.bob += dt * (1.6 + speed.current * 0.28) * Math.PI
    tmp.set(nx, ny + 0.75, nz)
    s.target.lerp(tmp, 1 - Math.exp(-dt * 7))
    camTarget.copy(s.target)
    camTarget.y += Math.sin(s.bob * 2) * 0.03 * moving
    const ch = Math.cos(input.pitch)
    camPos.set(
      camTarget.x + Math.sin(input.yaw) * s.dist * ch,
      camTarget.y + Math.sin(input.pitch) * s.dist + 0.35,
      camTarget.z + Math.cos(input.yaw) * s.dist * ch,
    )
    tmp.copy(camPos).sub(camTarget)
    const len = tmp.length()
    tmp.divideScalar(len)
    let blocked = false
    const hit = world.castRay(new rapier.Ray(camTarget, tmp), len, true, undefined, undefined, undefined, b)
    if (hit) {
      const toi = (hit as unknown as { timeOfImpact?: number; toi?: number }).timeOfImpact ?? (hit as unknown as { toi: number }).toi
      camPos.copy(camTarget).addScaledVector(tmp, Math.max(0.5, toi - 0.25))
      blocked = true
    }
    if (blocked) cam.position.copy(camPos)
    else cam.position.lerp(camPos, 1 - Math.exp(-dt * 9))
    cam.lookAt(camTarget)
    let wantFov = 52 + 5 * Math.max(0, (speed.current - WALK) / (RUN - WALK))
    if (portrait) wantFov += 10
    s.fov += (wantFov - s.fov) * Math.min(1, dt * 2)
    if (Math.abs(cam.fov - s.fov) > 0.01) {
      cam.fov = s.fov
      cam.updateProjectionMatrix()
    }
    view.focus.x = camTarget.x
    view.focus.y = camTarget.y
    view.focus.z = camTarget.z
    view.dof = 0
  })

  return (
    <>
      <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[SPAWN[0], spawnY, SPAWN[2]]} enabledRotations={[false, false, false]}>
        <CapsuleCollider ref={col} args={[0.5, 0.3]} />
      </RigidBody>
      <group ref={visual} position={[SPAWN[0], spawnY - HALF, SPAWN[2]]}>
        <Person style={STYLES.israelite1} speedRef={speed} seed={77} detail="high" />
      </group>
    </>
  )
}
