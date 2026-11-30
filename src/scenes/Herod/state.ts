import { create } from 'zustand'

/** 希律聖殿場景自己的狀態（每次掛上場景都重設） */
interface HState {
  near: string | null
  panel: boolean
  cutaway: boolean
  index: boolean
  area: string
  teleport: { at: [number, number, number]; look: [number, number, number]; n: number } | null
  /** 已經看過的重點（章節目標） */
  seen: string[]
  setNear: (id: string | null) => void
  setPanel: (o: boolean) => void
  toggleCutaway: () => void
  setIndex: (o: boolean) => void
  setArea: (a: string) => void
  go: (at: [number, number, number], look: [number, number, number]) => void
  reset: () => void
}

export const useH = create<HState>((set) => ({
  near: null,
  panel: false,
  cutaway: false,
  index: false,
  area: '',
  teleport: null,
  seen: [],
  setNear: (near) =>
    set((s) => (s.near === near ? s : { near, panel: near ? s.panel : false, seen: near && !s.seen.includes(near) ? [...s.seen, near] : s.seen })),
  setPanel: (panel) => set({ panel }),
  toggleCutaway: () => set((s) => ({ cutaway: !s.cutaway, index: false })),
  setIndex: (index) => set({ index }),
  setArea: (area) => set((s) => (s.area === area ? s : { area })),
  go: (at, look) => set((s) => ({ teleport: { at, look, n: (s.teleport?.n ?? 0) + 1 }, index: false })),
  reset: () => set({ near: null, panel: false, cutaway: false, index: false, area: '', teleport: null, seen: [] }),
}))
