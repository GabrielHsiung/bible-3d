/**
 * 牲畜群：一種動物一個 InstancedMesh（一次 draw call），在範圍內走動、低頭吃草、站著甩尾。
 * 會幕、希律聖殿都可以用：<Herd kind="sheep" animals={...} bounds={[x0, z0, x1, z1]} />
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { animalGeometry, type AnimalKind } from './geo'
import { animalMaterials } from './material'

export interface HerdAnimal {
  x: number
  z: number
  yaw?: number
  /** 毛色（乘上頂點色）；預設白 */
  tint?: string
  scale?: number
  /** 這一隻的地面高度（例如疊起來的鴿籠裡）；沒給就用 Herd 的 y */
  y?: number
}

export interface HerdProps {
  kind: AnimalKind
  animals: HerdAnimal[]
  /** 活動範圍（矩形 x0, z0, x1, z1）；沒給就在原地 radius 公尺內 */
  bounds?: [number, number, number, number]
  radius?: number
  /** 地面高度：常數或函式 */
  y?: number | ((x: number, z: number) => number)
  /** 走路速度（公尺／秒） */
  speed?: number
  /** 0 = 拴著（只低頭、轉頭、甩尾），1 = 自由走動 */
  activity?: number
  castShadow?: boolean
}

const SPACING: Record<AnimalKind, number> = { ox: 1.5, sheep: 0.62, goat: 0.55, dove: 0.22 }
/** 步伐相位每公尺前進的弧度（腿越短步頻越快） */
const STRIDE: Record<AnimalKind, number> = { ox: 4.2, sheep: 9, goat: 9, dove: 40 }

interface St {
  x: number
  z: number
  yaw: number
  tx: number
  tz: number
  mode: 0 | 1 | 2 // 0 吃草 1 走 2 站
  timer: number
  ph: number
  walk: number
  graze: number
  seed: number
  hop: number
}

/** 為一群 InstancedMesh 建立共用頂點、各自的 aAnim */
export function herdGeometry(kind: AnimalKind, n: number) {
  const base = animalGeometry(kind)
  const g = new THREE.BufferGeometry()
  for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k])
  const anim = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)
  anim.setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('aAnim', anim)
  g.boundingSphere = base.boundingSphere!.clone()
  return { g, anim }
}

export function Herd({ kind, animals, bounds, radius = 2, y = 0, speed, activity = 1, castShadow = true }: HerdProps) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const n = animals.length
  const { g, anim } = useMemo(() => herdGeometry(kind, n), [kind, n])
  const mats = animalMaterials(kind)
  const sp = speed ?? (kind === 'ox' ? 0.55 : kind === 'dove' ? 0.3 : 0.45)
  const st = useMemo<St[]>(
    () =>
      animals.map((a, i) => {
        const seed = ((i * 0.6180339 + 0.13) % 1) + 0.0001
        return { x: a.x, z: a.z, yaw: a.yaw ?? seed * 6.28, tx: a.x, tz: a.z, mode: (i % 3 === 0 ? 2 : 0) as 0 | 2, timer: 1 + seed * 8, ph: seed * 6.28, walk: 0, graze: i % 3 === 0 ? 0 : 1, seed, hop: 0 }
      }),
    [animals],
  )
  const home = useMemo(() => animals.map((a) => [a.x, a.z] as [number, number]), [animals])
  const groundY = typeof y === 'function' ? y : () => y

  useEffect(() => {
    const m = ref.current
    if (!m) return
    const c = new THREE.Color()
    animals.forEach((a, i) => m.setColorAt(i, c.set(a.tint ?? '#ffffff')))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [animals])

  const o = useMemo(() => new THREE.Object3D(), [])
  const rnd = useRef(12345)
  useFrame((state, rawDt) => {
    const m = ref.current
    if (!m) return
    const dt = Math.min(rawDt, 0.1)
    const t = state.clock.elapsedTime
    mats.uniforms.uTime.value = t
    const r = () => ((rnd.current = (rnd.current * 16807) % 2147483647) / 2147483647)
    const minD = SPACING[kind]
    const arr = anim.array as Float32Array
    for (let i = 0; i < n; i++) {
      const s = st[i]
      s.timer -= dt
      if (s.timer <= 0) {
        if (s.mode === 1) {
          // 到不了目標就停下來吃草
          s.mode = r() < 0.75 ? 0 : 2
          s.timer = 4 + r() * 10
        } else if (activity > 0 && r() < 0.6 * activity) {
          let tx = s.x
          let tz = s.z
          if (bounds) {
            tx = bounds[0] + minD + r() * (bounds[2] - bounds[0] - minD * 2)
            tz = bounds[1] + minD + r() * (bounds[3] - bounds[1] - minD * 2)
            // 不要走太遠：往目標走一小段
            const dx = tx - s.x
            const dz = tz - s.z
            const d = Math.hypot(dx, dz)
            const lim = kind === 'ox' ? 3 : 2.5
            if (d > lim) {
              tx = s.x + (dx / d) * lim
              tz = s.z + (dz / d) * lim
            }
          } else {
            const a = r() * Math.PI * 2
            const rr = r() * radius
            tx = home[i][0] + Math.cos(a) * rr
            tz = home[i][1] + Math.sin(a) * rr
          }
          s.tx = tx
          s.tz = tz
          s.mode = 1
          s.timer = 12
        } else {
          s.mode = s.mode === 0 ? 2 : 0
          s.timer = 3 + r() * 8
        }
      }
      let moving = false
      if (s.mode === 1) {
        const dx = s.tx - s.x
        const dz = s.tz - s.z
        const d = Math.hypot(dx, dz)
        if (d < 0.1) {
          s.mode = 0
          s.timer = 4 + r() * 8
        } else {
          // 先轉向再走
          const want = Math.atan2(dx, dz)
          let da = want - s.yaw
          while (da > Math.PI) da -= Math.PI * 2
          while (da < -Math.PI) da += Math.PI * 2
          s.yaw += da * Math.min(1, dt * 2.2)
          const go = Math.max(0, Math.cos(da)) * sp * Math.min(1, d * 2)
          s.x += Math.sin(s.yaw) * go * dt
          s.z += Math.cos(s.yaw) * go * dt
          s.ph += go * dt * STRIDE[kind]
          moving = go > 0.05
        }
      }
      // 彼此推開（不重疊）
      for (let j = i + 1; j < n; j++) {
        const q = st[j]
        const dx = q.x - s.x
        const dz = q.z - s.z
        const d2 = dx * dx + dz * dz
        if (d2 < minD * minD && d2 > 1e-6) {
          const d = Math.sqrt(d2)
          const push = ((minD - d) / d) * 0.5 * Math.min(1, dt * 4)
          s.x -= dx * push
          s.z -= dz * push
          q.x += dx * push
          q.z += dz * push
        }
      }
      if (bounds) {
        s.x = Math.min(bounds[2] - minD * 0.6, Math.max(bounds[0] + minD * 0.6, s.x))
        s.z = Math.min(bounds[3] - minD * 0.6, Math.max(bounds[1] + minD * 0.6, s.z))
      }
      const k = 1 - Math.exp(-dt * 3)
      s.walk += ((moving ? 1 : 0) - s.walk) * k
      s.graze += ((s.mode === 0 ? 1 : 0) - s.graze) * (1 - Math.exp(-dt * 1.5))
      if (!moving && s.walk < 0.05) s.ph += dt * 0.2 // 站著時重心微移
      const sc = animals[i].scale ?? 1
      let yy = animals[i].y ?? groundY(s.x, s.z)
      if (kind === 'dove') {
        // 鴿子小跳步
        s.hop = moving ? Math.abs(Math.sin(s.ph * 0.5)) * 0.03 : 0
        yy += s.hop
      }
      o.position.set(s.x, yy, s.z)
      o.rotation.set(0, s.yaw, 0)
      o.scale.setScalar(sc)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      const b = i * 4
      arr[b] = s.ph
      arr[b + 1] = kind === 'dove' ? 0 : s.walk
      arr[b + 2] = s.graze
      arr[b + 3] = s.seed
    }
    m.instanceMatrix.needsUpdate = true
    anim.needsUpdate = true
    m.computeBoundingSphere()
  })
  return <instancedMesh ref={ref} args={[g, mats.material, n]} customDepthMaterial={mats.depth} castShadow={castShadow} receiveShadow />
}

