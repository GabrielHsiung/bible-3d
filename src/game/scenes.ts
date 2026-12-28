/**
 * A-6 場景管理器：場景註冊表。
 *
 * ## 場景模組的介面約定（給各場景 agent）
 * 每個場景是 `src/scenes/<名稱>/index.tsx`，**default export** 一個 React 元件，收 `SceneProps`：
 * - 元件自己渲染全螢幕的 `<Canvas>` 與自己的遊戲中 HUD（DOM）。外框（主選單、暫停、載入畫面）蓋在上面。
 * - 切換場景時外框會**卸載**整個元件（Canvas 與 GPU 資源一起釋放），所以不要把狀態放在模組層級的全域變數裡期待保留。
 * - `onReady()`：第一個畫面畫好時呼叫一次，載入畫面才會淡出。沒有呼叫的話，元件掛上後（Suspense 結束）2 秒自動淡出。
 * - `paused`：暫停選單打開時為 true。請停止動畫與輸入（建議 `<Canvas frameloop={paused ? 'never' : 'always'}>`）。
 * - `background`：作為主選單背景時為 true（只播空拍、不顯示 HUD、不接受輸入）。目前只有會幕當背景。
 * - `mode`：玩家從哪個模式進來（見 `ModeId`）。
 * - 右上角 64×64 的區域保留給外框的「暫停」按鈕；需要畫質時讀 `useStore((s) => s.quality)`。
 * - 字幕大小：CSS 變數 `--cap`（0.85／1／1.25），字幕字級乘上它即可。
 * - 需要回主選單：`useShell.getState().toMenu()`（src/game/shell.ts）。
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import type { Zone } from '../store'
import BuildingScene from '../ui/BuildingScene'

export type ModeId = 'chapter' | 'explore' | 'overview' | 'tour' | 'photo' | 'quiz'

export interface SceneProps {
  mode: ModeId
  chapter?: number
  paused: boolean
  background: boolean
  onReady?: () => void
}

export type SceneId = 'tabernacle' | 'jerusalem' | 'herod' | 'solomon' | 'galilee' | 'passion' | 'pillar'

export interface SceneDef {
  id: SceneId
  name: string
  /** 副標（載入畫面、繼續遊戲的說明） */
  sub: string
  Component: LazyExoticComponent<ComponentType<SceneProps>>
  /** 出生點（肘；x 向東、z 向南） */
  spawn: [number, number]
  /** 配樂區：進場時的音樂區域 */
  music: Zone
  /** 檔案還不存在（顯示「建置中」） */
  building: boolean
  /** 場景會自己呼叫 onReady；false 的話外框在元件掛上後 2 秒自動視為就緒 */
  signalsReady: boolean
}

// 用 glob 找場景檔：檔案不存在時回傳空物件，建置不會失敗
const jerusalemMod = import.meta.glob<{ default: ComponentType<SceneProps> }>('../scenes/Jerusalem/index.tsx')
const jerusalemLoader = Object.values(jerusalemMod)[0]
const herodMod = import.meta.glob<{ default: ComponentType<SceneProps> }>('../scenes/Herod/index.tsx')
const herodLoader = Object.values(herodMod)[0]
const solomonMod = import.meta.glob<{ default: ComponentType<SceneProps> }>('../scenes/Solomon/index.tsx')
const solomonLoader = Object.values(solomonMod)[0]
const galileeMod = import.meta.glob<{ default: ComponentType<SceneProps> }>('../scenes/Galilee/index.tsx')
const galileeLoader = Object.values(galileeMod)[0]
const passionMod = import.meta.glob<{ default: ComponentType<SceneProps> }>('../scenes/Passion/index.tsx')
const passionLoader = Object.values(passionMod)[0]
const pillarMod = import.meta.glob<{ default: ComponentType<SceneProps> }>('../scenes/Pillar/index.tsx')
const pillarLoader = Object.values(pillarMod)[0]

