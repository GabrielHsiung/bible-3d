/**
 * 營地的佈置（公尺；會幕在原點，x 向東、z 向南）：
 * 十二支派按民數記 2 章在四方安營，每方三個支派（領頭的在中間），帳棚數依人數比例；
 * 利未人（民 3 章）在院子四圍的近處。全部用固定亂數種子產生，畫質只影響密度。
 */
import type { Quality } from '../../store'
import { mulberry } from '../../rng'
import { LEVITES, TRIBES, type Side } from './data'

export interface TentP {
  x: number
  z: number
  r: number
  s: number
  /** 0–11 支派、12–15 利未人 */
  g: number
  /** 起行的次序（民 10:14–28） */
  order: number
  /** 拆帳棚的先後 0–1 */
  delay: number
  dark: number
}
export interface FireP {
  x: number
  z: number
  s: number
  order: number
}
export interface PersonP {
  x: number
  z: number
  r: number
  h: number
  color: number
  order: number
  delay: number
}
export interface BannerP {
  x: number
  z: number
  r: number
  big: boolean
  color: string
  g: number
}
export interface Layout {
  tents: TentP[]
  fires: FireP[]
  people: PersonP[]
  banners: BannerP[]
  pennants: { x: number; z: number; r: number; color: string }[]
  /** 每個支派區塊的中心（給 HUD：靠近時顯示是哪個支派） */
  blocks: { g: number; x: number; z: number; hx: number; hz: number }[]
}

const SIDE_V: Record<Side, { o: [number, number]; l: [number, number] }> = {
  E: { o: [1, 0], l: [0, 1] },
  S: { o: [0, 1], l: [-1, 0] },
  W: { o: [-1, 0], l: [0, -1] },
  N: { o: [0, -1], l: [1, 0] },
}
const SPACING: Record<Quality, number> = { high: 7.2, medium: 8.8, low: 11.5 }
const FIRE_P: Record<Quality, number> = { high: 0.3, medium: 0.24, low: 0.18 }
const PEOPLE: Record<Quality, number> = { high: 1700, medium: 1000, low: 520 }

const UNDYED = ['#d2c5a8', '#c7b896', '#bcaa88', '#b09d7e', '#a38f72', '#8d7a60', '#cabd9f', '#71604c', '#5d5248', '#9b8a74', '#7e6a54', '#d8cdb5']
const DYED = ['#3d5274', '#7a3b33', '#8f6a3a', '#5a4a6a']
export const hex = (s: string) => parseInt(s.slice(1), 16)

/** 出生點旁的營火（猶大營前排；公尺）：這一小塊不放帳棚 */
export const HERO_FIRE: [number, number] = [124, 20]

/** 院子（100×50 肘）的一半，公尺 */
export const court = (C: number) => ({ hx: 50 * C, hz: 25 * C })

