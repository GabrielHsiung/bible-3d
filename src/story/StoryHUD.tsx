/**
 * 故事系統的畫面（DOM）：目標清單、方向箭頭、互動按鈕、經文卡片、對白字幕、過場黑邊與跳過、章節完成畫面。
 * 由 src/components/HUD.tsx 在「故事章節」模式掛上；StoryBoot 由場景掛上（負責開始／結束章節）。
 */
import { useEffect, useRef, useState } from 'react'
import { CUBITS, ITEMS } from '../data/tabernacle'
import { input, useStore } from '../store'
import { useShell } from '../game/shell'
import { chapterNumeral } from '../game/chapters'
import { startAudio } from '../audio/ui'
import { audio } from '../audio'
import { STORY_CHAPTERS } from './chapter1'
import { clock, currentStep, nextLine, skipCine, startStory, stopStory, storyAct, useStory } from './engine'

const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
const qs = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams()

/* ---------------- 開始／結束 ---------------- */
export function StoryBoot({ chapter }: { chapter: number }) {
  useEffect(() => {
    const ch = STORY_CHAPTERS[chapter]
    if (!ch) return
    const from = qs.has('step') ? Math.max(0, Math.min(ch.steps.length - 1, Number(qs.get('step')) || 0)) : undefined
    startStory(ch, from)
    if (qs.has('story')) {
      // 測試用掛鉤（只有網址有 ?story 時）
      ;(window as unknown as Record<string, unknown>).__story = {
        get: () => {
          const s = useStory.getState()
          return { step: s.step, phase: s.phase, shot: s.shot, inRange: s.inRange, prog: s.prog, line: s.line?.text ?? null, id: currentStep()?.id ?? null, t: clock.t }
        },
        tp: (x: number, z: number) => useStore.getState().teleportTo(x, z),
        act: (down: boolean) => storyAct(down),
        skip: () => skipCine(),
      }
    }
    return () => stopStory()
  }, [chapter])
  return null
}

/* ---------------- 鍵盤：E／空白鍵／Enter ---------------- */
const ACT_KEYS = new Set(['KeyE', 'Space', 'Enter', 'NumpadEnter'])
function useActKeys() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!ACT_KEYS.has(e.code) || e.repeat) return
      const sh = useShell.getState()
      if (sh.paused || !sh.inGame) return
      if ((e.target as HTMLElement)?.closest?.('button') && e.code !== 'KeyE') return
      e.preventDefault()
      storyAct(true)
    }
    const up = (e: KeyboardEvent) => ACT_KEYS.has(e.code) && storyAct(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])
}

/* ---------------- 目標清單＋方向箭頭 ---------------- */
function Objective() {
  const ch = useStory((s) => s.chapter)!
  const step = useStory((s) => s.step)
  const done = useStory((s) => s.done)
  const prog = useStory((s) => s.prog)
  const phase = useStory((s) => s.phase)
  const C = useStore((s) => CUBITS[s.cubit].meters)
  const arrow = useRef<HTMLDivElement>(null)
  const dist = useRef<HTMLSpanElement>(null)
  const st = currentStep()
  useEffect(() => {
    let raf = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const s = currentStep()
      if (!s || !arrow.current || !dist.current) return
      const at = s.marker ?? s.goal.at
      const dx = at[0] * C - input.player.x
      const dz = at[1] * C - input.player.z
      const d = Math.hypot(dx, dz)
      const fx = -Math.sin(input.yaw)
      const fz = -Math.cos(input.yaw)
      const rel = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz)
      arrow.current.style.transform = `rotate(${rel}rad)`
      dist.current.textContent = d < 1.5 ? '就在這裡' : `${d.toFixed(0)} 公尺`
    }
    loop()
    return () => cancelAnimationFrame(raf)
  }, [C])
  if (!st || phase === 'cine' || phase === 'done') return null
  const showProg = st.goal.kind === 'stay' || (st.goal.kind === 'act' && !!st.goal.hold)
  return (
    <div className="ui st-obj">
      <div className="st-obj-k">
        第{chapterNumeral(ch.n)}章・{ch.subtitle}
      </div>
      <div className="st-dots" aria-label={`第 ${step + 1} 步，共 ${ch.steps.length} 步`}>
        {ch.steps.map((s, i) => (
          <i key={s.id} className={done.includes(s.id) ? 'ok' : i === step ? 'cur' : ''} title={s.title} />
        ))}
      </div>
      <div className="st-obj-row">
        <div className="st-arrow" ref={arrow}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
            <path d="M12 3l6 13-6-3.2L6 16z" fill="currentColor" />
          </svg>
        </div>
        <div>
          <div className="st-obj-t">{st.title}</div>
          <div className="st-obj-h">
            {st.hint}・<span ref={dist} />
          </div>
        </div>
      </div>
      {showProg && (
        <div className="st-bar">
          <i style={{ width: `${prog * 100}%` }} />
        </div>
      )}
    </div>
  )
}

