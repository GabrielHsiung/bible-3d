/**
 * 遊戲外框的狀態：畫面流程、場景切換、暫停、設定與存檔。
 *
 * 開機 → 標題 → 主選單 →（章節／模式／圖鑑／設定／製作群）→ 載入 → 遊戲中 ⇄ 暫停 → 回主選單
 */
import { create } from 'zustand'
import { ITEMS } from '../data/tabernacle'
import { useStore, input, type Quality } from '../store'
import { applyMix } from '../audio/ui'
import { bootSave, clearSave, flushSave, writeSave, type LastPlay, type SaveData, type Settings } from './save'
import { SCENES, type ModeId, type SceneId } from './scenes'
import { loadingContent, type Quote } from './loading'
import { STORY_CHAPTERS } from '../story/registry'

export type Screen = 'boot' | 'title' | 'menu' | 'chapters' | 'modes' | 'codex' | 'quiz' | 'settings' | 'credits' | 'loading' | 'game'
export type PausePage = 'main' | 'settings'

export interface Loading {
  scene: SceneId
  mode: ModeId
  chapter?: number
  quote: Quote
  fact: string
  t0: number
  /** 載入完成後去哪裡：遊戲中或主選單 */
  then: 'game' | 'menu'
  /** in：淡入中；wait：等場景；out：淡出中 */
  stage: 'in' | 'wait' | 'out'
}

interface ShellState {
  screen: Screen
  /** 目前掛上的場景 */
  scene: SceneId
  /** 場景是否已畫出第一個畫面 */
  sceneReady: boolean
  /** 遊戲中（不是背景） */
  inGame: boolean
  mode: ModeId
  chapter?: number
  loading: Loading | null
  paused: boolean
  pausePage: PausePage
  save: SaveData
  toast: { text: string; sub?: string; n: number } | null
  /** 章節開頭的標題卡 */
  chapterCard: { n: number; key: number } | null

  go: (s: Screen) => void
  enter: (scene: SceneId, mode: ModeId, chapter?: number, then?: 'game' | 'menu') => void
  markReady: () => void
  toMenu: () => void
  setPaused: (p: boolean, page?: PausePage) => void
  setPausePage: (p: PausePage) => void
  setSetting: <K extends keyof Settings>(k: K, v: Settings[K]) => void
  showToast: (text: string, sub?: string) => void
  resetProgress: () => void
}

/** 載入畫面最短停留時間（讓玩家讀得完經文） */
export const LOAD_MIN_MS = 3200
const FADE_MS = 700

const qs = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams()
const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
/** ?play：跳過外框直接進遊戲（給其他 agent 截圖用） */
const SKIP = qs.has('play')
/** ?play&story=1：直接進入故事章節（測試用，可再加 &step=N 從第 N 步開始、&fast=N 加速） */
const SKIP_STORY = SKIP && qs.has('story') ? Number(qs.get('story')) || 1 : undefined

export const useShell = create<ShellState>((set, get) => ({
  screen: SKIP ? 'game' : 'boot',
  scene: 'tabernacle',
  sceneReady: false,
  inGame: SKIP,
  mode: SKIP_STORY ? 'chapter' : 'explore',
  chapter: SKIP_STORY,
  loading: null,
  paused: false,
  pausePage: 'main',
  save: bootSave,
  toast: null,
  chapterCard: null,

  go: (screen) => set({ screen }),

  enter: (scene, mode, chapter, then = 'game') => {
    const st = get()
    if (st.loading) return
    const { quote, fact } = loadingContent(scene)
    set({ loading: { scene, mode, chapter, quote, fact, t0: performance.now(), then, stage: 'in' }, screen: 'loading', paused: false, pausePage: 'main', chapterCard: null })
    input.keys.clear()
    setTimeout(() => {
      const s = get()
      if (!s.loading) return
      // 先離開遊戲狀態（場景回到背景模式），再換場景
      if (s.scene !== scene) set({ scene, sceneReady: false, inGame: false })
      else set({ inGame: false })
      set({ loading: { ...s.loading, stage: 'wait' } })
    }, FADE_MS)
  },

  markReady: () => {
    if (!get().sceneReady) set({ sceneReady: true })
  },

  toMenu: () => {
    const st = get()
    input.keys.clear()
    set({ paused: false, pausePage: 'main', chapterCard: null })
    if (st.scene !== 'tabernacle') {
      // 主選單的背景是會幕空拍：換回會幕（經過載入畫面）
      get().enter('tabernacle', 'explore', undefined, 'menu')
    } else {
      set({ screen: 'menu', inGame: false })
    }
  },

  setPaused: (paused, page = 'main') => {
    input.keys.clear()
    input.joy.x = 0
    input.joy.y = 0
    set({ paused, pausePage: page })
  },
  setPausePage: (pausePage) => set({ pausePage }),

  setSetting: (k, v) => {
    const save = { ...get().save, settings: { ...get().save.settings, [k]: v } }
    set({ save })
    writeSave(save)
    applySettings(save.settings, k)
  },

  showToast: (text, sub) => set((s) => ({ toast: { text, sub, n: (s.toast?.n ?? 0) + 1 } })),

  resetProgress: () => {
    clearSave()
    const save: SaveData = { ...get().save, visited: [], completed: [], last: null, story: {}, quiz: { best: 0, plays: 0 } }
    set({ save })
    writeSave(save)
  },
}))

