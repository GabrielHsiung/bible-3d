/**
 * 加利利的自動可走性測試：用與遊戲相同的碰撞體（buildAll＋近景地形）與相同的角色控制器參數（walkcfg），
 * 一段一段走：碼頭 → 主街 → 會堂（台階、內部）→ 彼得的家（院子、外梯、屋頂、拆了房頂的洞邊、大房間）
 * → 沙灘 → 跳板上船（船尾平台、船艙、坐板）→ 防波堤尾端 → 拿撒勒（洞穴、會堂、梯田的石階）。
 * 執行：node src/scenes/Galilee/test/run-walk.mjs
 */
import type RAPIER_T from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh'
import { buildAll, type BoatPlace } from '../build'
import { DECK_Y, FLOOR_Y } from '../boats'
import { nearTerrain, terraceTop } from '../terrain'
import { CTRL, RUN } from '../walkcfg'
import { JETTIES, ROOF_HOLE, NSYN, NZ, QUAY, RIDGE, ROOF_Y, SPAWN, SYN, TERR, VY, shoreZ } from '../data'

export interface Seg {
  name: string
  to: [number, number]
  y: number
}

const FY = VY + SYN.podium
const PG = (6 + 4.4 + 23.4 - 0.6) / 2 // 彼得家院門的中心
function boatPt(b: BoatPlace, lx: number, ly: number, lz: number): [number, number, number] {
  const v = new THREE.Vector3(lx, ly, lz).applyEuler(new THREE.Euler(b.pitch, b.yaw, 0, 'YXZ'))
  return [b.x + v.x, b.y + v.y, b.z + v.z]
}

