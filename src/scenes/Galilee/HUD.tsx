/**
 * 加利利的遊戲中 HUD：所在位置、經文卡片、地點目錄、鳥瞰、章節目標（第 10 章）、手機搖桿。
 */
import { useEffect, useRef, useState } from 'react'
import { input } from '../../store'
import type { ModeId } from '../../game/scenes'
import verses from './verses.json'
import { CONFIDENCE_LABEL, PLACES, POIS, type Poi } from './data'
import { useG } from './state'
import './galilee.css'

const V = verses as Record<string, string>
const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
const BOOK: Record<string, string> = { 可: '馬可福音', 路: '路加福音', 太: '馬太福音', 申: '申命記', 約: '約翰福音', 賽: '以賽亞書' }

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
  const near = useG((s) => s.near)
  const open = useG((s) => s.panel)
  const setPanel = useG((s) => s.setPanel)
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
    <div className={`ui card gl-card${vis ? ' in' : ''}${open ? ' open' : ''}`}>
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
  const area = useG((s) => s.area)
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
      <div className="zone-sub">加利利・主後一世紀的春天</div>
    </div>
  )
}

function Places() {
  const open = useG((s) => s.index)
  const setIndex = useG((s) => s.setIndex)
  const go = useG((s) => s.go)
  if (!open) return null
  return (
    <div className="ui gl-index">
      <div className="gl-index-head">
        <b>地點</b>
        <button className="link" onClick={() => setIndex(false)}>
          關閉
        </button>
      </div>
      {PLACES.map((p) => (
        <button key={p.id} className="gl-row" onClick={() => go(p.at, p.look)}>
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

/** 第 10 章「加利利的春天」的目標：海邊的呼召、會堂、彼得的家、拆了房頂、稅關、拿撒勒的會堂 */
const GOALS: Record<number, { id: string; text: string }[]> = {
  10: [
    { id: 'call', text: '到海邊看漁夫撒網（可 1:16–20）' },
    { id: 'synagogue', text: '走進迦百農的會堂（可 1:21–28）' },
    { id: 'peter', text: '到彼得的家門前（可 1:29–34）' },
    { id: 'roof', text: '從外梯上屋頂，看拆開的房頂（可 2:1–12）' },
    { id: 'tax', text: '找到坐在稅關上的利未（可 2:14）' },
    { id: 'nsyn', text: '去拿撒勒的會堂（路 4:16–30）' },
  ],
}

function Objective({ chapter }: { chapter?: number }) {
  const seen = useG((s) => s.seen)
  const goals = chapter ? GOALS[chapter] : undefined
  if (!goals) return null
  const done = goals.filter((g) => seen.includes(g.id)).length
  return (
    <div className="ui gl-goal">
      <div className="gl-goal-head">
        第十章・加利利的春天　{done}／{goals.length}
      </div>
      {goals.map((g) => (
        <div key={g.id} className={seen.includes(g.id) ? 'done' : ''}>
          {seen.includes(g.id) ? '✓' : '○'} {g.text}
        </div>
      ))}
    </div>
  )
}

export function GalileeHUD({ mode, chapter }: { mode: ModeId; chapter?: number }) {
  const cutaway = useG((s) => s.cutaway)
  const toggle = useG((s) => s.toggleCutaway)
  const index = useG((s) => s.index)
  const setIndex = useG((s) => s.setIndex)
  const area = useG((s) => s.area)
  const [hint, setHint] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setHint(false), 9000)
    return () => clearTimeout(t)
  }, [])
  void mode
  return (
    <>
      <div className="wordmark">
        加利利
        <small>{area || '迦百農'}・主後一世紀</small>
      </div>
      <div className="ui iconbar">
        <button className={`ibtn${index ? ' on' : ''}`} aria-label="地點目錄" onClick={() => setIndex(!index)}>
          <Svg d="M4 6h16M4 12h16M4 18h10" />
          <span className="tip">地點目錄</span>
        </button>
        <button className={`ibtn${cutaway ? ' on' : ''}`} aria-label="鳥瞰" onClick={toggle}>
          <Svg d="M2 12c3-4 6-6 10-6s7 2 10 6c-3 4-6 6-10 6s-7-2-10-6zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
          <span className="tip">鳥瞰：從湖上看迦百農</span>
        </button>
      </div>
      <Objective chapter={chapter} />
      <AreaBanner />
      {!cutaway && <PoiCard />}
      <Places />
      {isTouch && <Joystick />}
      {cutaway && <div className="hint gl-hint">鳥瞰：拖曳可繞著看。再按一次回到玩家。</div>}
      {hint && !cutaway && (
        <div className="hint gl-hint">
          {isTouch ? '左下搖桿移動、拖曳畫面轉視角。' : 'WASD 移動、Shift 跑、拖曳滑鼠轉視角、C 鳥瞰。'}
          你站在迦百農的碼頭上：往北是村子與會堂，往東沿湖岸可以走到撒網的漁夫和拖上岸的船；右上角「地點目錄」可以去拿撒勒。
        </div>
      )}
    </>
  )
}
