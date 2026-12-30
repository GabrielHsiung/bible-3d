import { create } from 'zustand'

/** 所羅門聖殿場景自己的狀態（每次掛上場景都重設） */
interface SState {
  near: string | null
  panel: boolean
  cutaway: boolean
  index: boolean
  area: string
  teleport: { at: [number, number, number]; look: [number, number, number]; n: number } | null
  /** 已經看過的重點（章節目標） */
  seen: string[]
  /** 約櫃是否已在至聖所（故事的過場可先設 false，抬進來後再設 true；王上 8:6） */
  ark: boolean
  /** 雲彩充滿殿（王上 8:10–11；代下 5:13–14）：故事過場用 */
  cloud: boolean
  /** 獻殿的演出（代下 5:11–14）開始的時間（performance.now() 秒；0 = 沒有在演出） */
  ded: number
  startDed: () => void
  endDed: () => void
  setArk: (b: boolean) => void
  setCloud: (b: boolean) => void
  setNear: (id: string | null) => void
  setPanel: (o: boolean) => void
  toggleCutaway: () => void
  setIndex: (o: boolean) => void
  setArea: (a: string) => void
  go: (at: [number, number, number], look: [number, number, number]) => void
  reset: () => void
}

export const useS = create<SState>((set) => ({
  near: null,
  panel: false,
  cutaway: false,
  index: false,
  area: '',
  teleport: null,
  seen: [],
  ark: true,
  cloud: false,
  ded: 0,
  startDed: () => set({ ded: performance.now() / 1000, cloud: false }),
  endDed: () => set({ ded: 0 }),
  setArk: (ark) => set({ ark }),
  setCloud: (cloud) => set({ cloud }),
  setNear: (near) =>
    set((s) => (s.near === near ? s : { near, panel: near ? s.panel : false, seen: near && !s.seen.includes(near) ? [...s.seen, near] : s.seen })),
  setPanel: (panel) => set({ panel }),
  toggleCutaway: () => set((s) => ({ cutaway: !s.cutaway, index: false })),
  setIndex: (index) => set({ index }),
  setArea: (area) => set((s) => (s.area === area ? s : { area })),
  go: (at, look) => set((s) => ({ teleport: { at, look, n: (s.teleport?.n ?? 0) + 1 }, index: false })),
  reset: () => set({ near: null, panel: false, cutaway: false, index: false, area: '', teleport: null, seen: [], ark: true, cloud: false, ded: 0 }),
}))