export function route(boats: BoatPlace[]): { start: [number, number]; segs: Seg[] } {
  const b = boats[0]
  const back = (d: number): [number, number] => [b.x - Math.sin(b.yaw) * d, b.z - Math.cos(b.yaw) * d]
  const deck = boatPt(b, 0, DECK_Y, -8.2 / 2 + 0.95)
  const floor = boatPt(b, 0, FLOOR_Y, -0.7)
  const j = JETTIES[1]
  const T = (k: number, dz: number): Seg => ({ name: `梯田第 ${k + 1} 階`, to: [TERR.x1 - 0.7, TERR.z0 + k * TERR.d + dz], y: terraceTop(k) })
  return {
    start: [SPAWN[0], SPAWN[2]],
    segs: [
      { name: '碼頭 → 沙灘 → 主街南端', to: [0, -17], y: VY },
      { name: '主街 → 會堂前的廣場', to: [-3, -84], y: VY },
      { name: '廣場 → 會堂台階前', to: [-17, -88.5], y: VY },
      { name: '會堂台階（兩級）→ 大門 → 大廳', to: [-17, -96], y: FY },
      { name: '大廳 → 讀經台前', to: [-17, -101.3], y: FY },
      { name: '走上東邊的石凳（下層）', to: [-7.6, -100], y: FY + 0.42 },
      { name: '回到大廳 → 大門', to: [-17, -94], y: FY },
      { name: '下台階 → 廣場', to: [-17, -88], y: VY },
      { name: '廣場 → 主街', to: [0, -80], y: VY },
      { name: '主街 → 主街南端', to: [0, -17], y: VY },
      { name: '沿湖邊的街 → 彼得家的院門前', to: [PG, -17], y: VY },
      { name: '院門 → 彼得家的院子', to: [PG, -27], y: VY },
      { name: '院子 → 外梯底', to: [15.3, -41.1], y: VY },
      { name: '外梯（12 級）→ 最上一級', to: [10.95, -41.1], y: ROOF_Y },
      { name: '外梯頂 → 北排屋頂', to: [10.9, -43.4], y: ROOF_Y },
      { name: '屋頂 → 東北角', to: [28.6, -43.4], y: ROOF_Y },
      { name: '東排屋頂 → 大房間的屋頂', to: [28.6, -26], y: ROOF_Y },
      { name: '走到拆開的洞邊', to: [27.6, -23.6], y: ROOF_Y },
      { name: '回到東北角', to: [28.6, -43.4], y: ROOF_Y },
      { name: '回到外梯頂', to: [10.9, -43.4], y: ROOF_Y },
      { name: '下外梯', to: [15.3, -41.1], y: VY },
      { name: '院子 → 院門外', to: [PG, -17], y: VY },
      { name: '街上 → 大房間門口', to: [26.4, -17.5], y: VY },
      { name: '進大房間', to: [26.4, -22.5], y: VY },
      { name: '出大房間 → 沙灘往東', to: [26.4, -16], y: VY },
      { name: '沿湖往東 → 稅關前', to: [92, -8], y: -99 },
      { name: '沙灘 → 跳板底', to: back(8.6), y: -99 },
      { name: '走上跳板 → 船尾平台', to: [deck[0], deck[2]], y: deck[1] },
      { name: '下到船艙底板', to: [floor[0], floor[2]], y: floor[1] },
      { name: '踩坐板 → 回到船尾平台', to: [deck[0], deck[2]], y: deck[1] },
      { name: '下跳板 → 沙灘', to: back(8.6), y: -99 },
      { name: '沙灘 → 碼頭東端的台階', to: [70, -3], y: QUAY.top },
      { name: '碼頭 → 東防波堤根部', to: [j.x, -3], y: QUAY.top },
      { name: '碼頭 → 東防波堤尾端', to: [j.x, shoreZ(j.x) + j.len - 1], y: QUAY.top },
      { name: '防波堤 → 碼頭', to: [j.x, -3], y: QUAY.top },
      { name: '碼頭 → 主街南端', to: [0, -17], y: VY },
      { name: '主街 → 東西大街', to: [0, -72.5], y: VY },
      { name: '東西大街往西 → 西邊的巷口', to: [-60, -72.5], y: VY },
      { name: '巷子往北 → 村子西北', to: [-60, -112], y: VY },
      { name: '村子西北 → 山坡', to: [-100, -125], y: -99 },
      { name: '山坡 → 拿撒勒的東坡', to: [-190, -235], y: -99 },
      { name: '東坡 → 拿撒勒平台', to: [NZ.x + 10, NZ.z - 2], y: NZ.y },
      { name: '平台 → 洞穴房屋門前', to: [NZ.x - 18, RIDGE.z1 + 6], y: NZ.y },
      { name: '穿過前屋 → 洞穴裡', to: [NZ.x - 18, RIDGE.z1 - 3.2], y: NZ.y },
      { name: '出洞穴', to: [NZ.x - 18, RIDGE.z1 + 7], y: NZ.y },
      { name: '平台 → 會堂門前', to: [(NSYN.x0 + NSYN.x1) / 2, NSYN.z1 + 2], y: NZ.y },
      { name: '進拿撒勒的會堂', to: [(NSYN.x0 + NSYN.x1) / 2, NSYN.z0 + 3.4], y: NZ.y },
      { name: '出會堂 → 梯田頂', to: [(NSYN.x0 + NSYN.x1) / 2, NSYN.z1 + 2], y: NZ.y },
      T(0, 3),
      T(1, 3),
      T(2, 3),
      T(3, 3),
      T(4, 3),
      T(5, 3),
      { name: '梯田 → 往上回到平台（走石階）', to: [TERR.x1 - 0.7, TERR.z0 - 1], y: NZ.y },
    ],
  }
}

export interface SegResult {
  name: string
  ok: boolean
  time: number
  end: [number, number, number]
  note?: string
}

function makeWorld(R: typeof RAPIER_T, built: ReturnType<typeof buildAll>) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  const fixed = world.createRigidBody(R.RigidBodyDesc.fixed())
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  for (const c of built.parts.cols) {
    if (c.k === 'box') {
      e.set(c.rx ?? 0, c.ry ?? 0, 0, 'YXZ')
      q.setFromEuler(e)
      world.createCollider(R.ColliderDesc.cuboid(c.h[0], c.h[1], c.h[2]).setTranslation(c.p[0], c.p[1], c.p[2]).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }), fixed)
    } else world.createCollider(R.ColliderDesc.cylinder(c.hh, c.r).setTranslation(c.p[0], c.p[1], c.p[2]), fixed)
  }
  const near = nearTerrain()
  world.createCollider(R.ColliderDesc.trimesh(new Float32Array(near.attributes.position.array), new Uint32Array(near.index!.array)), fixed)
  return { world, near }
}