export const SCENES: Record<SceneId, SceneDef> = {
  tabernacle: {
    id: 'tabernacle',
    name: '會幕',
    sub: '西乃曠野・出埃及記 25–40 章',
    Component: lazy(() => import('../scenes/Tabernacle')),
    spawn: [62, 0],
    music: 'camp',
    building: false,
    signalsReady: true,
  },
  jerusalem: {
    id: 'jerusalem',
    name: '耶路撒冷・時空綜觀',
    sub: '從橄欖山俯瞰三千年的城',
    Component: lazy(jerusalemLoader ?? (() => Promise.resolve({ default: BuildingScene }))),
    spawn: [0, 0],
    music: 'camp',
    building: !jerusalemLoader,
    signalsReady: true,
  },
  herod: {
    id: 'herod',
    name: '希律聖殿',
    sub: '主後一世紀的逾越節・路 2、約 2、可 11–13',
    Component: lazy(herodLoader ?? (() => Promise.resolve({ default: BuildingScene }))),
    spawn: [0, 0],
    music: 'camp',
    building: !herodLoader,
    signalsReady: true,
  },
  solomon: {
    id: 'solomon',
    name: '所羅門聖殿',
    sub: '主前十世紀的獻殿之日・王上 6–8、代下 3–7',
    Component: lazy(solomonLoader ?? (() => Promise.resolve({ default: BuildingScene }))),
    spawn: [0, 0],
    music: 'camp',
    building: !solomonLoader,
    signalsReady: true,
  },
  galilee: {
    id: 'galilee',
    name: '加利利',
    sub: '主後一世紀的春天・迦百農、加利利海、拿撒勒・路 4、可 1–4',
    Component: lazy(galileeLoader ?? (() => Promise.resolve({ default: BuildingScene }))),
    spawn: [0, 0],
    music: 'camp',
    building: !galileeLoader,
    signalsReady: true,
  },
  passion: {
    id: 'passion',
    name: '最後的一週',
    sub: '逾越節的夜到七日的第一日清早・上房、客西馬尼、各各他・可 14–16、約 13–20',
    Component: lazy(passionLoader ?? (() => Promise.resolve({ default: BuildingScene }))),
    spawn: [0, 0],
    music: 'camp',
    building: !passionLoader,
    signalsReady: true,
  },
  pillar: {
    id: 'pillar',
    name: '雲柱火柱',
    sub: '西奈的曠野・雲彩遮蓋帳幕，夜間形狀如火・民 9:15–23',
    Component: lazy(pillarLoader ?? (() => Promise.resolve({ default: BuildingScene }))),
    spawn: [0, 0],
    music: 'camp',
    building: !pillarLoader,
    signalsReady: true,
  },
}

// 網址 ?scene=herod：開機後直接進入希律聖殿（給截圖與預覽用）
if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('scene') === 'herod' && !SCENES.herod.building) {
  setTimeout(() => void import('./shell').then((m) => m.useShell.getState().enter('herod', 'explore')), 0)
}

// 網址 ?scene=solomon：開機後直接進入所羅門聖殿
if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('scene') === 'solomon' && !SCENES.solomon.building) {
  setTimeout(() => void import('./shell').then((m) => m.useShell.getState().enter('solomon', 'explore')), 0)
}

// 網址 ?scene=galilee：開機後直接進入加利利
if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('scene') === 'galilee' && !SCENES.galilee.building) {
  setTimeout(() => void import('./shell').then((m) => m.useShell.getState().enter('galilee', 'explore')), 0)
}

// 網址 ?scene=passion：開機後直接進入最後一週路線
if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('scene') === 'passion' && !SCENES.passion.building) {
  setTimeout(() => void import('./shell').then((m) => m.useShell.getState().enter('passion', 'explore')), 0)
}

// 網址 ?scene=pillar：開機後直接進入雲柱火柱（民 9）
if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('scene') === 'pillar' && !SCENES.pillar.building) {
  setTimeout(() => void import('./shell').then((m) => m.useShell.getState().enter('pillar', 'explore')), 0)
}
