/**
 * 物理互動手感（M 區塊）：草被踩動、布被推開、沙地腳印、揚塵、羊受驚、火被風吹偏。
 * <Interact> 要掛在 <NPCs> 後面（同一幀裡在 NPC 更新完位置之後才執行，羊群的位移才會疊上去）。
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { input, useStore } from '../../store'
import { FIRE_WIND } from '../sacred/Flame'
import { ACTOR_U, MAX_ACTORS, actors, updateTrail, type Actor } from './actors'
import { updateCurtains } from './cloth'
import { WIND, gustAt } from './wind'
import { Vegetation } from './Vegetation'
import { Footprints } from './Footprints'
import { CampCloth, LINES } from './CampCloth'

interface Npc {
  id: string
  bone: THREE.Bone
  x: number
  z: number
  vx: number
  vz: number
  init: boolean
}
interface Sheep {
  group: THREE.Object3D
  legs: THREE.Bone[]
  ox: number
  oz: number
  vx: number
  vz: number
  flee: number
  phase: number
}

const v = new THREE.Vector3()

/** 每幀更新：風、角色清單、互動貼圖、門簾彈簧、羊、火 */
function Driver({ C }: { C: number }) {
  const scene = useThree((s) => s.scene)
  const npcs = useRef(new Map<string, Npc>())
  const sheep = useRef(new Map<string, Sheep>())
  const scanT = useRef(0)
  const prevP = useRef({ x: input.player.x, z: input.player.z, vx: 0, vz: 0 })

  // 檢查用：網址有 ?feel 時把一些控制掛到 window（無頭瀏覽器截圖用）
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('feel')) return
    ;(window as unknown as Record<string, unknown>).__feel = {
      teleport: (x: number, z: number) => useStore.getState().teleportTo(x, z),
      yaw: (y: number) => {
        input.yaw = y
        input.lastLook = performance.now()
      },
      player: () => ({ ...input.player, speed: input.speed }),
      lines: () => LINES,
    }
  }, [])

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = clock.elapsedTime
    WIND.uWTime.value = t
    // 風力緩慢起伏（約 2 分鐘一個週期）
    WIND.uWStr.value = 0.85 + 0.25 * Math.sin(t * 0.05) + 0.1 * Math.sin(t * 0.13 + 1)

    // ---- 每 1.5 秒重新找一次場景裡的人、羊（只看骨架，不改 NPC 程式） ----
    scanT.current -= dt
    if (scanT.current <= 0) {
      scanT.current = 1.5
      const seenP = new Set<string>()
      const seenS = new Set<string>()
      scene.traverse((o) => {
        const sm = o as THREE.SkinnedMesh
        if (!sm.isSkinnedMesh || !sm.skeleton) return
        const sk = sm.skeleton
        const b0 = sk.bones[0]
        if (!b0) return
        if (b0.name === 'hips') {
          if (seenP.has(sk.uuid)) return
          seenP.add(sk.uuid)
          if (!npcs.current.has(sk.uuid)) npcs.current.set(sk.uuid, { id: sk.uuid, bone: b0, x: 0, z: 0, vx: 0, vz: 0, init: false })
        } else if (b0.name === 'body' && b0.parent) {
          if (seenS.has(sk.uuid)) return
          seenS.add(sk.uuid)
          if (!sheep.current.has(sk.uuid))
            sheep.current.set(sk.uuid, {
              group: b0.parent,
              legs: ['fl', 'fr', 'bl', 'br'].map((n) => sk.bones.find((b) => b.name === n)!).filter(Boolean),
              ox: 0,
              oz: 0,
              vx: 0,
              vz: 0,
              flee: 0,
              phase: Math.random() * 6,
            })
        }
      })
      for (const k of npcs.current.keys()) if (!seenP.has(k)) npcs.current.delete(k)
      for (const k of sheep.current.keys()) if (!seenS.has(k)) sheep.current.delete(k)
    }

    // ---- 玩家 ----
    const P = input.player
    const pp = prevP.current
    if (dt > 0) {
      const ivx = (P.x - pp.x) / dt
      const ivz = (P.z - pp.z) / dt
      const ok = Math.hypot(ivx, ivz) < 15
      pp.vx += ((ok ? ivx : 0) - pp.vx) * Math.min(1, dt * 10)
      pp.vz += ((ok ? ivz : 0) - pp.vz) * Math.min(1, dt * 10)
    }
    pp.x = P.x
    pp.z = P.z
    const list: (Actor & { d: number })[] = [{ id: 'player', x: P.x, z: P.z, vx: pp.vx, vz: pp.vz, speed: input.speed, player: true, d: 0 }]

    // ---- NPC：骨盆骨頭的世界位置 ----
    for (const n of npcs.current.values()) {
      if (!n.bone.parent) continue
      n.bone.getWorldPosition(v)
      if (!n.init) {
        n.x = v.x
        n.z = v.z
        n.init = true
      }
      const ivx = dt > 0 ? (v.x - n.x) / dt : 0
      const ivz = dt > 0 ? (v.z - n.z) / dt : 0
      const ok = Math.hypot(ivx, ivz) < 15
      n.vx += ((ok ? ivx : 0) - n.vx) * Math.min(1, dt * 6)
      n.vz += ((ok ? ivz : 0) - n.vz) * Math.min(1, dt * 6)
      n.x = v.x
      n.z = v.z
      const d = Math.hypot(v.x - P.x, v.z - P.z)
      if (d < 0.45) continue // 玩家自己的 Person
      if (d > 45) continue
      list.push({ id: n.id, x: v.x, z: v.z, vx: n.vx, vz: n.vz, speed: Math.hypot(n.vx, n.vz), player: false, d })
    }
    list.sort((a, b) => a.d - b.d)
    actors.length = 0
    const U = ACTOR_U.uActors.value
    for (let i = 0; i < MAX_ACTORS; i++) {
      const a = list[i]
      if (!a) {
        U[i].set(0, 0, 0, 0)
        continue
      }
      actors.push(a)
      // 半徑：跑步時推得比較遠；強度：站著不動時只壓住腳邊
      const moving = Math.min(1, a.speed / 1.5)
      U[i].set(a.x, a.z, 0.55 + 0.25 * moving, 0.55 + 0.45 * moving)
    }

    updateTrail(dt, P.x, P.z)
    updateCurtains(dt)

    // ---- 祭壇的火被風吹偏（祭壇在 (20, 0) 肘） ----
    const g = gustAt(20 * C, 0, t)
    const fl = Math.sin(t * 1.7) * 0.25 + Math.sin(t * 3.1 + 1) * 0.15
    FIRE_WIND.value.set(WIND.uWDir.value.x * (0.12 + 0.35 * g) - WIND.uWDir.value.y * fl * 0.1, WIND.uWDir.value.y * (0.12 + 0.35 * g) + WIND.uWDir.value.x * fl * 0.1)

    // ---- 羊群：有人快步靠近就散開一點，之後慢慢回到原本的位置 ----
    for (const s of sheep.current.values()) {
      const gp = s.group.position
      // NPC 程式剛把羊放在「原本的位置」，這裡疊上受驚的位移
      let fx = 0
      let fz = 0
      for (const a of actors) {
        const dx = gp.x + s.ox - a.x
        const dz = gp.z + s.oz - a.z
        const d = Math.hypot(dx, dz)
        const R = a.player ? 3.2 + Math.min(2, a.speed * 0.4) : 1.6
        if (d < R && d > 1e-3) {
          const k = (1 - d / R) * (a.player ? 1 + a.speed * 0.5 : 0.4)
          fx += (dx / d) * k
          fz += (dz / d) * k
        }
      }
      s.vx += (fx * 6 - s.ox * 0.35 - s.vx * 2.2) * dt
      s.vz += (fz * 6 - s.oz * 0.35 - s.vz * 2.2) * dt
      const sp = Math.hypot(s.vx, s.vz)
      if (sp > 2.6) {
        s.vx *= 2.6 / sp
        s.vz *= 2.6 / sp
      }
      s.ox += s.vx * dt
      s.oz += s.vz * dt
      const run = Math.min(1, sp / 1.2)
      s.flee += (run - s.flee) * Math.min(1, dt * 6)
      if (Math.abs(s.ox) + Math.abs(s.oz) < 1e-4 && s.flee < 0.01) continue
      gp.x += s.ox
      gp.z += s.oz
      if (s.flee > 0.02) {
        // 逃跑時面向逃跑方向、腳快速擺動（疊在原本的動畫上）
        const want = Math.atan2(s.vx, s.vz)
        let dy = want - s.group.rotation.y
        dy = Math.atan2(Math.sin(dy), Math.cos(dy))
        s.group.rotation.y += dy * s.flee
        s.phase += dt * 14 * s.flee
        const sw = Math.sin(s.phase) * 0.55 * s.flee
        s.legs.forEach((b, i) => (b.rotation.x += i === 0 || i === 3 ? sw : -sw))
      }
    }
  })
  return null
}

export function Interact({ C }: { C: number }) {
  const key = useMemo(() => 'feel' + C, [C])
  return (
    <group key={key}>
      <Vegetation C={C} />
      <CampCloth C={C} />
      <Footprints C={C} />
      <Driver C={C} />
    </group>
  )
}