/** 在空中盤旋的鴿群（搧翅、滑翔、傾斜轉彎） */
export function DoveFlight({ centers, count = 40, seed = 1 }: { centers: [number, number, number][]; count?: number; seed?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const { g, anim } = useMemo(() => herdGeometry('dove', count), [count])
  const mats = animalMaterials('dove')
  const birds = useMemo(() => {
    let s = seed * 9301 + 49297
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    return Array.from({ length: count }, (_, i) => {
      const c = centers[i % centers.length]
      return { c, r: 10 + r() * 22, h: c[1] + r() * 10, w: (0.22 + r() * 0.15) * (r() < 0.5 ? 1 : -1), ph: r() * 6.28, fl: r() * 6.28, sd: r() }
    })
  }, [centers, count, seed])
  const o = useMemo(() => new THREE.Object3D(), [])
  useFrame((state) => {
    const m = ref.current
    if (!m) return
    const t = state.clock.elapsedTime
    mats.uniforms.uTime.value = t
    const arr = anim.array as Float32Array
    birds.forEach((b, i) => {
      const a = t * b.w + b.ph
      const x = b.c[0] + Math.cos(a) * b.r
      const z = b.c[2] + Math.sin(a) * b.r * 0.8
      const yy = b.h + Math.sin(a * 2.3 + b.sd * 5) * 1.6
      o.position.set(x, yy, z)
      // 朝切線方向飛，往圓心傾斜
      const vx = -Math.sin(a) * b.w
      const vz = Math.cos(a) * b.w * 0.8
      o.rotation.set(0, Math.atan2(vx, vz), 0)
      o.rotateZ(-Math.sign(b.w) * 0.45)
      o.scale.setScalar(1.15)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      // 搧幾下、滑翔一段
      const glide = Math.sin(t * 0.7 + b.sd * 20) > 0.55
      const k = i * 4
      arr[k] = glide ? 0.35 : t * 15 + b.fl
      arr[k + 1] = 1
      arr[k + 2] = 0
      arr[k + 3] = b.sd
    })
    m.instanceMatrix.needsUpdate = true
    anim.needsUpdate = true
    m.computeBoundingSphere()
  })
  return <instancedMesh ref={ref} args={[g, mats.material, count]} customDepthMaterial={mats.depth} castShadow />
}
