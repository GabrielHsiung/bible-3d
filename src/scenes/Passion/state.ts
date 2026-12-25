import { create } from 'zustand'

export type TodMode = 'auto' | 'night' | 'dawn'

/** 最後一週路線場景自己的狀態（每次掛上場景都重設） */
interface PState {
  near: string | null
  panel: boolean
  cutaway: boolean
  index: boolean
  area: string
  /** 時刻：自動（城內與城東是夜，出了西城門是清晨）、固定夜、固定清晨 */
  todMode: TodMode
  /** 目前是不是清晨（給 HUD 顯示；實際的光線在 tod.v 慢慢過渡） */
  dawn: boolean
  teleport: { at: [number, number, number]; look: [number, number, number]; n: number } | null
  seen: string[]
  setNear: (id: string | null) => void
  setPanel: (o: boolean) => void
  toggleCutaway: () => void
  setIndex: (o: boolean) => void
  setArea: (a: string) => void
  setTodMode: (m: TodMode) => void
  setDawn: (d: boolean) => void
  go: (at: [number, number, number], look: [number, number, number]) => void
  reset: () => void
}

const initTod = (): TodMode => {
  if (typeof location === 'undefined') return 'auto'
  const t = new URLSearchParams(location.search).get('tod')
  return t === 'night' || t === 'dawn' ? t : 'auto'
}

export const useP = create<PState>((set) => ({
  near: null,
  panel: false,
  cutaway: false,
  index: false,
  area: '',
  todMode: initTod(),
  dawn: false,
  teleport: null,
  seen: [],
  setNear: (near) =>
    set((s) => (s.near === near ? s : { near, panel: near ? s.panel : false, seen: near && !s.seen.includes(near) ? [...s.seen, near] : s.seen })),
  setPanel: (panel) => set({ panel }),
  toggleCutaway: () => set((s) => ({ cutaway: !s.cutaway, index: false })),
  setIndex: (index) => set({ index }),
  setArea: (area) => set((s) => (s.area === area ? s : { area })),
  setTodMode: (todMode) => set({ todMode }),
  setDawn: (dawn) => set((s) => (s.dawn === dawn ? s : { dawn })),
  go: (at, look) => set((s) => ({ teleport: { at, look, n: (s.teleport?.n ?? 0) + 1 }, index: false })),
  reset: () => set({ near: null, panel: false, cutaway: false, index: false, area: '', todMode: initTod(), dawn: false, teleport: null, seen: [] }),
}))

/**
 * 每幀更新的時刻值：v = 0 夜（滿月）、1 清晨（日出）。exposure 給後製用。
 * 放在模組層級是為了讓各個元件在 useFrame 裡讀；場景掛上時由 reset() 重設。
 */
export const tod = { v: 0, exposure: 2.0 }
export function resetTod() {
  const m = initTod()
  tod.v = m === 'dawn' ? 1 : 0
}

/** 會動的火（火把隊的火把）：位置每幀更新 */
export const dynFlames: { x: number; y: number; z: number; s: number }[] = []

/** 截圖用的固定鏡頭（window.__passionShot(pos, look)；傳 null 取消） */
export const shotCam: { v: { pos: [number, number, number]; look: [number, number, number] } | null } = { v: null }
