/**
 * 自動可走性測試：用與遊戲相同的碰撞體（buildAll + 近處地形）與相同的角色控制器參數（walkcfg），
 * 沿朝聖路線一段一段走，記錄每段是否到達、卡在哪裡。
 * 在 Node 執行：node src/scenes/Herod/test/run-walk.mjs（用 vite 打包後跑，不需要瀏覽器）。
 */
import type RAPIER_T from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh'
import { buildAll } from '../build'
import { nearTerrain } from '../terrain'
import { CTRL, RUN } from '../walkcfg'
import { AZ, CHEL, DG, PRIEST_LINE, SOREG, SPAWN, TUNNEL_N, WC, Y1, Y2, cx, cz, southZ, tunnelY } from '../data'

export interface Seg {
  name: string
  to: [number, number]
  /** 到達後腳底應在的高度 */
  y: number
}

const wcMid = cx((WC.w + WC.e) / 2)
/** 朝聖路線：下城街道 → 南側台階 → 雙門通道 → 外邦人院 → 赫爾南台階 → 婦女院 → 十五級台階 → 尼迦挪門 → 以色列人院 */
export const ROUTE: { start: [number, number]; segs: Seg[] } = {
  start: [SPAWN[0], SPAWN[2]],
  segs: [
    { name: '下城街道 → 南側台階底', to: [-22, 266], y: -19.5 },
    { name: '南側台階（30 級）→ 戶勒門前廣場', to: [DG.x + 3, 236], y: -13 },
    { name: '廣場 → 雙門門洞', to: [DG.x + 3, southZ(DG.x) - 2], y: tunnelY(southZ(DG.x) - 2) },
    { name: '斜坡通道（皇家柱廊底下）→ 外邦人院', to: [DG.x + 3, TUNNEL_N - 6], y: 0 },
    { name: '外邦人院 → 矮欄南缺口', to: [wcMid, cz(AZ.half + CHEL) + 12], y: 0 },
    { name: '赫爾南台階（12 級）→ 婦女院南門', to: [wcMid, cz(WC.half) + 2], y: Y1 },
    { name: '穿過南門 → 婦女院中央', to: [wcMid - 4, 6], y: Y1 },
    { name: '婦女院 → 十五級半圓台階底', to: [cx(AZ.e) + 16, 0], y: Y1 },
    { name: '十五級台階 → 尼迦挪門', to: [cx(AZ.e) + 3.5, 0], y: Y2 },
    { name: '穿過尼迦挪門 → 以色列人院（祭司院欄杆前）', to: [cx(PRIEST_LINE) + 1.3, 0.5], y: Y2 },
    // 第二條路：從婦女院東門出去，走東邊的赫爾台階回外院，再從北邊台階上來
    { name: '以色列人院 → 下十五級台階', to: [cx(AZ.e) + 16, -1], y: Y1 },
    { name: '婦女院 → 東門（美門）', to: [cx(WC.e) + 3, 0], y: Y1 },
    { name: '赫爾東台階 → 外邦人院（矮欄外）', to: [cx(SOREG.e) + 5, 0], y: 0 },
    { name: '繞過赫爾東北角', to: [cx(SOREG.e) + 5, -cz(SOREG.half) - 6], y: 0 },
    { name: '外邦人院 → 赫爾北台階底', to: [wcMid, -(cz(AZ.half + CHEL) + 12)], y: 0 },
    { name: '赫爾北台階 → 婦女院北門 → 院中', to: [wcMid, -cz(WC.half) - 2], y: Y1 },
    { name: '北門 → 婦女院中央', to: [wcMid + 4, -6], y: Y1 },
  ],
}

export interface SegResult {
  name: string
  ok: boolean
  time: number
  end: [number, number, number]
  stuck?: [number, number, number]
  note?: string
}

function makeWorld(R: typeof RAPIER_T, built: ReturnType<typeof buildAll>) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  // 建築碰撞（與 World.tsx 的 Architecture 相同）
  const fixed = world.createRigidBody(R.RigidBodyDesc.fixed())
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  for (const c of built.parts.cols) {
    if (c.k === 'box') {
      e.set(c.rx ?? 0, c.ry ?? 0, 0, 'YXZ')
      q.setFromEuler(e)
      world.createCollider(R.ColliderDesc.cuboid(c.h[0], c.h[1], c.h[2]).setTranslation(c.p[0], c.p[1], c.p[2]).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }), fixed)
    } else if (c.k === 'cyl') {
      world.createCollider(R.ColliderDesc.cylinder(c.hh, c.r).setTranslation(c.p[0], c.p[1], c.p[2]), fixed)
    } else {
      const d = R.ColliderDesc.convexHull(new Float32Array(c.pts))
      if (d) world.createCollider(d, fixed)
    }
  }
  const near = nearTerrain()
  world.createCollider(R.ColliderDesc.trimesh(new Float32Array(near.attributes.position.array), new Uint32Array(near.index!.array)), fixed)
  return { world, near }
}