export function runWalk(R: typeof RAPIER_T): SegResult[] {
  const built = buildAll()
  const { world } = makeWorld(R, built)
  const ROUTE = route(built.boats)
  const [sx, sz] = ROUTE.start
  const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(sx, SPAWN[1] + 2, sz))
  const col = world.createCollider(R.ColliderDesc.capsule(CTRL.capHalf, CTRL.capR), body)
  const ctrl = world.createCharacterController(CTRL.offset)
  ctrl.setMaxSlopeClimbAngle((CTRL.maxSlope * Math.PI) / 180)
  ctrl.setMinSlopeSlideAngle((CTRL.minSlide * Math.PI) / 180)
  ctrl.enableAutostep(CTRL.stepH, CTRL.stepW, false)
  ctrl.enableSnapToGround(CTRL.snap)
  world.step()
  const dt = 1 / 60
  let vy = 0
  const tick = (dx: number, dz: number) => {
    const p = body.translation()
    const grounded = ctrl.computedGrounded()
    vy = grounded ? -1.5 : Math.max(-30, vy - 9.81 * dt)
    ctrl.computeColliderMovement(col, { x: dx * dt, y: vy * dt, z: dz * dt })
    const mv = ctrl.computedMovement()
    body.setNextKinematicTranslation({ x: p.x + mv.x, y: p.y + mv.y, z: p.z + mv.z })
    world.step()
  }
  for (let i = 0; i < 120; i++) tick(0, 0)
  const out: SegResult[] = []
  for (const s of ROUTE.segs) {
    let t = 0
    let lastCheck = 0
    let lastPos = body.translation()
    let res: SegResult | null = null
    while (t < 300) {
      const p = body.translation()
      const dx = s.to[0] - p.x
      const dz = s.to[1] - p.z
      const d = Math.hypot(dx, dz)
      if (d < 0.35) {
        for (let i = 0; i < 100; i++) tick(0, 0)
        const f = body.translation()
        const fy = f.y - CTRL.footOff
        const ok = s.y === -99 || Math.abs(fy - s.y) < 0.4
        res = { name: s.name, ok, time: +t.toFixed(1), end: [+f.x.toFixed(2), +fy.toFixed(2), +f.z.toFixed(2)], note: ok ? undefined : `高度 ${fy.toFixed(2)}，應為 ${s.y.toFixed(2)}` }
        break
      }
      const v = Math.min(RUN, d * 4)
      tick((dx / d) * v, (dz / d) * v)
      t += dt
      if (t - lastCheck > 3) {
        const now = body.translation()
        if (Math.hypot(now.x - lastPos.x, now.z - lastPos.z) < 0.4) {
          res = { name: s.name, ok: false, time: +t.toFixed(1), end: [+now.x.toFixed(2), +(now.y - CTRL.footOff).toFixed(2), +now.z.toFixed(2)], note: '卡住' }
          break
        }
        lastCheck = t
        lastPos = now
      }
    }
    if (!res) {
      const f = body.translation()
      res = { name: s.name, ok: false, time: 300, end: [+f.x.toFixed(2), +(f.y - CTRL.footOff).toFixed(2), +f.z.toFixed(2)], note: '逾時' }
    }
    out.push(res)
    if (!res.ok && s.y !== -99) {
      body.setTranslation({ x: s.to[0], y: s.y + CTRL.footOff + 0.3, z: s.to[1] }, true)
      body.setNextKinematicTranslation({ x: s.to[0], y: s.y + CTRL.footOff + 0.3, z: s.to[1] })
      vy = 0
      for (let i = 0; i < 60; i++) tick(0, 0)
    }
  }
  return out
}

