/**
 * 最後一週路線的自動可走性測試：用與遊戲相同的碰撞體（buildAll＋近景地形）與相同的角色控制器參數（walkcfg），
 * 一段一段走完整條路：上城大街 → 上房外梯 → 樓上大廳（U 形桌中間）→ 下樓 → 大祭司的院子 → 東城門 → 古台階路
 * → 石橋 → 客西馬尼（禱告的大石頭、油醡洞）→ 回城 → 宮前廣場、審判台的台階 → 西城門 → 園子 → 墓前小院 → 墓室。
 * 執行：node src/scenes/Passion/test/run-walk.mjs
 */
import type RAPIER_T from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh'
import { buildAll } from '../build'
import { nearTerrain } from '../terrain'
import { CTRL, RUN } from '../walkcfg'
import { BEMA, BRIDGE, PAVE, SPAWN, STEPS, TOMB, USTAIR, Y1, YG, YQ, YW, bankY } from '../data'

export interface Seg {
  name: string
  to: [number, number]
  y: number
}

const S = YW + PAVE
const SR = (YW - bankY(STEPS.x1)) / STEPS.n
const BX = (BEMA.x0 + BEMA.x1) / 2

export function route(): { start: [number, number]; segs: Seg[] } {
  return {
    start: [SPAWN[0], SPAWN[2]],
    segs: [
      { name: '大街 → 上房前的小院、外梯底', to: [-99.6, -16.5], y: S },
      { name: '外梯（17 級）→ 樓上的平台', to: [-107.2, -16.5], y: Y1 },
      { name: '平台 → 門口', to: [-108, -16.5], y: Y1 },
      { name: '進門 → 樓上大廳', to: [-108, -19], y: Y1 },
      { name: '大廳 → U 形桌的開口', to: [-111, -21], y: Y1 },
      { name: '走進 U 形桌中間', to: [-111, -24.6], y: Y1 },
      { name: '回到開口', to: [-111, -21], y: Y1 },
      { name: '回到門內', to: [-108, -19], y: Y1 },
      { name: '出門 → 平台', to: [-108, -16.5], y: Y1 },
      { name: '下外梯 → 小院', to: [-99.6, -16.5], y: S },
      { name: '小院 → 大街', to: [-95, -10], y: S },
      { name: '大街 → 大祭司的院門', to: [-90, -9], y: S },
      { name: '進院子 → 炭火旁', to: [-90, 1.6], y: S },
      { name: '出院子 → 大街', to: [-90, -10], y: S },
      { name: '大街 → 東城門內', to: [-75, -10], y: S },
      { name: '穿過城門 → 台階頂', to: [-66.2, -10], y: YW - SR / 2 },
      { name: `古台階路（${STEPS.n} 級）→ 台階底`, to: [STEPS.x1 - 0.4, -10], y: bankY(STEPS.x1) - SR / 2 },
      { name: '斜坡 → 橋頭', to: [-9, -10], y: -99 },
      { name: '過汲淪溪的石橋', to: [0, -10], y: BRIDGE.top },
      { name: '下橋 → 往客西馬尼的路', to: [18, -10], y: -99 },
      { name: '路 → 客西馬尼園門', to: [30, -10], y: YG },
      { name: '園門 → 橄欖樹下', to: [45, -10], y: YG },
      { name: '走到禱告的大石頭前', to: [61, -25.2], y: YG },
      { name: '大石頭 → 油醡洞口', to: [76, -22], y: YG },
      { name: '進油醡洞', to: [83.6, -24.9], y: YG },
      { name: '出洞', to: [76, -22], y: YG },
      { name: '回到園門', to: [45, -10], y: YG },
      { name: '出園門 → 往橋', to: [12, -10], y: -99 },
      { name: '過橋', to: [-4, -10], y: BRIDGE.top },
      { name: '斜坡 → 台階底', to: [STEPS.x1 - 0.4, -10], y: bankY(STEPS.x1) - SR / 2 },
      { name: '古台階路往上 → 台階頂', to: [-66.2, -10], y: YW - SR / 2 },
      { name: '進東城門 → 大街', to: [-75, -10], y: S },
      { name: '大街往西 → 宮前廣場', to: [BX, -12], y: S },
      { name: '審判台的台階（6 級）→ 台上', to: [BX, -19.6], y: S + BEMA.h },
      { name: '下審判台', to: [BX, -12], y: S },
      { name: '大街 → 西城門', to: [-205, -10], y: S },
      { name: '出城 → 下坡', to: [-214, -9], y: -99 },
      { name: '路 → 各各他的岩丘下', to: [-230, -6.5], y: -99 },
      { name: '進園子', to: [-238, -4], y: YQ },
      { name: '園子 → 墓前的小院', to: [-253.6, -10], y: YQ },
      { name: '低頭進墓門 → 墓室', to: [-257.6, -10], y: YQ },
      { name: '走到停屍台前', to: [-258.2, -9.2], y: YQ },
      { name: '出墓室 → 小院', to: [-253.6, -10], y: YQ },
      { name: '小院 → 園子', to: [-244, 2], y: YQ },
      { name: '園子 → 出口', to: [-234, -4], y: -99 },
      { name: '上坡 → 西城門', to: [-200, -10], y: S },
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
    } else {
      e.set(c.rx ?? 0, 0, c.rz ?? 0, 'XYZ')
      q.setFromEuler(e)
      world.createCollider(R.ColliderDesc.cylinder(c.hh, c.r).setTranslation(c.p[0], c.p[1], c.p[2]).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }), fixed)
    }
  }
  const near = nearTerrain()
  world.createCollider(R.ColliderDesc.trimesh(new Float32Array(near.attributes.position.array), new Uint32Array(near.index!.array)), fixed)
  return { world, near }
}

