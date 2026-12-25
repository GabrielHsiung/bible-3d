/**
 * 最後一週路線的遊戲中 HUD：所在位置、經文卡片（經文由 src/data/bible.ts 的 getVerses() 取和合本）、
 * 地點目錄、鳥瞰、時刻（自動／夜／清晨）、章節目標（第 11 章）、手機搖桿。
 */
import { useEffect, useRef, useState } from 'react'
import { input } from '../../store'
import type { ModeId } from '../../game/scenes'
import { getVerses, type Verse } from '../../data/bible'
import { CONFIDENCE_LABEL, PLACES, POIS, type Poi } from './data'
import { useP, type TodMode } from './state'
import '../Galilee/galilee.css'
import './passion.css'

const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
const BOOK: Record<string, string> = { 可: '馬可福音', 路: '路加福音', 太: '馬太福音', 約: '約翰福音', 來: '希伯來書', 撒下: '撒母耳記下', 出: '出埃及記' }

/** 「路 2:41」→「路加福音 2:41」 */
const fullRef = (k: string) => {
  const m = /^(\S+?)\s*(\d.*)$/.exec(k)
  return m ? `${BOOK[m[1]] ?? m[1]} ${m[2]}` : k
}
/** 卡片上的出處：「可 14:12-16」→「可 14:12–16」，多段用「；」 */
export function fmtRefs(refs: string[]) {
  return refs.map((r) => r.replace('-', '–')).join('；')
}

/** 經文快取（每張卡片的出處只載入一次） */
const vcache = new Map<string, Promise<Verse[]>>()
function useVerses(refs: string[] | null) {
  const key = refs ? refs.join('; ') : ''
  const [state, setState] = useState<{ key: string; v: Verse[] | null; err?: string }>({ key: '', v: null })
  useEffect(() => {
    if (!key) return
    let p = vcache.get(key)
    if (!p) {
      p = getVerses(key)
      vcache.set(key, p)
      p.catch(() => vcache.delete(key))
    }
    let live = true
    p.then((v) => live && setState({ key, v })).catch((e: Error) => live && setState({ key, v: [], err: e.message }))
    return () => void (live = false)
  }, [key])
  return state.key === key ? state : { key, v: null }
}

const Svg = ({ d }: { d: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
)

function PoiCard() {
  const near = useP((s) => s.near)
  const open = useP((s) => s.panel)
  const setPanel = useP((s) => s.setPanel)
  const [shown, setShown] = useState<Poi | null>(null)
  const [vis, setVis] = useState(false)
  const vs = useVerses(open && shown ? shown.refs : null)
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
          {!vs.v && <p className="pa-loading">載入經文…</p>}
          {vs.err && <p className="pa-loading">經文載入失敗：{vs.err}</p>}
          {vs.v?.map((v) => (
            <p key={v.ref}>
              <b>{fullRef(v.ref)}</b> {v.text}
            </p>
          ))}
          <div className="src">經文：和合本。資料：{shown.src}</div>
        </div>
      )}
    </div>
  )
}

function AreaBanner() {
  const area = useP((s) => s.area)
  const dawn = useP((s) => s.dawn)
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
      <div className="zone-sub">{dawn ? '耶路撒冷・七日的第一日清早' : '耶路撒冷・逾越節的夜'}</div>
    </div>
  )
}

