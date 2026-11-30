/**
 * 希律聖殿的遊戲中 HUD：所在位置、經文卡片、地點目錄、剖面、章節目標、手機搖桿。
 */
import { useEffect, useRef, useState } from 'react'
import { input } from '../../store'
import type { ModeId } from '../../game/scenes'
import verses from './verses.json'
import { CONFIDENCE_LABEL, PLACES, POIS, type Poi } from './data'
import { useH } from './state'
import './herod.css'

const V = verses as Record<string, string>
const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
const BOOK: Record<string, string> = { 路: '路加福音', 約: '約翰福音', 可: '馬可福音', 太: '馬太福音', 徒: '使徒行傳', 詩: '詩篇' }

/** 「路2:41」→「路加福音 2:41」 */
const fullRef = (k: string) => {
  const m = /^(\D+)(.*)$/.exec(k)
  return m ? `${BOOK[m[1]] ?? m[1]} ${m[2]}` : k
}
/** 連續的經節合併成「路 2:41–52」 */
export function fmtRefs(refs: string[]) {
  const out: string[] = []
  let i = 0
  while (i < refs.length) {
    const m = /^(\D+)(\d+):(\d+)$/.exec(refs[i])
    if (!m) {
      out.push(refs[i++])
      continue
    }
    let j = i
    while (j + 1 < refs.length) {
      const n = /^(\D+)(\d+):(\d+)$/.exec(refs[j + 1])
      const p = /^(\D+)(\d+):(\d+)$/.exec(refs[j])!
      if (n && n[1] === m[1] && n[2] === m[2] && +n[3] === +p[3] + 1) j++
      else break
    }
    const last = /^(\D+)(\d+):(\d+)$/.exec(refs[j])!
    out.push(`${m[1]} ${m[2]}:${m[3]}${j > i ? '–' + last[3] : ''}`)
    i = j + 1
  }
  return out.join('；')
}