export function runWalk(R: typeof RAPIER_T): SegResult[] {
  const built = buildAll()
  const { world } = makeWorld(R, built)
  const ROUTE = route()
  const [sx, sz] = ROUTE.start
  const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(sx, SPAWN[1] + CTRL.footOff + 0.2, sz))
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

/** 畫面與碰撞的高度差：上房外梯、古台階路、審判台的台階、樓上大廳、石橋、墓室與油醡洞的地面 */
export function checkSurfaces(R: typeof RAPIER_T) {
  const built = buildAll()
  const { world, near } = makeWorld(R, built)
  world.step()
  const meshes: THREE.Mesh[] = []
  for (const [k, b] of built.parts.g) if (k !== 'glow' && k !== 'dark') meshes.push(new THREE.Mesh(b.geometry()))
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
  grid('上房的外梯', USTAIR.xTop + 0.05, USTAIR.xBot - 0.05, -16.95, -16.1, Y1 + 2, 0.12, 0.27)
  grid('樓上的平台', USTAIR.landX0 + 0.1, USTAIR.xTop - 0.1, -16.95, -16.1, Y1 + 2, 0.2)
  grid('樓上大廳的地面（桌子、臥榻除外）', -113.4, -108.6, -26.4, -18.0, Y1 + 1.5, 0.3)
  grid('古台階路', STEPS.x0 + 0.05, STEPS.x1 - 0.05, STEPS.z0 + 0.1, STEPS.z1 - 0.1, YW + 3, 0.13, 0.27)
  grid('審判台的台階與台面', BEMA.x0 + 1.6, BEMA.x1 - 1.6, BEMA.z0 + 0.2, BEMA.z1 + 2.4, YW + 4, 0.14, 0.27)
  grid('石橋', BRIDGE.x0 + 0.2, BRIDGE.x1 - 0.2, BRIDGE.z0 + 0.5, BRIDGE.z1 - 0.5, BRIDGE.top + 2, 0.3)
  grid('上城大街（兩個城門之間）', -199, -74, -12.7, -7.3, YW + 3, 1.3)
  grid('墓室的地面（停屍台、矮台除外）', TOMB.room.x0 + 1.0, TOMB.room.x1 - 0.1, TOMB.room.z0 + 0.75, TOMB.room.z1 - 0.1, YQ + 1.5, 0.2)
  grid('墓門的門檻', TOMB.door.x0, TOMB.door.x1, TOMB.door.z0 + 0.1, TOMB.door.z1 - 0.1, YQ + 1.5, 0.1)
  grid('墓前小院（滾石除外）', TOMB.court.x0 + 0.7, TOMB.court.x1 - 0.1, TOMB.court.z0 + 0.1, TOMB.court.z1 - 0.1, YQ + 1.5, 0.2)
  grid('油醡洞的地面', 80.2, 84.5, -25.8, -23.5, YG + 1.5, 0.25)
  return regions.map(({ name, pts, tol }) => {
    let max = 0
    let bad = 0
    let worst: [number, number, number] | null = null
    for (const [x, y, z] of pts) {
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
