/**
 * 加利利的玩家：Rapier 角色控制器（自動上台階、爬坡、貼地）＋第三人稱鏡頭。
 * 會幕的 Player 綁著會幕的座標與區域，這裡另外寫一個；輸入共用 src/store.ts 的 input。
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CapsuleCollider, RigidBody, useRapier, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { Person, STYLES } from '../../components/Person'
import { input, view } from '../../store'
import { useStore } from '../../store'
import { NZ, PETER, POIS, ROOF_Y, SPAWN, SYN, VY, shoreZ } from './data'
import { useG } from './state'
import { surfaceY } from './terrain'
import { CTRL, RUN, WALK } from './walkcfg'

const HALF = CTRL.footOff // 膠囊中心到腳底

const angDiff = (a: number, b: number) => {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

export function areaOf(x: number, y: number, z: number): string {
  if (Math.hypot(x - NZ.x, z - NZ.z) < NZ.r + 30 && y > NZ.y - 12) return '拿撒勒'
  if (x > SYN.x0 && x < SYN.x1 && z > SYN.z0 && z < SYN.z1) return '迦百農的會堂'
  if (x > PETER.x0 && x < PETER.x1 && z > PETER.z0 && z < PETER.z1) return y > ROOF_Y - 0.4 ? '彼得家的屋頂' : '彼得的家'
  if (y > ROOF_Y - 0.4 && z < -15 && Math.abs(x) < 95) return '屋頂上'
  if (z > shoreZ(x) - 9) return '加利利海邊'
  if (Math.abs(x) < 100 && z > -140 && z < -6) return '迦百農'
  return '迦百農城外'
}

/** 配樂區：會堂裡用室內的聲音 */
function zoneOf(area: string) {
  return area === '迦百農的會堂' ? 'court' : 'camp'
}

export function GalileePlayer({ background }: { background: boolean }) {
  const body = useRef<RapierRigidBody>(null)
  const col = useRef<RapierCollider>(null)
  const visual = useRef<THREE.Group>(null)
  const speed = useRef(0)
  const facing = useRef(Math.PI)
  const { world, rapier } = useRapier()
  const ctrl = useMemo(() => {
    const c = world.createCharacterController(CTRL.offset)
    c.setMaxSlopeClimbAngle((CTRL.maxSlope * Math.PI) / 180)
    c.setMinSlopeSlideAngle((CTRL.minSlide * Math.PI) / 180)
    c.enableAutostep(CTRL.stepH, CTRL.stepW, false)
    c.enableSnapToGround(CTRL.snap)
    c.setApplyImpulsesToDynamicBodies(false)
    return c
  }, [world])
  useEffect(() => () => world.removeCharacterController(ctrl), [world, ctrl])
  const st = useRef({ vy: 0, dist: 6, fov: 50, target: new THREE.Vector3(SPAWN[0], SPAWN[1] + 1.5, SPAWN[2]), bob: 0, t: 0, cut: false, saved: [0, 0.12] as [number, number] })
  const teleport = useG((s) => s.teleport)
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const camPos = useMemo(() => new THREE.Vector3(), [])
  const camTarget = useMemo(() => new THREE.Vector3(), [])
  const spawnY = useMemo(() => surfaceY(SPAWN[0], SPAWN[2]) + HALF + 0.2, [])

  // 進場：站在碼頭上，面向北看村子
  useEffect(() => {
    input.yaw = 0
    input.pitch = 0.1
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
    const p = b.translation()

    // ---- 主選單背景：繞著聖殿慢慢空拍 ----
    if (background) {
      s.t += dt
      const a = 2.2 + s.t * 0.02
      cam.position.set(Math.cos(a) * 140, 45, -40 + Math.sin(a) * 140)
      cam.lookAt(0, 2, -40)
      return
    }

    // ---- 鳥瞰模式（C）：從湖上空看迦百農與湖岸，拖曳轉向；玩家停住 ----
    if (useG.getState().cutaway) {
      if (!s.cut) {
        s.saved = [input.yaw, input.pitch]
        input.yaw = 0.5
        input.pitch = 0.6
      }
      const pc = Math.min(1.2, Math.max(0.25, input.pitch))
      const r = 150
      camPos.set(p.x + Math.sin(input.yaw) * Math.cos(pc) * r, p.y + Math.sin(pc) * r, p.z + Math.cos(input.yaw) * Math.cos(pc) * r)
      cam.position.lerp(camPos, 1 - Math.exp(-dt * 2.5))
      cam.lookAt(p.x, p.y, p.z)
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
    const h = useG.getState()
    h.setNear(best)
    const area = areaOf(nx, ny - HALF, nz)
    h.setArea(area)
    useStore.getState().setZone(zoneOf(area))

    // ---- 第三人稱鏡頭 ----
    const inside = h.area === '迦百農的會堂' || (h.area === '彼得的家' && input.player.y < VY + 1)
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
        <CapsuleCollider ref={col} args={[CTRL.capHalf, CTRL.capR]} />
      </RigidBody>
      <group ref={visual} position={[SPAWN[0], spawnY - HALF, SPAWN[2]]}>
        <Person style={STYLES.israelite2} speedRef={speed} seed={77} detail="high" />
      </group>
    </>
  )
}
