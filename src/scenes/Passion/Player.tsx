/**
 * 最後一週路線的玩家：Rapier 角色控制器（自動上台階、爬坡、貼地）＋第三人稱鏡頭（照加利利的寫法）。
 * 輸入共用 src/store.ts 的 input。
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CapsuleCollider, RigidBody, useRapier, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { Person, STYLES } from '../../components/Person'
import { input, view } from '../../store'
import { useStore } from '../../store'
import { CAIAPHAS, CAVE, GARDEN, GOLGOTHA, HOUSE, PALACE, POIS, SPAWN, STEPS, TGARDEN, TOMB, WALL, Y1 } from './data'
import { shotCam, useP } from './state'
import { surfaceY } from './terrain'
import { CTRL, RUN, WALK } from './walkcfg'

const HALF = CTRL.footOff // 膠囊中心到腳底

const angDiff = (a: number, b: number) => {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

const inR = (x: number, z: number, b: { x0: number; x1: number; z0: number; z1: number }) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1

export function areaOf(x: number, y: number, z: number): string {
  if (inR(x, z, HOUSE) && y > Y1 - 0.5) return '上房・樓上大廳'
  if (x > HOUSE.x0 - 4 && x < HOUSE.x1 + 5 && z > HOUSE.z1 - 0.5 && z < -12.9) return '上房門前'
  if (inR(x, z, CAIAPHAS)) return '大祭司的院子'
  if (inR(x, z, { ...PALACE.plaza, z1: PALACE.plaza.z1 })) return '希律王宮前・鋪華石處'
  if (x > WALL.west - 1.5 && x < WALL.east + 1.5) return '上城'
  if (x > STEPS.x0 - 1 && x < STEPS.x1 + 1 && Math.abs(z + 10) < 4) return '古台階路'
  if (x > -12 && x < 12) return '汲淪溪'
  if (inR(x, z, CAVE.void)) return '油醡洞'
  if (inR(x, z, GARDEN)) return '客西馬尼'
  if (x > -66 && x < 100) return '汲淪谷'
  if (x < TOMB.room.x1 + 0.3 && x > TOMB.room.x0 - 0.3 && z > TOMB.room.z0 - 0.3 && z < TOMB.room.z1 + 0.3) return '空墳墓'
  if (inR(x, z, { x0: TOMB.court.x0 - 1, x1: TGARDEN.x1, z0: TGARDEN.z0, z1: TGARDEN.z1 })) return '園子'
  if (Math.hypot(x - GOLGOTHA.x, z - GOLGOTHA.z) < GOLGOTHA.r + 10) return '各各他'
  return '城外'
}

/** 配樂區：室內（上房、洞裡、墓裡）用室內的聲音 */
function zoneOf(area: string) {
  return area === '上房・樓上大廳' || area === '油醡洞' || area === '空墳墓' ? 'court' : 'camp'
}

export function PassionPlayer({ background }: { background: boolean }) {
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
  const teleport = useP((s) => s.teleport)
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const camPos = useMemo(() => new THREE.Vector3(), [])
  const camTarget = useMemo(() => new THREE.Vector3(), [])
  const spawnY = useMemo(() => surfaceY(SPAWN[0], SPAWN[2]) + HALF + 0.2, [])

  // 進場：站在上城的大街上，面向北看上房（樓上的窗透出燈光）
  useEffect(() => {
    input.yaw = 0.2
    input.pitch = 0.22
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

    // ---- 主選單背景：從汲淪谷上空慢慢飛過 ----
    if (background) {
      s.t += dt
      const a = 2.2 + s.t * 0.02
      cam.position.set(-20 + Math.cos(a) * 90, 40, -10 + Math.sin(a) * 90)
      cam.lookAt(-30, 10, -10)
      return
    }

    // ---- 截圖用的固定鏡頭 ----
    if (shotCam.v) {
      cam.position.set(...shotCam.v.pos)
      cam.lookAt(...shotCam.v.look)
      return
    }

    // ---- 鳥瞰模式（C）：從高處看整條路線，拖曳轉向；玩家停住 ----
    if (useP.getState().cutaway) {
      if (!s.cut) {
        s.saved = [input.yaw, input.pitch]
        input.yaw = 0.5
        input.pitch = 0.6
      }
      const pc = Math.min(1.2, Math.max(0.25, input.pitch))
      const r = 120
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
    const h = useP.getState()
    h.setNear(best)
    const area = areaOf(nx, ny - HALF, nz)
    h.setArea(area)
    useStore.getState().setZone(zoneOf(area))

    // ---- 第三人稱鏡頭 ----
    const inside = h.area === '上房・樓上大廳' || h.area === '油醡洞' || h.area === '空墳墓'
    // 墓室太窄：鏡頭拉到肩後、接近第一人稱，並把角色藏起來
    let wantDist = h.area === '空墳墓' ? 0.55 : inside ? 3.6 : 5.4
    const portrait = state.size.width < state.size.height
    if (portrait && h.area !== '空墳墓') wantDist *= 1.3
    s.dist += (wantDist - s.dist) * Math.min(1, dt * 1.5)
    if (visual.current) visual.current.visible = s.dist > 1.2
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
