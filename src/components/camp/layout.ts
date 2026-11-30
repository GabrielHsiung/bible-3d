import { mulberry } from '../../rng'
import { campTents } from '../World'

/**
 * 營地生活道具的佈置（位置為推測）：依每頂帳棚的方向，在門前生火、旁邊放陶罐和柴堆、
 * 再遠一點晾布；帳棚之間的空地圍羊圈。Atmosphere 的炊煙也讀這份資料。
 * 座標單位：公尺。帳棚開口朝本地 +z（世界方向 = (sin r, cos r)）。
 */
export interface Prop {
  x: number
  z: number
  r: number
  s: number
  c: number // 顏色變化 0..1
}
export interface CampLayout {
  fires: Prop[]
  jars: Prop[]
  wood: Prop[]
  racks: Prop[]
  cloths: Prop[]
  rugs: Prop[]
  pens: Prop[]
  sheep: Prop[]
}

const cache = new Map<string, CampLayout>()

export function campLayout(C: number, radius: number): CampLayout {
  const key = `${C}:${radius}`
  const hit = cache.get(key)
  if (hit) return hit
  const rnd = mulberry(7)
  const tents = campTents(C)
  const out: CampLayout = { fires: [], jars: [], wood: [], racks: [], cloths: [], rugs: [], pens: [], sheep: [] }
  const courtX = 50 * C + 4
  const courtZ = 25 * C + 4
  // 會幕院子、往東門的路要空著
  const free = (x: number, z: number) => !(Math.abs(x) < courtX && Math.abs(z) < courtZ) && !(x > 0 && Math.abs(z) < 7)
  for (const t of tents) {
    const d = Math.hypot(t.x, t.z)
    if (d > radius) continue
    const fx = Math.sin(t.r)
    const fz = Math.cos(t.r)
    const sx = Math.cos(t.r)
    const sz = -Math.sin(t.r)
    const at = (f: number, s: number) => [t.x + fx * f + sx * s, t.z + fz * f + sz * s] as const
    // 門前的地毯
    if (rnd() < 0.55) {
      const [x, z] = at(t.s * 0.8 + 0.9, (rnd() - 0.5) * t.s * 0.6)
      if (free(x, z)) out.rugs.push({ x, z, r: t.r + (rnd() - 0.5) * 0.3, s: 0.8 + rnd() * 0.5, c: rnd() })
    }
    // 火塘與炊煙
    if (rnd() < 0.34) {
      const [x, z] = at(t.s * 0.8 + 2.6, (rnd() - 0.5) * t.s)
      if (free(x, z)) out.fires.push({ x, z, r: rnd() * 6.28, s: 0.9 + rnd() * 0.3, c: rnd() })
    }
    // 陶罐（帳棚側邊，兩三個一組）
    if (rnd() < 0.7) {
      const n = 1 + Math.floor(rnd() * 4)
      const side = rnd() < 0.5 ? -1 : 1
      const [bx, bz] = at(t.s * 0.45, side * (t.s * 1.02 + 0.3))
      for (let i = 0; i < n; i++) {
        const x = bx + (rnd() - 0.5) * 1.1
        const z = bz + (rnd() - 0.5) * 1.1
        if (free(x, z)) out.jars.push({ x, z, r: rnd() * 6.28, s: 0.6 + rnd() * 0.65, c: rnd() })
      }
    }
    // 柴堆
    if (rnd() < 0.35) {
      const side = rnd() < 0.5 ? -1 : 1
      const [x, z] = at(-t.s * 0.1, side * (t.s * 1.05 + 1.2))
      if (free(x, z)) out.wood.push({ x, z, r: t.r + (rnd() - 0.5) * 0.6, s: 0.8 + rnd() * 0.5, c: rnd() })
    }
    // 晾布的架子
    if (rnd() < 0.24) {
      const [x, z] = at(t.s * 0.8 + 4.5, (rnd() - 0.5) * t.s * 1.5)
      if (free(x, z)) {
        const r = t.r + Math.PI / 2 + (rnd() - 0.5) * 0.5
        out.racks.push({ x, z, r, s: 1, c: 0 })
        // 繩長 3.2 m，掛 2–3 塊布
        const n = 2 + Math.floor(rnd() * 2)
        for (let i = 0; i < n; i++) {
          const off = -1.1 + (i + 0.5) * (2.2 / n) + (rnd() - 0.5) * 0.2
          out.cloths.push({ x: x + Math.sin(r) * off, z: z + Math.cos(r) * off, r, s: 0.7 + rnd() * 0.4, c: rnd() })
        }
      }
    }
  }
  // 羊圈：找帳棚之間的空地
  let tries = 0
  while (out.pens.length < 9 && tries < 400) {
    tries++
    const a = rnd() * Math.PI * 2
    const d = 52 + rnd() * (radius - 60)
    const x = Math.cos(a) * d
    const z = Math.sin(a) * d
    if (!free(x, z) || Math.abs(x) < courtX + 6) continue
    if (tents.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 64)) continue
    if (out.pens.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 400)) continue
    const pen: Prop = { x, z, r: rnd() * 6.28, s: 3.6 + rnd() * 1.4, c: 0 }
    out.pens.push(pen)
    const n = 6 + Math.floor(rnd() * 8)
    for (let i = 0; i < n; i++) {
      const rr = Math.sqrt(rnd()) * (pen.s - 0.9)
      const aa = rnd() * Math.PI * 2
      out.sheep.push({ x: x + Math.cos(aa) * rr, z: z + Math.sin(aa) * rr, r: rnd() * 6.28, s: 0.85 + rnd() * 0.3, c: rnd() })
    }
  }
  cache.set(key, out)
  return out
}
