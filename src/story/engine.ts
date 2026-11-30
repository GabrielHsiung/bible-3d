/**
 * J-1 任務系統 ＋ J-2 過場／對白的執行引擎（與章節內容無關，之後的章節共用）。
 *
 * - `useStory`：zustand 狀態，HUD 與 3D 世界都讀它。
 * - `storyTick(dt, x, z)`：每幀由 <StoryWorld> 呼叫（x、z 是玩家位置，單位肘）。
 * - 互動鍵：`storyAct(true/false)`（E／空白鍵／Enter，或觸控按鈕）。
 * - 世界事件（'offer'、'incense'…）記在 `flags`：事件名 → 發生時的故事時間（秒），3D 特效依此播放。
 * - 存檔：每完成一步呼叫 shell 的 saveStoryStep；章節完成時 completeChapter。
 */
import { create } from 'zustand'
import { input, useStore } from '../store'
import { completeChapter, registerStoryBusy, saveStoryStep, useShell } from '../game/shell'
import { sfx } from './sfx'
import type { Cine, Line, Step, StoryChapter } from './types'

const qs = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams()
/** 測試用：&fast=N 讓故事時間（過場、按住、字幕）加快 N 倍 */
export const FAST = Math.max(1, Number(qs.get('fast')) || 1)

export type StoryPhase = 'wait' | 'cine' | 'play' | 'between' | 'done'

export interface ShownLine extends Line {
  n: number
}

interface StoryState {
  chapter: StoryChapter | null
  /** -1 = 開場；steps.length = 結尾 */
  step: number
  phase: StoryPhase
  cine: Cine | null
  shot: number
  line: ShownLine | null
  /** 已完成的步驟 id */
  done: string[]
  /** 目前步驟的進度 0–1（停留、按住） */
  prog: number
  /** 玩家在目標範圍內 */
  inRange: boolean
  /** 互動鍵按住中 */
  holding: boolean
  flags: Record<string, number>
  /** 步驟完成的提示（遞增） */
  pulse: { n: number; title: string } | null
  /** 相機輕推（遞增） */
  nudge: number
  /** 經文卡片是否展開 */
  cardOpen: boolean
  /** 任務清單是否展開（畫面矮時與經文卡片二擇一） */
  listOpen: boolean
  /** 完成畫面的資料 */
  result: { seconds: number; added: string[]; cards: number } | null
  /** 玩家角色建議的動作（給 Player 讀；目前 Player 尚未接上） */
  playerAct: 'idle' | 'wash' | 'reach' | 'pray' | null
}

export const useStory = create<StoryState>(() => ({
  chapter: null,
  step: -1,
  phase: 'wait',
  cine: null,
  shot: 0,
  line: null,
  done: [],
  prog: 0,
  inRange: false,
  holding: false,
  flags: {},
  pulse: null,
  nudge: 0,
  cardOpen: true,
  listOpen: typeof window === 'undefined' || !window.matchMedia('(pointer: coarse)').matches,
  result: null,
  playerAct: null,
}))

/** 故事時鐘與過場計時（每幀變動，不放在 zustand 裡避免重繪） */
export const clock = {
  t: 0,
  /** 目前鏡頭開始的時間 */
  shotT0: 0,
  /** 字幕佇列 */
  queue: [] as Line[],
  lineEnd: 0,
  /** 章節開始時間（算用時） */
  startT: 0,
  /** 'between' 狀態結束時間 */
  waitUntil: 0,
  /** 在範圍內停留的秒數 */
  stay: 0,
  /** 等待開場（給 Player 與物理一點時間掛上） */
  startAt: 0,
  pending: null as null | (() => void),
  lineN: 0,
}

registerStoryBusy(() => {
  const p = useStory.getState().phase
  return p === 'cine' || p === 'done'
})

/** 鎖住玩家操作（過場、完成畫面） */
export const storyLocked = () => {
  const s = useStory.getState()
  return !!s.chapter && (s.phase === 'cine' || s.phase === 'done' || s.phase === 'wait')
}

const lineDur = (l: Line) => (l.dur ?? Math.min(9, Math.max(3.2, 2.2 + l.text.length * 0.14)))

function say(lines: Line[] | undefined, replace = false) {
  if (!lines?.length) return
  if (replace) {
    clock.queue = [...lines]
    clock.lineEnd = 0
  } else clock.queue.push(...lines)
}

