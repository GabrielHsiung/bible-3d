/**
 * D-3 配樂導演：依目前的場景、模式、章節與故事進度，選擇配樂主題（src/audio/themes.ts）。
 *
 * - 會幕：自由探索與主選單是原本的曠野配樂；第 1 章「清晨的院子」、第 2 章「A 弗里吉亞的行進」、
 *   第 3 章依進度在「榮光」（明亮的利地亞和聲）與「贖罪日」（低沉的小調）之間切換。
 * - 加利利：湖邊清晨的米索利地亞與手鼓；耶路撒冷時空綜觀：緩慢的小調合唱。
 * - 雲柱火柱：場景依時刻與拔營進度呼叫 setSceneMood()（白日／曠野夜火／起行）；沒有呼叫時用白日。
 * - 所羅門聖殿：獻殿的號與鈸（代下 5:12–13）；希律聖殿：節期朝聖、上行之詩。
 * - 過場：載入畫面淡出、進遊戲淡入；換主題先淡出再換調；故事運鏡時合唱鋪底升起。
 * 由 src/ui/Shell.tsx 匯入一次即生效。故事引擎用動態載入，避免主程式包含故事模組。
 */
import { audio } from '../audio'
import type { ThemeId } from '../audio/themes'
import { useShell } from './shell'

type StoryLike = {
  chapter: { n: number; steps: { id: string }[] } | null
  step: number
  phase: string
  cine: { id: string } | null
}

let story: StoryLike | null = null

/** 場景自己回報的時刻／情境（目前只有雲柱火柱用；換場景時不清除，只在 pillar 場景讀） */
export type SceneMood = 'day' | 'night' | 'march'
let pillarMood: SceneMood = 'day'
const PILLAR_THEME: Record<SceneMood, ThemeId> = { day: 'pillarDay', night: 'pillarNight', march: 'pillarMarch' }
export function setSceneMood(m: SceneMood) {
  if (m === pillarMood) return
  pillarMood = m
  update()
}
let storyHooked = false

/** 第 3 章：榮光（立會幕、雲彩、火柱、結尾）或贖罪日 */
function chapter3Theme(s: StoryLike): ThemeId {
  const GLORY_CINES = ['opening', 'glory', 'night', 'ending']
  if (s.phase === 'cine' && s.cine) return GLORY_CINES.includes(s.cine.id) ? 'glory' : 'atonement'
  if (s.phase === 'done') return 'glory'
  const st = s.chapter?.steps[s.step]
  if (!st) return 'glory'
  return st.id.startsWith('d-') ? 'atonement' : 'glory'
}

function pickTheme(): ThemeId {
  const sh = useShell.getState()
  const L = sh.loading
  // 載入中（淡入完成後）就以目的地為準，回到遊戲時已經換好調
  const scene = L && L.stage !== 'in' ? L.scene : sh.scene
  const mode = L && L.stage !== 'in' ? L.mode : sh.inGame ? sh.mode : 'explore'
  const chapter = L && L.stage !== 'in' ? L.chapter : sh.inGame ? sh.chapter : undefined
  if (scene === 'galilee') return 'galilee'
  if (scene === 'jerusalem') return 'jerusalem'
  if (scene === 'pillar') return PILLAR_THEME[pillarMood]
  if (scene === 'solomon') return 'dedication'
  if (scene === 'herod') return 'ascents'
  if (scene === 'tabernacle' && mode === 'chapter') {
    if (chapter === 1) return 'dawn'
    if (chapter === 2) return 'offering'
    if (chapter === 3) return story && story.chapter?.n === 3 ? chapter3Theme(story) : 'glory'
  }
  return 'camp'
}

function update() {
  const sh = useShell.getState()
  const L = sh.loading
  // 載入畫面：淡出；回到遊戲或主選單：淡入
  audio.setDuck(L && L.stage !== 'out' ? 0.06 : 1, L && L.stage !== 'out' ? 1.1 : 2.6)
  audio.setTheme(pickTheme())
  const cine = !!(story && sh.inGame && !sh.paused && story.chapter && story.phase === 'cine')
  audio.setCine(cine)
  if (sh.inGame && sh.mode === 'chapter' && !storyHooked) hookStory()
}

function hookStory() {
  storyHooked = true
  void import('../story/engine').then((m) => {
    story = m.useStory.getState() as unknown as StoryLike
    m.useStory.subscribe((s) => {
      story = s as unknown as StoryLike
      update()
    })
    update()
  })
}

useShell.subscribe(update)
update()