function Places() {
  const open = useP((s) => s.index)
  const setIndex = useP((s) => s.setIndex)
  const go = useP((s) => s.go)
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

/** 第 11 章「最後的一週」的目標：上房 → 汲淪溪 → 客西馬尼 → 各各他 → 空墳墓 */
const GOALS: Record<number, { id: string; text: string }[]> = {
  11: [
    { id: 'supper', text: '上樓，到擺設整齊的大廳（可 14:15）' },
    { id: 'footwash', text: '找到洗腳的盆與手巾（約 13:4–5）' },
    { id: 'caiaphas', text: '大祭司院子裡的炭火（約 18:18）' },
    { id: 'steps', text: '走古台階路下到汲淪溪（約 18:1）' },
    { id: 'pray', text: '客西馬尼：禱告的大石頭（路 22:41）' },
    { id: 'oilpress', text: '走進油醡洞' },
    { id: 'golgotha', text: '出西城門，到各各他（約 19:17）' },
    { id: 'empty', text: '清晨，走進空墳墓（可 16:2–6）' },
  ],
}

function Objective({ chapter }: { chapter?: number }) {
  const seen = useP((s) => s.seen)
  const goals = chapter ? GOALS[chapter] : undefined
  if (!goals) return null
  const done = goals.filter((g) => seen.includes(g.id)).length
  return (
    <div className="ui gl-goal pa-goal">
      <div className="gl-goal-head">
        第十一章・最後的一週　{done}／{goals.length}
      </div>
      {goals.map((g) => (
        <div key={g.id} className={seen.includes(g.id) ? 'done' : ''}>
          {seen.includes(g.id) ? '✓' : '○'} {g.text}
        </div>
      ))}
    </div>
  )
}

const TOD_NEXT: Record<TodMode, TodMode> = { auto: 'night', night: 'dawn', dawn: 'auto' }
const TOD_NAME: Record<TodMode, string> = { auto: '時刻：跟著路線（城外是清晨）', night: '時刻：逾越節的夜', dawn: '時刻：七日的第一日清早' }

export function PassionHUD({ mode, chapter }: { mode: ModeId; chapter?: number }) {
  const cutaway = useP((s) => s.cutaway)
  const toggle = useP((s) => s.toggleCutaway)
  const index = useP((s) => s.index)
  const setIndex = useP((s) => s.setIndex)
  const area = useP((s) => s.area)
  const todMode = useP((s) => s.todMode)
  const setTod = useP((s) => s.setTodMode)
  const dawn = useP((s) => s.dawn)
  const [hint, setHint] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setHint(false), 10000)
    return () => clearTimeout(t)
  }, [])
  void mode
  return (
    <>
      <div className="wordmark">
        最後的一週
        <small>{area || '上城'}・{dawn ? '清晨' : '夜'}</small>
      </div>
      <div className="ui iconbar">
        <button className={`ibtn${index ? ' on' : ''}`} aria-label="地點目錄" onClick={() => setIndex(!index)}>
          <Svg d="M4 6h16M4 12h16M4 18h10" />
          <span className="tip">地點目錄</span>
        </button>
        <button className={`ibtn${todMode !== 'auto' ? ' on' : ''}`} aria-label="時刻" onClick={() => setTod(TOD_NEXT[todMode])}>
          {todMode === 'dawn' || (todMode === 'auto' && dawn) ? <Svg d="M12 3v2M5 12H3m18 0h-2M6.3 6.3 5 5m13.7 1.3L20 5M7 16a5 5 0 0 1 10 0M3 19h18" /> : <Svg d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />}
          <span className="tip">{TOD_NAME[todMode]}</span>
        </button>
        <button className={`ibtn${cutaway ? ' on' : ''}`} aria-label="鳥瞰" onClick={toggle}>
          <Svg d="M2 12c3-4 6-6 10-6s7 2 10 6c-3 4-6 6-10 6s-7-2-10-6zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
          <span className="tip">鳥瞰：從高處看整條路線</span>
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
          {isTouch ? '左下搖桿移動、拖曳畫面轉視角。' : 'WASD 移動、Shift 跑、拖曳滑鼠轉視角、C 鳥瞰、T 切換時刻。'}
          逾越節的晚上，你站在上城的大街上：上房的外梯在右手邊。往東出城門，石階一路下到汲淪溪與客西馬尼；往西出城門，就是清晨的各各他與園中的墳墓。距離經過壓縮。
        </div>
      )}
    </>
  )
}