function pumpLines() {
  const s = useStory.getState()
  if (s.line && clock.t < clock.lineEnd) return
  const next = clock.queue.shift()
  if (next) {
    clock.lineEnd = clock.t + lineDur(next)
    useStory.setState({ line: { ...next, n: ++clock.lineN } })
  } else if (s.line && clock.t >= clock.lineEnd) useStory.setState({ line: null })
}

/** 立刻換下一句（點字幕） */
export function nextLine() {
  clock.lineEnd = clock.t
}

/* ---------------- 開始 ---------------- */
export function startStory(ch: StoryChapter, from?: number) {
  const prog = useShell.getState().save.story[String(ch.n)]
  const resume = from ?? (prog && !prog.done && prog.step > 0 ? Math.min(prog.step, ch.steps.length - 1) : -1)
  clock.t = 0
  clock.queue = []
  clock.lineEnd = 0
  clock.startT = 0
  clock.stay = 0
  clock.startAt = 0.6
  clock.pending = () => {
    if (resume < 0) playCine(ch.opening, () => enterStep(0))
    else {
      const sp = ch.steps[resume].spawn
      if (sp) useStore.getState().teleportTo(sp[0], sp[1])
      // 從中途開始：前面步驟的事件都算已發生（羊羔已獻上…）
      const flags: Record<string, number> = {}
      for (const st of ch.steps.slice(0, resume)) {
        if (st.event) flags[st.event] = -999
        for (const sh of st.cine?.shots ?? []) if (sh.event) flags[sh.event] = -999
      }
      useStory.setState({ flags, done: ch.steps.slice(0, resume).map((s) => s.id) })
      enterStep(resume)
    }
  }
  useStory.setState({ chapter: ch, step: resume, phase: 'wait', cine: null, shot: 0, line: null, done: [], prog: 0, inRange: false, holding: false, flags: {}, pulse: null, result: null, cardOpen: true, playerAct: null })
}

export function stopStory() {
  clock.pending = null
  clock.queue = []
  useStory.setState({ chapter: null, phase: 'wait', cine: null, line: null, result: null })
}

/* ---------------- 過場 ---------------- */
let cineDone: (() => void) | null = null

function playCine(c: Cine, then: () => void) {
  input.keys.clear()
  input.joy.x = 0
  input.joy.y = 0
  cineDone = then
  clock.shotT0 = clock.t
  clock.queue = []
  clock.lineEnd = clock.t + (c.linesDelay ?? 0)
  useStory.setState({ phase: 'cine', cine: c, shot: 0, line: null })
  say(c.lines)
  shotStart(c, 0)
}

function shotStart(c: Cine, i: number) {
  const sh = c.shots[i]
  if (sh.event) setFlag(sh.event)
  if (sh.sfx) sfx(sh.sfx)
}

/** 跳過整段過場 */
export function skipCine() {
  const s = useStory.getState()
  if (s.phase !== 'cine' || !s.cine) return
  // 鏡頭事件都要發生（火焰、香煙）
  s.cine.shots.slice(s.shot + 1).forEach((sh) => sh.event && setFlag(sh.event))
  endCine()
}

function endCine() {
  clock.queue = []
  useStory.setState({ phase: 'between', cine: null, line: null })
  const f = cineDone
  cineDone = null
  f?.()
}

function cineTick() {
  const s = useStory.getState()
  const c = s.cine
  if (!c) return
  const sh = c.shots[s.shot]
  const camDone = clock.t - clock.shotT0 >= sh.dur
  if (camDone && s.shot < c.shots.length - 1) {
    clock.shotT0 += sh.dur
    useStory.setState({ shot: s.shot + 1 })
    shotStart(c, s.shot + 1)
    return
  }
  const linesDone = clock.queue.length === 0 && clock.t >= clock.lineEnd
  if (camDone && linesDone) endCine()
}

/** 目前鏡頭的進度 0–1（最後一個鏡頭在字幕還沒播完時停在終點） */
export function shotProgress() {
  const s = useStory.getState()
  const sh = s.cine?.shots[s.shot]
  if (!sh) return 1
  return Math.min(1, (clock.t - clock.shotT0) / sh.dur)
}

/* ---------------- 步驟 ---------------- */
function setFlag(id: string) {
  useStory.setState((s) => ({ flags: { ...s.flags, [id]: clock.t } }))
}

function enterStep(i: number) {
  const s = useStory.getState()
  const ch = s.chapter
  if (!ch) return
  if (i === 0 && clock.startT === 0) clock.startT = clock.t
  clock.stay = 0
  saveStoryStep(ch.n, i)
  const st = ch.steps[i]
  useStory.setState({ step: i, phase: 'play', prog: 0, inRange: false, cardOpen: true, playerAct: null })
  say(st.intro)
}