/* ---------------- 互動按鈕 ---------------- */
function Prompt() {
  const inRange = useStory((s) => s.inRange)
  const phase = useStory((s) => s.phase)
  const prog = useStory((s) => s.prog)
  const holding = useStory((s) => s.holding)
  useStory((s) => s.step)
  const st = currentStep()
  if (!st || phase !== 'play' || st.goal.kind !== 'act' || !inRange) return null
  const hold = !!st.goal.hold
  const R = 19
  const L = 2 * Math.PI * R
  return (
    <button
      className={`ui st-prompt${holding ? ' on' : ''}`}
      onPointerDown={(e) => {
        e.preventDefault()
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        storyAct(true)
      }}
      onPointerUp={() => storyAct(false)}
      onPointerCancel={() => storyAct(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="st-key">
        <svg viewBox="0 0 44 44" width="44" height="44" aria-hidden>
          <circle cx="22" cy="22" r={R} className="st-ring-bg" />
          {hold && <circle cx="22" cy="22" r={R} className="st-ring" strokeDasharray={L} strokeDashoffset={L * (1 - prog)} />}
        </svg>
        <b>{isTouch ? '按' : 'E'}</b>
      </span>
      <span className="st-label">
        {st.goal.label}
        <small>{hold ? (isTouch ? '按住' : '按住 E／空白鍵') : isTouch ? '點一下' : '按 E／空白鍵'}</small>
      </span>
    </button>
  )
}

/* ---------------- 經文卡片 ---------------- */
/** ['出 30:7','出 30:8','出 40:26'] → '出 30:7–8；40:26' */
function fmtRefs(refs: string[]) {
  const out: string[] = []
  let book = ''
  let i = 0
  while (i < refs.length) {
    const [b, cv] = refs[i].split(' ')
    const [c, v] = cv.split(':').map(Number)
    let j = i
    while (j + 1 < refs.length && refs[j + 1] === `${b} ${c}:${v + (j + 1 - i)}`) j++
    const part = `${c}:${v}${j > i ? `–${v + (j - i)}` : ''}`
    out.push(b === book ? part : `${b} ${part}`)
    book = b
    i = j + 1
  }
  return out.join('；')
}

function VerseCard() {
  const step = useStory((s) => s.step)
  const phase = useStory((s) => s.phase)
  const open = useStory((s) => s.cardOpen)
  const st = currentStep()
  useEffect(() => {
    // 一段時間後自動收起成小標籤
    const t = setTimeout(() => useStory.setState({ cardOpen: false }), 22000)
    return () => clearTimeout(t)
  }, [step])
  if (!st || phase === 'cine' || phase === 'done' || phase === 'wait') return null
  const refs = fmtRefs(st.verses.map((v) => v.ref))
  if (!open)
    return (
      <button className="ui st-card-chip" onClick={() => useStory.setState({ cardOpen: true })}>
        經文・{refs}
      </button>
    )
  return (
    <div key={step} className="ui st-card">
      <div className="st-card-head">
        <span>{refs}</span>
        <button onClick={() => useStory.setState({ cardOpen: false })} aria-label="收起經文">
          收起
        </button>
      </div>
      {st.verses.map((v) => (
        <p key={v.ref}>
          <b>{v.ref.split(' ')[1]}</b>
          {v.text}
        </p>
      ))}
      <div className="st-card-src">和合本・經文明載</div>
    </div>
  )
}

/* ---------------- 對白字幕 ---------------- */
function Dialogue() {
  const line = useStory((s) => s.line)
  const phase = useStory((s) => s.phase)
  if (!line || phase === 'done') return null
  const verse = line.who === '經文'
  return (
    <div key={line.n} className={`ui st-line${verse ? ' verse' : ''}${phase === 'cine' ? ' cine' : ''}`} onClick={nextLine}>
      {!verse && <div className="st-who">{line.who}</div>}
      <p>{verse ? `「${line.text}」` : line.text}</p>
      {line.ref && <div className="st-ref">—— {line.ref}（和合本）</div>}
    </div>
  )
}

/* ---------------- 完成回饋 ---------------- */
function Pulse() {
  const pulse = useStory((s) => s.pulse)
  if (!pulse) return null
  return (
    <div key={pulse.n} className="ui st-pulse">
      <span>✓</span> {pulse.title}
    </div>
  )
}

/* ---------------- 過場：剪接淡入、跳過 ---------------- */
function CineChrome() {
  const phase = useStory((s) => s.phase)
  const cine = useStory((s) => s.cine)
  const shot = useStory((s) => s.shot)
  if (phase !== 'cine' || !cine) return null
  return (
    <>
      <div key={cine.id + shot} className="st-cut" />
      <button className="ui st-skip" onClick={skipCine}>
        跳過過場 <span aria-hidden>▸▸</span>
      </button>
    </>
  )
}

/* ---------------- 章節完成 ---------------- */
const fmt = (s: number) => `${Math.floor(s / 60)} 分 ${String(Math.floor(s % 60)).padStart(2, '0')} 秒`

function Done() {
  const result = useStory((s) => s.result)
  const ch = useStory((s) => s.chapter)
  const done = useStory((s) => s.done)
  if (!result || !ch) return null
  const pct = Math.round((done.length / ch.steps.length) * 100)
  const codex = ch.codex.map((id) => ITEMS.find((i) => i.id === id)).filter(Boolean)
  return (
    <div className="ui st-done">
      <div className="st-done-box">
        <div className="st-done-k">第{chapterNumeral(ch.n)}章　完成</div>
        <h2>{ch.title}</h2>
        <div className="st-done-sub">{ch.subtitle}</div>
        <div className="st-rule" />
        <div className="st-stats">
          <div>
            <b>{pct}%</b>
            <small>完成度</small>
          </div>
          <div>
            <b>{result.cards}</b>
            <small>節經文</small>
          </div>
          <div>
            <b>{fmt(result.seconds)}</b>
            <small>用時</small>
          </div>
        </div>
        <div className="st-codex">
          <div className="st-sec">圖鑑新增</div>
          <div className="st-tags">
            {codex.map((it) => (
              <span key={it!.id} className={result.added.includes(it!.id) ? 'new' : ''}>
                {it!.name}
                {result.added.includes(it!.id) && <em>新</em>}
              </span>
            ))}
          </div>
        </div>
        {ch.next && (
          <div className="st-next">
            <div className="st-sec">
              已解鎖預告・第{chapterNumeral(ch.next.n)}章　{ch.next.title}
            </div>
            <p>{ch.next.teaser}</p>
            <blockquote>
              「{ch.next.verse.text}」<cite>—— {ch.next.verse.ref}</cite>
            </blockquote>
          </div>
        )}
        <div className="st-done-btns">
          <button onClick={() => useShell.getState().toMenu()}>回主選單</button>
          <button onClick={() => stopStory()}>留在會幕自由走走</button>
          <button
            onClick={() => {
              const c = ch
              stopStory()
              useStore.getState().teleportTo(62, 0)
              setTimeout(() => startStory(c, -1), 50)
            }}
          >
            重玩本章
          </button>
        </div>
      </div>
    </div>
  )
}

/** 音訊還沒開（例如網址直接進遊戲）：第一次互動時啟動 */
function useAudioUnlock() {
  useEffect(() => {
    const f = () => {
      if (!audio.started) startAudio()
    }
    window.addEventListener('pointerdown', f, { once: true })
    window.addEventListener('keydown', f, { once: true })
    return () => {
      window.removeEventListener('pointerdown', f)
      window.removeEventListener('keydown', f)
    }
  }, [])
}

export function StoryHUD() {
  const chapter = useStory((s) => s.chapter)
  useActKeys()
  useAudioUnlock()
  const [, force] = useState(0)
  useEffect(() => useStory.subscribe((s, p) => s.step !== p.step && force((n) => n + 1)), [])
  if (!chapter) return null
  return (
    <>
      <Objective />
      <VerseCard />
      <Prompt />
      <Pulse />
      <Dialogue />
      <CineChrome />
      <Done />
    </>
  )
}

/** 過場中（HUD 用來顯示黑邊、隱藏其他介面） */
export const useStoryCine = () => useStory((s) => !!s.chapter && (s.phase === 'cine' || s.phase === 'wait' || s.phase === 'done'))
export const useStoryActive = () => useStory((s) => !!s.chapter)