const Svg = ({ d }: { d: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
)

function PoiCard() {
  const near = useH((s) => s.near)
  const open = useH((s) => s.panel)
  const setPanel = useH((s) => s.setPanel)
  const [shown, setShown] = useState<Poi | null>(null)
  const [vis, setVis] = useState(false)
  useEffect(() => {
    const p = POIS.find((q) => q.id === near) ?? null
    if (p) {
      setShown(p)
      const r = requestAnimationFrame(() => setVis(true))
      return () => cancelAnimationFrame(r)
    }
    setVis(false)
    const t = setTimeout(() => setShown(null), 450)
    return () => clearTimeout(t)
  }, [near])
  if (!shown) return null
  return (
    <div className={`ui card hd-card${vis ? ' in' : ''}${open ? ' open' : ''}`}>
      <div className="card-head">
        <div>
          <div className="card-title">{shown.name}</div>
          <div className="card-ref">{fmtRefs(shown.refs)}</div>
        </div>
        <span className={`badge ${shown.confidence}`}>{CONFIDENCE_LABEL[shown.confidence]}</span>
      </div>
      {shown.dims && (
        <div className="dims">
          {shown.dims.map((d) => (
            <div key={d.label}>
              <span>{d.label}</span>
              {d.value}
            </div>
          ))}
        </div>
      )}
      <p className="note">{shown.note}</p>
      <button className="link" onClick={() => setPanel(!open)}>
        {open ? '收起經文 ▴' : '展開經文 ▾'}
      </button>
      {open && (
        <div className="verses">
          {shown.refs.map((r) => (
            <p key={r}>
              <b>{fullRef(r)}</b> {V[r] ?? ''}
            </p>
          ))}
          <div className="src">經文：和合本。資料：{shown.src}</div>
        </div>
      )}
    </div>
  )
}

function AreaBanner() {
  const area = useH((s) => s.area)
  const [k, setK] = useState(0)
  const last = useRef('')
  useEffect(() => {
    if (area && area !== last.current) {
      last.current = area
      setK((n) => n + 1)
    }
  }, [area])
  if (!k) return null
  return (
    <div key={k} className="zone">
      <div className="zone-rule" />
      <div className="zone-name">{area}</div>
      <div className="zone-sub">希律聖殿・主後一世紀的逾越節</div>
    </div>
  )
}

function Places() {
  const open = useH((s) => s.index)
  const setIndex = useH((s) => s.setIndex)
  const go = useH((s) => s.go)
  if (!open) return null
  return (
    <div className="ui hd-index">
      <div className="hd-index-head">
        <b>地點</b>
        <button className="link" onClick={() => setIndex(false)}>
          關閉
        </button>
      </div>
      {PLACES.map((p) => (
        <button key={p.id} className="hd-row" onClick={() => go(p.at, p.look)}>
          {p.name}
        </button>
      ))}
    </div>
  )
}

function Joystick() {
  const base = useRef<HTMLDivElement>(null)
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const id = useRef<number | null>(null)
  const R = 46
  const move = (cx: number, cy: number) => {
    const r = base.current!.getBoundingClientRect()
    let dx = cx - (r.left + r.width / 2)
    let dy = cy - (r.top + r.height / 2)
    const d = Math.hypot(dx, dy)
    if (d > R) {
      dx = (dx / d) * R
      dy = (dy / d) * R
    }
    setKnob({ x: dx, y: dy })
    input.joy.x = dx / R
    input.joy.y = -dy / R
  }
  const end = () => {
    id.current = null
    setKnob({ x: 0, y: 0 })
    input.joy.x = 0
    input.joy.y = 0
  }
  return (
    <div
      ref={base}
      className="ui joystick"
      onPointerDown={(e) => {
        e.stopPropagation()
        id.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e.clientX, e.clientY)
      }}
      onPointerMove={(e) => id.current === e.pointerId && move(e.clientX, e.clientY)}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <div className="knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  )
}

/** 章節目標：第 9 章找到孩子；第 11 章走過潔淨聖殿、寡婦的小錢、所羅門廊、預言聖殿被毀的地方 */
const GOALS: Record<number, { id: string; text: string }[]> = {
  9: [
    { id: 'stairs', text: '隨著朝聖的人走上南側台階' },
    { id: 'women', text: '走進婦女院' },
    { id: 'teachers', text: '在所羅門廊找到坐在教師中間的孩子' },
  ],
  11: [
    { id: 'changers', text: '兌換銀錢的桌子（可 11:15）' },
    { id: 'treasury', text: '奉獻箱旁的寡婦（可 12:41）' },
    { id: 'solomon', text: '所羅門廊（約 10:23）' },
    { id: 'sanctuary', text: '看殿宇的石頭（太 24:1–2）' },
  ],
}

function Objective({ chapter }: { chapter?: number }) {
  const seen = useH((s) => s.seen)
  const goals = chapter ? GOALS[chapter] : undefined
  if (!goals) return null
  const done = goals.filter((g) => seen.includes(g.id)).length
  return (
    <div className="ui hd-goal">
      <div className="hd-goal-head">
        {chapter === 9 ? '第九章・十二歲的孩子' : '第十一章・最後的一週'}　{done}／{goals.length}
      </div>
      {goals.map((g) => (
        <div key={g.id} className={seen.includes(g.id) ? 'done' : ''}>
          {seen.includes(g.id) ? '✓' : '○'} {g.text}
        </div>
      ))}
    </div>
  )
}

export function HerodHUD({ mode, chapter }: { mode: ModeId; chapter?: number }) {
  const cutaway = useH((s) => s.cutaway)
  const toggle = useH((s) => s.toggleCutaway)
  const index = useH((s) => s.index)
  const setIndex = useH((s) => s.setIndex)
  const area = useH((s) => s.area)
  const [hint, setHint] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setHint(false), 9000)
    return () => clearTimeout(t)
  }, [])
  void mode
  return (
    <>
      <div className="wordmark">
        希律聖殿
        <small>{area || '耶路撒冷'}・主後一世紀</small>
      </div>
      <div className="ui iconbar">
        <button className={`ibtn${index ? ' on' : ''}`} aria-label="地點目錄" onClick={() => setIndex(!index)}>
          <Svg d="M4 6h16M4 12h16M4 18h10" />
          <span className="tip">地點目錄</span>
        </button>
        <button className={`ibtn${cutaway ? ' on' : ''}`} aria-label="剖面" onClick={toggle}>
          <Svg d="M4 20V8l8-5 8 5v12M12 3v17M4 20h16" />
          <span className="tip">剖面：看聖所與至聖所</span>
        </button>
      </div>
      <Objective chapter={chapter} />
      <AreaBanner />
      {!cutaway && <PoiCard />}
      <Places />
      {isTouch && <Joystick />}
      {cutaway && <div className="hint hd-hint">剖面：殿的南牆與屋頂拿掉了。左邊是聖所（燈臺、陳設餅桌、香壇），兩層幔子後面是至聖所。拖曳可繞著看，再按一次回到玩家。</div>}
      {hint && !cutaway && (
        <div className="hint hd-hint">
          {isTouch ? '左下搖桿移動、拖曳畫面轉視角。' : 'WASD 移動、Shift 跑、拖曳滑鼠轉視角、C 剖面。'}
          從下城的街道走上南側台階，經戶勒門的通道上聖殿山。
        </div>
      )}
    </>
  )
}
