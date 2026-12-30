import { create } from 'zustand'

/**
 * 雲柱火柱（民 9:15–23）場景自己的狀態：時刻、播放速度、拔營的進度。
 * 每次掛上場景都由 reset() 重設。
 */

/** 拔營的階段：安營 → 雲彩收上去（號角）→ 拆帳棚 → 起行 → 雲彩停住 → 再安營 */
export type Journey = 'camped' | 'lift' | 'strike' | 'march' | 'stop' | 'pitch'

export const JOURNEY_NAME: Record<Journey, string> = {
  camped: '安營',
  lift: '雲彩從帳幕收上去',
  strike: '吹號・拆帳棚',
  march: '按著次序起行',
  stop: '雲彩停住',
  pitch: '就在那裏安營',
}

/** 拔營各段的長度（秒，真實時間；march 段以「行進時鐘」clock.march 走到 MARCH_END 為止） */
export const J_LEN = { lift: 7, strike: 11, march: 46, stop: 6, pitch: 9 }
/** 一次走多遠（公尺，往東；經文沒有寫距離，這是壓縮過的；取沙地貼圖週期 3.5 m 的整數倍） */
export const MARCH_D = 231
/** 每個人從出發到停下的行進時鐘長度；梯形速度曲線（前後 8% 加減速，中間等速） */
export const MARCH_W = 30
/** 行進時鐘走到這裡，最後一隊也到了 */
export const MARCH_END = 5 * 3.1 + 2.6 + MARCH_W + 1.5
/** 正常步速（公尺／秒） */
export const WALK_PACE = 1.35
/** 行進中等速段的速度（公尺／行進時鐘秒） */
export const MARCH_V = MARCH_D / MARCH_W / (1 - 0.08)
/**
 * 行進時鐘每真實秒走多少：
 * - 自動運鏡：時間壓縮（隊伍約 5 m/s，約為步速的 4 倍；腿的擺動頻率跟著實際速度，所以不會滑行）
 * - 跟著隊伍走：實際步速（按 ×6／×20 時加倍，玩家要跑步才跟得上）
 */
export function marchRate(follow: boolean, fast: number) {
  return follow ? (WALK_PACE / MARCH_V) * (fast > 1 ? 2 : 1) : 0.65
}

interface PState {
  /** 自動播放（時間流動） */
  playing: boolean
  /** 快轉倍數 */
  fast: number
  journey: Journey
  /** 顯示中的經文卡 id */
  card: string | null
  panel: boolean
  /** 走過的次數（每次再安營 +1） */
  legs: number
  /** 小時數（給 HUD 顯示；實際值在 clock.h） */
  hourShown: number
  /** 起行時「跟著隊伍走」（第三人稱自己走）；否則自動運鏡 */
  follow: boolean
  setFollow: (f: boolean) => void
  setPlaying: (p: boolean) => void
  setFast: (f: number) => void
  setJourney: (j: Journey) => void
  setCard: (c: string | null) => void
  setPanel: (o: boolean) => void
  setHourShown: (h: number) => void
  reset: () => void
}

const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams()

export const usePillar = create<PState>((set) => ({
  playing: !q.has('hour'),
  fast: 1,
  journey: 'camped',
  card: null,
  panel: false,
  legs: 0,
  hourShown: 16,
  follow: q.has('follow'),
  setFollow: (follow) => set({ follow }),
  setPlaying: (playing) => set({ playing }),
  setFast: (fast) => set({ fast }),
  setJourney: (journey) => set((s) => ({ journey, legs: journey === 'camped' && s.journey === 'pitch' ? s.legs + 1 : s.legs })),
  setCard: (card) => set((s) => (s.card === card ? s : { card, panel: false })),
  setPanel: (panel) => set({ panel }),
  setHourShown: (hourShown) => set((s) => (Math.abs(s.hourShown - hourShown) < 0.05 ? s : { hourShown })),
  reset: () => set({ playing: !q.has('hour'), fast: 1, journey: 'camped', card: null, panel: false, legs: 0, hourShown: initHour() }),
}))

function initHour() {
  const h = Number(q.get('hour'))
  return q.has('hour') && Number.isFinite(h) ? ((h % 24) + 24) % 24 : 16.2
}

/**
 * 每幀更新的值（放在模組層級，讓各元件在 useFrame 裡讀）。
 * - h：一天中的小時（0–24）
 * - day：太陽的亮度 0–1；fire：火柱的程度 0–1（黃昏從雲柱底部開始透出火光）
 * - jt：目前拔營階段經過的秒數；cloudX：雲柱往東移動了多少公尺；lift：雲柱升高多少公尺；cover：雲彩遮蓋帳幕的程度
 * - fold：帳棚收起的程度 0–1；march：百姓行進的進度（每個人再依次序延遲）
 * - shift：世界往西挪的總距離（再安營後把新營地挪回原點，地面與遠山跟著挪）
 */
export const clock = {
  h: initHour(),
  day: 1,
  fire: 0,
  dusk: 0,
  time: 0,
  jt: 0,
  cloudX: 0,
  lift: 0,
  cover: 1,
  fold: 0,
  tabFold: 0,
  march: 0,
  shift: 0,
  exposure: 1,
  /** 太陽方向（世界座標，指向太陽） */
  sun: [0, 1, 0] as [number, number, number],
}

export function resetClock() {
  clock.h = initHour()
  clock.jt = 0
  clock.cloudX = 0
  clock.lift = 0
  clock.cover = 1
  clock.fold = 0
  clock.tabFold = 0
  clock.march = 0
  clock.shift = 0
  clock.time = 0
}

/** 截圖用的固定鏡頭（window.__pillarShot(pos, look)；傳 null 取消） */
export const shotCam: { v: { pos: [number, number, number]; look: [number, number, number] } | null } = { v: null }

/** 太陽高度 → 白天、火柱的程度（純函式，HUD 也用） */
export const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** 火柱：17:30 起從底部透出火光，19:30 整個成為火柱；黎明 4:40 起轉回雲，6:40 完全是雲 */
export function fireAt(h: number) {
  if (h >= 12) return ss(17.4, 19.6, h)
  return 1 - ss(4.6, 6.7, h)
}
export function timeName(h: number) {
  if (h < 4.6) return '夜'
  if (h < 6.7) return '黎明'
  if (h < 10) return '早晨'
  if (h < 15) return '白日'
  if (h < 17.4) return '午後'
  if (h < 19.6) return '黃昏'
  return '夜'
}