const cache = new Map<string, Layout>()
export function campLayout(C: number, q: Quality): Layout {
  const key = `${C}:${q}`
  const hit = cache.get(key)
  if (hit) return hit
  const rnd = mulberry(902)
  const sp = SPACING[q]
  const out: Layout = { tents: [], fires: [], people: [], banners: [], pennants: [], blocks: [] }
  const { hx, hz } = court(C)
  // 民 2:2「對著會幕的四圍」（希伯來文 mineged：在對面、隔一段距離）：四方的營與利未人之間留一段空地（距離是推測）
  const R0 = 116
  const LANE = 72
  const GAP = 7
  const push = (x: number, z: number, faceX: number, faceZ: number, g: number, order: number, s: number) => {
    const r = Math.atan2(faceX, faceZ) + (rnd() - 0.5) * 0.5
    out.tents.push({ x, z, r, s, g, order, delay: rnd(), dark: rnd() })
    if (rnd() < FIRE_P[q]) {
      const d = s * 0.9 + 2.2
      out.fires.push({ x: x + Math.sin(r) * d + (rnd() - 0.5), z: z + Math.cos(r) * d + (rnd() - 0.5), s: 0.85 + rnd() * 0.35, order })
    }
  }
  // ---- 十二支派 ----
  TRIBES.forEach((t, gi) => {
    const v = SIDE_V[t.side]
    const depth = 40 + (t.pop / 74600) * 150
    const l0 = t.lane * LANE - LANE / 2 + GAP / 2
    const l1 = t.lane * LANE + LANE / 2 - GAP / 2
    const cx = v.o[0] * (R0 + depth / 2) + v.l[0] * (t.lane * LANE)
    const cz = v.o[1] * (R0 + depth / 2) + v.l[1] * (t.lane * LANE)
    out.blocks.push({ g: gi, x: cx, z: cz, hx: Math.abs(v.o[0]) * depth / 2 + Math.abs(v.l[0]) * LANE / 2, hz: Math.abs(v.o[1]) * depth / 2 + Math.abs(v.l[1]) * LANE / 2 })
    let n = 0
    for (let o = R0 + 3; o < R0 + depth; o += sp) {
      for (let l = l0 + 2; l < l1 - 1; l += sp) {
        // 往會幕的大路（四條軸線）空著
        if (Math.abs(l) < 6) continue
        const jo = o + (rnd() - 0.5) * sp * 0.4
        const jl = l + (rnd() - 0.5) * sp * 0.4 + ((Math.floor(o / sp) % 2) * sp) / 2
        if (jl > l1 - 1) continue
        const x = v.o[0] * jo + v.l[0] * jl
        const z = v.o[1] * jo + v.l[1] * jl
        if (Math.hypot(x - HERO_FIRE[0] - 3, z - HERO_FIRE[1]) < 8.5) continue
        push(x, z, -v.o[0], -v.o[1], gi, t.order, 2.3 + rnd() * 1.4)
        n++
        if (n % 13 === 5) out.pennants.push({ x: x + v.l[0] * 2.6, z: z + v.l[1] * 2.6, r: Math.atan2(v.l[0], v.l[1]), color: t.color })
      }
    }
    // 支派的旗號：在區塊靠會幕的那一邊
    const bx = v.o[0] * (R0 - 3) + v.l[0] * (t.lane * LANE + (t.lane === 0 ? 10 : 0))
    const bz = v.o[1] * (R0 - 3) + v.l[1] * (t.lane * LANE + (t.lane === 0 ? 10 : 0))
    out.banners.push({ x: bx, z: bz, r: Math.atan2(v.l[0], v.l[1]), big: false, color: t.color, g: gi })
    // 每一方的纛（領頭支派，民 2:3）
    if (t.lane === 0) out.banners.push({ x: v.o[0] * (R0 - 5) + v.l[0] * -8, z: v.o[1] * (R0 - 5) + v.l[1] * -8, r: Math.atan2(v.l[0], v.l[1]), big: true, color: t.color, g: gi })
  })
  // ---- 利未人：院子四圍的近處 ----
  LEVITES.forEach((lv, li) => {
    const v = SIDE_V[lv.side]
    const inner = (lv.side === 'E' || lv.side === 'W' ? hx : hz) + 11
    const span = (lv.side === 'E' || lv.side === 'W' ? hz : hx) + 22
    const rows = lv.side === 'E' ? 2 : 3
    const lsp = sp * 0.95
    for (let k = 0; k < rows; k++) {
      const o = inner + k * lsp
      for (let l = -span; l <= span; l += lsp) {
        if (Math.abs(l) < 8) continue
        const jl = l + (rnd() - 0.5) * 1.2 + (k % 2) * lsp * 0.5
        const x = v.o[0] * (o + (rnd() - 0.5) * 1.2) + v.l[0] * jl
        const z = v.o[1] * (o + (rnd() - 0.5) * 1.2) + v.l[1] * jl
        push(x, z, -v.o[0], -v.o[1], 12 + li, lv.order, 2.4 + rnd() * 1.1)
      }
    }
  })
  // ---- 人：大多在營火旁，面向火柱；其餘在帳棚門口 ----
  const want = PEOPLE[q]
  const fires = out.fires
  let guard = 0
  while (out.people.length < want && guard++ < want * 4) {
    const useFire = rnd() < 0.72 && fires.length > 0
    let x: number
    let z: number
    let order: number
    if (useFire) {
      const f = fires[Math.floor(rnd() * fires.length)]
      const a = rnd() * Math.PI * 2
      const d = 1.3 + rnd() * 1.4
      x = f.x + Math.cos(a) * d
      z = f.z + Math.sin(a) * d
      order = f.order
    } else {
      const t = out.tents[Math.floor(rnd() * out.tents.length)]
      const d = t.s * 0.85 + 0.8 + rnd() * 1.5
      x = t.x + Math.sin(t.r) * d + (rnd() - 0.5) * 2
      z = t.z + Math.cos(t.r) * d + (rnd() - 0.5) * 2
      order = t.order
    }
    if (Math.abs(x) < hx + 2 && Math.abs(z) < hz + 2) continue
    const i = out.people.length
    const hh = (i * 2654435761) >>> 0
    const col = hh / 4294967296 < 0.16 ? DYED[i % DYED.length] : UNDYED[(i * 7 + (i >> 2)) % UNDYED.length]
    const kid = rnd() < 0.16
    // 面向會幕上方的火柱
    out.people.push({ x, z, r: Math.atan2(-x, -z) + (rnd() - 0.5) * 0.5, h: kid ? 0.62 + rnd() * 0.12 : 0.92 + rnd() * 0.16, color: hex(col), order, delay: rnd() })
  }
  cache.set(key, out)
  return out
}

/** 某個位置在哪個支派的區塊（給 HUD） */
export function blockAt(l: Layout, x: number, z: number) {
  for (const b of l.blocks) if (Math.abs(x - b.x) < b.hx && Math.abs(z - b.z) < b.hz) return b.g
  return -1
}