/** 畫面與碰撞的高度差：外梯、屋頂、會堂台階與石凳、梯田石階、碼頭、跳板 */
export function checkSurfaces(R: typeof RAPIER_T) {
  const built = buildAll()
  const { world, near } = makeWorld(R, built)
  world.step()
  const meshes: THREE.Mesh[] = []
  for (const [k, b] of built.parts.g) if (k !== 'cloth' && k !== 'wood') meshes.push(new THREE.Mesh(b.geometry()))
  meshes.push(new THREE.Mesh(near))
  for (const m of meshes) {
    ;(m.geometry as unknown as { boundsTree: unknown }).boundsTree = new MeshBVH(m.geometry)
    m.raycast = acceleratedRaycast
  }
  const ray = new THREE.Raycaster()
  ray.firstHitOnly = true
  const down = new THREE.Vector3(0, -1, 0)
  const o = new THREE.Vector3()
  const visualY = (x: number, y: number, z: number) => {
    o.set(x, y, z)
    ray.set(o, down)
    ray.far = 30
    let best = -Infinity
    for (const m of meshes) {
      const h = ray.intersectObject(m, false)[0]
      if (h && h.point.y > best) best = h.point.y
    }
    return best
  }
  const physY = (x: number, y: number, z: number) => {
    const h = world.castRay(new R.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), 30, true)
    return h ? y - h.timeOfImpact : -Infinity
  }
  const regions: { name: string; pts: [number, number, number][]; tol: number }[] = []
  const grid = (name: string, x0: number, x1: number, z0: number, z1: number, y: number, st = 0.25, tol = 0.15) => {
    const pts: [number, number, number][] = []
    for (let x = x0; x <= x1 + 1e-6; x += st) for (let z = z0; z <= z1 + 1e-6; z += st) pts.push([x, y, z])
    regions.push({ name, pts, tol })
  }
  grid('彼得家的外梯', 10.8, 14.9, -41.5, -40.75, ROOF_Y + 2, 0.15, 0.27)
  grid('彼得家大房間的屋頂（洞口除外）', 23.0, 30.6, -27.3, -19.4, ROOF_Y + 2, 0.35)
  grid('彼得家的北排屋頂', 6.2, 30.8, -45.8, -41.8, ROOF_Y + 2, 0.5)
  grid('w1a 的外梯', -25.2, -21.0, -41.5, -40.75, ROOF_Y + 2, 0.15, 0.27)
  grid('會堂台階', -24.8, -9.2, -91.2, -89.8, VY + 3, 0.2, 0.27)
  grid('會堂石凳（東，下層）', -7.0, -6.6, -110, -94, FY + 3, 0.2, 0.15)
  grid('會堂石凳（東，上層）', -6.4, -6.0, -110, -94, FY + 3, 0.2, 0.15)
  grid('碼頭', -90, 70, -5.3, -1, QUAY.top + 2, 1.0)
  grid('梯田石階', TERR.x1 - 1.3, TERR.x1 - 0.1, TERR.z0 + TERR.d - 0.3, TERR.z0 + 3 * TERR.d + 1.4, NZ.y + 3, 0.2, 0.27)
  return regions.map(({ name, pts, tol }) => {
    let max = 0
    let bad = 0
    let worst: [number, number, number] | null = null
    for (const [x, y, z] of pts) {
      // 拆開的洞口本身（往下看到房間地面）不算
      if (name.startsWith('彼得家大房間') && x > ROOF_HOLE.x0 - 0.2 && x < ROOF_HOLE.x1 + 0.2 && z > ROOF_HOLE.z0 - 0.2 && z < ROOF_HOLE.z1 + 0.2) continue
      const v = visualY(x, y, z)
      const ph = physY(x, y, z)
      if (!isFinite(v) || !isFinite(ph)) continue
      const d = ph - v
      if (Math.abs(d) > tol) bad++
      if (Math.abs(d) > Math.abs(max)) {
        max = d
        worst = [+x.toFixed(2), +v.toFixed(2), +z.toFixed(2)]
      }
    }
    return { name, n: pts.length, maxDiff: +max.toFixed(3), over15cm: bad, worst }
  })
}