/** 載入畫面：場景準備好、最短時間到了以後，淡出並開始遊戲 */
export function finishLoading() {
  const s = useShell.getState()
  const L = s.loading
  if (!L || L.stage !== 'wait') return
  if (L.then === 'menu') {
    useShell.setState({ loading: { ...L, stage: 'out' }, screen: 'menu', inGame: false })
    setTimeout(() => useShell.setState({ loading: null }), 1100)
    return
  }
  const last: LastPlay = { scene: L.scene, mode: L.mode, chapter: L.chapter, at: Date.now() }
  const save = { ...s.save, last }
  writeSave(save)
  useShell.setState({
    loading: { ...L, stage: 'out' },
    screen: 'game',
    inGame: true,
    mode: L.mode,
    chapter: L.chapter,
    save,
    chapterCard: L.mode === 'chapter' && L.chapter ? { n: L.chapter, key: Date.now() } : null,
  })
  setTimeout(() => useShell.setState({ loading: null }), 1100)
  setTimeout(() => {
    const c = useShell.getState().chapterCard
    if (c && c.key === useShell.getState().chapterCard?.key) useShell.setState({ chapterCard: null })
  }, 9000)
}

/* ---------------- 設定套用 ---------------- */
const CAP = { s: 0.85, m: 1, l: 1.25 }
const AUTO_START: Quality = isTouch ? 'medium' : 'high'

function applySettings(s: Settings, only?: keyof Settings) {
  if (!only || only === 'music' || only === 'sfx') applyMix(s.music, s.sfx)
  if (!only || only === 'caption') document.documentElement.style.setProperty('--cap', String(CAP[s.caption]))
  if (only === 'cubit') useStore.getState().setCubit(s.cubit)
  if (only === 'quality') useStore.getState().setQuality(s.quality === 'auto' ? AUTO_START : s.quality)
}
applySettings(bootSave.settings)

/** 圖鑑的器具總數 */
export const CH1_TOTAL = ITEMS.length
export function chapterProgress(n: number, save: SaveData) {
  if (save.completed.includes(n)) return 1
  const p = save.story[String(n)]
  const total = STORY_CHAPTERS[n]?.steps.length
  if (p && total) return Math.max(0, Math.min(0.99, p.step / total))
  return 0
}

/* ---------------- 故事章節 → 存檔（J-1） ---------------- */
/** 記錄目前做到第幾步 */
export function saveStoryStep(n: number, step: number) {
  const sh = useShell.getState()
  const prev = sh.save.story[String(n)]
  if (prev && prev.step === step) return
  const save = { ...sh.save, story: { ...sh.save.story, [String(n)]: { ...prev, step } } }
  useShell.setState({ save })
  writeSave(save)
}
/** 章節完成：寫入完成清單、最佳用時、圖鑑；回傳新加入圖鑑的器具 id */
export function completeChapter(n: number, seconds: number, codex: string[]): string[] {
  const sh = useShell.getState()
  const prev = sh.save.story[String(n)]
  const added = codex.filter((id) => !sh.save.visited.includes(id))
  const save: SaveData = {
    ...sh.save,
    completed: sh.save.completed.includes(n) ? sh.save.completed : [...sh.save.completed, n],
    visited: [...sh.save.visited, ...added],
    story: { ...sh.save.story, [String(n)]: { step: 0, done: Date.now(), best: Math.round(Math.min(prev?.best ?? Infinity, seconds)) } },
  }
  useShell.setState({ save })
  writeSave(save)
  flushSave()
  return added
}

/* ---------------- 遊戲中事件 → 存檔 ---------------- */
// 靠近器具 = 在圖鑑中「看過」（第 1 章的完成改由故事系統 src/story 判定）
useStore.subscribe((st, prev) => {
  if (st.nearId === prev.nearId || !st.nearId) return
  markVisited(st.nearId)
})
/**
 * 把器具記為「看過」（圖鑑＋自由探索的清單）。
 * 至聖所走不進去：幔子與法櫃由 HUD 在玩家站在幔子前／開剖面時呼叫。
 */
export function markVisited(id: string) {
  const sh = useShell.getState()
  if (!sh.inGame || sh.scene !== 'tabernacle') return
  if (sh.save.visited.includes(id)) return
  const visited = [...sh.save.visited, id]
  const save = { ...sh.save, visited }
  const it = ITEMS.find((i) => i.id === id)
  // 故事模式的過場中不跳通知
  if (it && !(sh.mode === 'chapter' && storyBusy())) sh.showToast(`圖鑑・${it.name}`, `已收錄 ${visited.filter((v) => ITEMS.some((i) => i.id === v)).length}/${CH1_TOTAL}`)
  useShell.setState({ save })
  writeSave(save)
}
// HUD 上切換肘的標準也要記住
useStore.subscribe((st, prev) => {
  if (st.cubit === prev.cubit) return
  const sh = useShell.getState()
  if (sh.save.settings.cubit === st.cubit) return
  const save = { ...sh.save, settings: { ...sh.save.settings, cubit: st.cubit } }
  useShell.setState({ save })
  writeSave(save)
})

/** 故事系統登記：目前是否在過場中（避免 shell 反向 import story） */
let storyBusy: () => boolean = () => false
export function registerStoryBusy(f: () => boolean) {
  storyBusy = f
}

export const sceneDef = (id: SceneId) => SCENES[id]