function completeStep() {
  const s = useStory.getState()
  const ch = s.chapter
  if (!ch || s.phase !== 'play') return
  const st = ch.steps[s.step]
  sfx(st.sfx ?? 'chime')
  if (st.event) setFlag(st.event)
  useStory.setState((p) => ({
    phase: 'between',
    prog: 1,
    holding: false,
    done: [...p.done, st.id],
    pulse: { n: (p.pulse?.n ?? 0) + 1, title: st.title },
    nudge: p.nudge + 1,
    playerAct: null,
  }))
  saveStoryStep(ch.n, s.step + 1)
  say(st.outro, true)
  const next = () => {
    if (s.step + 1 < ch.steps.length) enterStep(s.step + 1)
    else finish()
  }
  // 對白講完一點再進下一步／過場
  const wait = st.cine ? 2.2 : 1.6
  clock.waitUntil = clock.t + wait
  clock.pending = () => (st.cine ? playCine(st.cine, next) : next())
}

function finish() {
  const s = useStory.getState()
  const ch = s.chapter
  if (!ch) return
  const seconds = clock.t - clock.startT
  const added = completeChapter(ch.n, seconds, ch.codex)
  const cards = ch.steps.reduce((n, st) => n + st.verses.length, 0)
  sfx('done')
  useStory.setState({ phase: 'done', result: { seconds, added, cards }, line: null })
}

/** 互動鍵：按下／放開 */
export function storyAct(down: boolean) {
  const s = useStory.getState()
  if (s.phase === 'cine') {
    if (down) nextLine()
    return
  }
  if (s.phase !== 'play' || !s.chapter) return
  const g = s.chapter.steps[s.step].goal
  if (g.kind !== 'act') return
  if (!down) {
    if (s.holding) useStory.setState({ holding: false })
    return
  }
  if (!g.hold) {
    if (s.inRange) completeStep()
  }
  else useStory.setState({ holding: true })
}

/* ---------------- 每幀 ---------------- */
export function storyTick(rawDt: number, x: number, z: number) {
  const s = useStory.getState()
  if (!s.chapter) return
  const dt = Math.min(rawDt, 0.25) * FAST
  clock.t += dt
  if (s.phase === 'wait') {
    if (clock.t >= clock.startAt && clock.pending) {
      const f = clock.pending
      clock.pending = null
      f()
    }
    return
  }
  pumpLines()
  if (s.phase === 'cine') return cineTick()
  if (s.phase === 'between') {
    if (clock.t >= clock.waitUntil && clock.pending) {
      const f = clock.pending
      clock.pending = null
      f()
    }
    return
  }
  if (s.phase !== 'play') return
  const st: Step = s.chapter.steps[s.step]
  const g = st.goal
  const d = Math.hypot(x - g.at[0], z - g.at[1])
  const inRange = d <= g.r
  if (inRange !== s.inRange) useStory.setState({ inRange })
  if (g.kind === 'reach') {
    if (inRange) completeStep()
  } else if (g.kind === 'stay') {
    clock.stay = inRange ? clock.stay + dt : Math.max(0, clock.stay - dt * 2)
    const prog = Math.min(1, clock.stay / g.secs)
    if (Math.abs(prog - s.prog) > 0.02 || (prog === 0 && s.prog !== 0)) useStory.setState({ prog })
    if (prog >= 1) completeStep()
  } else if (g.kind === 'act' && g.hold) {
    const holding = useStory.getState().holding && inRange
    const p = holding ? s.prog + dt / g.hold : Math.max(0, s.prog - dt * 0.8)
    if (holding && st.id === 'laver' && s.playerAct !== 'wash') useStory.setState({ playerAct: 'wash' })
    if (Math.abs(p - s.prog) > 0.015 || (p === 0 && s.prog !== 0)) useStory.setState({ prog: Math.min(1, p) })
    if (p >= 1) completeStep()
  }
}

/** 目前步驟（沒有時 null） */
export function currentStep(): Step | null {
  const s = useStory.getState()
  return s.chapter && s.step >= 0 && s.step < s.chapter.steps.length ? s.chapter.steps[s.step] : null
}

/** 事件發生後經過的秒數（沒發生 = -1；從中途開始 = 很久以前） */
export function storySince(id: string) {
  const f = useStory.getState().flags[id]
  if (f === undefined) return -1
  return f < -100 ? 999 : clock.t - f
}