export function runWalk(R: typeof RAPIER_T): SegResult[] {
  const built = buildAll()
  const { world } = makeWorld(R, built)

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
  // 先落地
  for (let i = 0; i < 120; i++) tick(0, 0)

  const out: SegResult[] = []
  for (const s of ROUTE.segs) {
    let t = 0
    let lastCheck = 0
    let lastPos = body.translation()
    let res: SegResult | null = null
    while (t < 240) {
      const p = body.translation()
      const dx = s.to[0] - p.x
      const dz = s.to[1] - p.z
      const d = Math.hypot(dx, dz)
      if (d < 0.6) {
        for (let i = 0; i < 30; i++) tick(0, 0)
        const f = body.translation()
        const fy = f.y - CTRL.footOff
        const ok = Math.abs(fy - s.y) < 0.5
        res = { name: s.name, ok, time: +t.toFixed(1), end: [+f.x.toFixed(2), +fy.toFixed(2), +f.z.toFixed(2)], note: ok ? undefined : `高度 ${fy.toFixed(2)}，應為 ${s.y.toFixed(2)}` }
        break
      }
      const v = Math.min(RUN, d * 4)
      tick((dx / d) * v, (dz / d) * v)
      t += dt
      if (t - lastCheck > 3) {
        const now = body.translation()
        if (Math.hypot(now.x - lastPos.x, now.z - lastPos.z) < 0.5) {
          res = { name: s.name, ok: false, time: +t.toFixed(1), end: [+now.x.toFixed(2), +(now.y - CTRL.footOff).toFixed(2), +now.z.toFixed(2)], stuck: [+now.x.toFixed(2), +(now.y - CTRL.footOff).toFixed(2), +now.z.toFixed(2)], note: '卡住' }
          break
        }
        lastCheck = t
        lastPos = now
      }
    }
    if (!res) {
      const f = body.translation()
      res = { name: s.name, ok: false, time: 240, end: [f.x, f.y - CTRL.footOff, f.z], note: '逾時' }
    }
    out.push(res)
    if (!res.ok) {
      // 卡住就傳送到下一段的起點，繼續測後面
      body.setTranslation({ x: s.to[0], y: s.y + CTRL.footOff + 0.3, z: s.to[1] }, true)
      body.setNextKinematicTranslation({ x: s.to[0], y: s.y + CTRL.footOff + 0.3, z: s.to[1] })
      vy = 0
      for (let i = 0; i < 60; i++) tick(0, 0)
    }
  }
  return out
}

/**
 * 畫面與碰撞是否一致：在台階、門口、通道取樣，從上往下各打一條射線到「畫面的幾何」與「碰撞體」，比較高度差。
 * 回傳每一區的最大差與超過 15 cm 的點數。
 */
export function checkSurfaces(R: typeof RAPIER_T) {
  const built = buildAll()
  const { world, near } = makeWorld(R, built)
  world.step()
  const meshes: THREE.Mesh[] = []
  for (const [k, g] of built.geos) if (k !== 'tile' && k !== 'wood') meshes.push(new THREE.Mesh(g))
  meshes.push(new THREE.Mesh(built.cutGeo), new THREE.Mesh(near))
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
  const wcMid = cx((WC.w + WC.e) / 2)
  const hz = cz(AZ.half + CHEL)
  const regions: { name: string; pts: [number, number, number][] }[] = []
  const grid = (name: string, x0: number, x1: number, z0: number, z1: number, y: number | ((z: number) => number), st = 0.5) => {
    const pts: [number, number, number][] = []
    for (let x = x0; x <= x1; x += st) for (let z = z0; z <= z1; z += st) pts.push([x, typeof y === 'number' ? y : y(z), z])
    regions.push({ name, pts })
  }
  grid('南側台階（大）', -50, 10, 238.2, 261.8, -10, 1.0)
  grid('南側台階（三門前）', 30, 60, 238.2, 261.8, -10, 1.0)
  grid('戶勒門通道', DG.x - 5.5, DG.x + 5.5, TUNNEL_N + 1, southZ(DG.x) - 0.6, (z) => tunnelY(z) + 1.0, 0.7)
  grid('赫爾南台階', wcMid - 7.5, wcMid + 7.5, hz, hz + 8.4, 6, 0.35)
  grid('赫爾北台階', wcMid - 7.5, wcMid + 7.5, -hz - 8.4, -hz, 6, 0.35)
  grid('赫爾東台階', cx(WC.e + CHEL), cx(WC.e + CHEL) + 8.4, -7.5, 7.5, 6, 0.35)
  grid('十五級台階（門樓之間與前方）', cx(AZ.e) + 1.6, cx(AZ.e) + 13.6, -2.5, 2.5, 10, 0.3)
  grid('十五級台階（門樓外側）', cx(AZ.e) + 4, cx(AZ.e) + 13.6, 7.2, 11.6, 10, 0.3)
  grid('婦女院南門', wcMid - 2.4, wcMid + 2.4, cz(WC.half) - 3, cz(WC.half) + 2, 6, 0.4)
  grid('尼迦挪門', cx(AZ.e) - 2, cx(AZ.e) + 2, -2.4, 2.4, 10, 0.4)
  return regions.map(({ name, pts }) => {
    // 南側台階用斜面碰撞（寬窄交替，誤差上限約 19 cm）；半圓台階在級與級交界的取樣點允許一級高差
    const tol = name.startsWith('南側台階') ? 0.2 : name.startsWith('十五級') ? 0.27 : 0.15
    let max = 0
    let bad = 0
    let worst: [number, number, number] | null = null
    for (const [x, y, z] of pts) {
      // 雙門中間的門柱、通道中間的柱子：不是地面
      if (name === '戶勒門通道' && Math.abs(x - DG.x) < 1.0) continue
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
