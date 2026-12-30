/**
 * 雲柱火柱（民 9）的遊戲中 HUD：時刻（播放／暫停、快轉、跳到白日／黃昏／夜／黎明）、「雲彩收上去」按鈕、
 * 隨時刻與拔營進度自動出現的經文卡片（getVerses() 取和合本，標可信度）、經文目錄、所在支派、手機搖桿。
 */
import { useEffect, useRef, useState } from 'react'
import { input, useStore } from '../../store'
import { getVerses, type Verse } from '../../data/bible'
import { CUBITS } from '../../data/tabernacle'
import { CARDS, CONFIDENCE_LABEL, TRIBES, LEVITES, cardById, type Card } from './data'
import { JOURNEY_NAME, MARCH_V, WALK_PACE, clock, marchRate, timeName, usePillar } from './state'
import { blockAt, campLayout } from './layout'
import { skipJourney, startJourney } from './world'
import '../Galilee/galilee.css'
import './pillar.css'

const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
const BOOK: Record<string, string> = { 民: '民數記', 出: '出埃及記', 詩: '詩篇', 歌: '雅歌' }
const fullRef = (k: string) => {
  const m = /^(\S+?)\s*(\d.*)$/.exec(k)
  return m ? `${BOOK[m[1]] ?? m[1]} ${m[2]}` : k
}
const fmtRefs = (refs: string[]) => refs.map((r) => r.replace('-', '–')).join('；')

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

/** 依時刻、拔營進度、玩家所在位置，決定自動顯示哪一張卡片 */
function autoCard(where: number): string {
  const s = usePillar.getState()
  switch (s.journey) {
    case 'lift':
      return 'follow'
    case 'strike':
      return 'trumpet'
    case 'march':
      return clock.jt < 18 ? 'order' : 'ark'
    case 'stop':
      return 'depart'
    case 'pitch':
      return 'glory'
    default:
      break
  }
  if (clock.fire > 0.05 && clock.fire < 0.95) return 'pillar'
  if (clock.fire >= 0.95) return where >= 0 && where < 12 ? 'fires' : 'night'
  if (where >= 12) return 'levites'
  if (where >= 0) return 'banner'
  return 'cover'
}

function CardView({ card }: { card: Card }) {
  const open = usePillar((s) => s.panel)
  const setPanel = usePillar((s) => s.setPanel)
  const [vis, setVis] = useState(false)
  const vs = useVerses(open ? card.refs : null)
  useEffect(() => {
    setVis(false)
    const r = requestAnimationFrame(() => setVis(true))
    return () => cancelAnimationFrame(r)
  }, [card.id])
  return (
    <div className={`ui card gl-card${vis ? ' in' : ''}${open ? ' open' : ''}`}>
      <div className="card-head">
        <div>
          <div className="card-title">{card.title}</div>
          <div className="card-ref">{fmtRefs(card.refs)}</div>
        </div>
        <span className={`badge ${card.confidence}`}>{CONFIDENCE_LABEL[card.confidence]}</span>
      </div>
      <p className="note">{card.note}</p>
      <button className="link" onClick={() => setPanel(!open)}>
        {open ? '收起經文 ▴' : '展開經文（和合本）▾'}
      </button>
      {open && (
        <div className="verses">
          {!vs.v && <p className="pl-loading">載入經文…</p>}
          {vs.err && <p className="pl-loading">經文載入失敗：{vs.err}</p>}
          {vs.v?.map((v) => (
            <p key={v.ref}>
              <b>{fullRef(v.ref)}</b> {v.text}
            </p>
          ))}
          <div className="src">經文：和合本。{card.src}</div>
        </div>
      )}
    </div>
  )
}

function Cards() {
  const card = usePillar((s) => s.card)
  const setCard = usePillar((s) => s.setCard)
  const quality = useStore((s) => s.quality)
  const cubit = useStore((s) => s.cubit)
  const pinned = useRef<{ id: string; until: number } | null>(null)
  const [where, setWhere] = useState(-1)
  useEffect(() => {
    const C = CUBITS[cubit].meters
    const L = campLayout(C, quality)
    const iv = setInterval(() => {
      const w = blockAt(L, input.player.x, input.player.z)
      // 利未人：院子外圍 40 m 內
      const lv = w < 0 && Math.abs(input.player.x) < 70 && Math.abs(input.player.z) < 58 ? 12 : w
      setWhere(lv)
      const pin = pinned.current
      if (pin && performance.now() < pin.until) return setCard(pin.id)
      pinned.current = null
      setCard(autoCard(lv))
    }, 400)
    const onPin = (e: Event) => {
      pinned.current = { id: (e as CustomEvent<string>).detail, until: performance.now() + 25000 }
      setCard(pinned.current.id)
    }
    window.addEventListener('pillar-card', onPin)
    return () => {
      clearInterval(iv)
      window.removeEventListener('pillar-card', onPin)
    }
  }, [quality, cubit, setCard])
  const c = card ? cardById(card) : null
  return (
    <>
      {c && <CardView card={c} />}
      <WhereBanner where={where} />
    </>
  )
}

function WhereBanner({ where }: { where: number }) {
  const [k, setK] = useState(0)
  const last = useRef(-2)
  useEffect(() => {
    if (where !== last.current) {
      last.current = where
      if (where >= 0) setK((n) => n + 1)
    }
  }, [where])
  if (!k || where < 0) return null
  const t = where < 12 ? TRIBES[where] : null
  return (
    <div key={k} className="zone">
      <div className="zone-rule" />
      <div className="zone-name">{t ? `${t.name}支派` : '利未人'}</div>
      <div className="zone-sub">
        {t ? (
          <>
            <span className="pl-tribe" style={{ background: t.color }} />
            {`${{ E: '東方・猶大營', S: '南方・流便營', W: '西方・以法蓮營', N: '北方・但營' }[t.side]}・${t.pop.toLocaleString()} 人（民 2）`}
          </>
        ) : (
          `${LEVITES.map((l) => l.name).join('、')}・在會幕四圍（民 3）`
        )}
      </div>
    </div>
  )
}

function Index({ onClose }: { onClose: () => void }) {
  return (
    <div className="ui gl-index">
      <div className="gl-index-head">
        <b>經文</b>
        <button className="link" onClick={onClose}>
          關閉
        </button>
      </div>
      {CARDS.map((c) => (
        <button
          key={c.id}
          className="gl-row"
          onClick={() => {
            window.dispatchEvent(new CustomEvent('pillar-card', { detail: c.id }))
            onClose()
          }}
        >
          {c.title}　<small style={{ color: 'var(--ink-dim)' }}>{fmtRefs(c.refs)}</small>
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

const JUMPS: { name: string; h: number }[] = [
  { name: '白日', h: 11 },
  { name: '黃昏', h: 18.2 },
  { name: '夜', h: 22 },
  { name: '黎明', h: 5.5 },
]
const FASTS = [1, 6, 20]

export function PillarHUD() {
  const playing = usePillar((s) => s.playing)
  const fast = usePillar((s) => s.fast)
  const hour = usePillar((s) => s.hourShown)
  const journey = usePillar((s) => s.journey)
  const legs = usePillar((s) => s.legs)
  const follow = usePillar((s) => s.follow)
  const [index, setIndex] = useState(false)
  const [hint, setHint] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setHint(false), 12000)
    return () => clearTimeout(t)
  }, [])
  const hh = Math.floor(hour)
  const mm = Math.floor((hour - hh) * 60)
  const camped = journey === 'camped'
  return (
    <>
      <div className="wordmark">
        雲柱火柱
        <small>民數記 9:15–23・西奈的曠野{legs ? `・第 ${legs + 1} 站` : ''}</small>
      </div>
      <div className="ui pl-bar">
        <div className="pl-clock">
          {String(hh).padStart(2, '0')}:{String(mm).padStart(2, '0')}
          <small>{timeName(hour)}</small>
        </div>
        <button className="pl-b" aria-label={playing ? '暫停時間' : '播放時間'} onClick={() => usePillar.getState().setPlaying(!playing)}>
          {playing ? '❚❚' : '▶'}
        </button>
        {FASTS.map((f) => (
          <button key={f} className={`pl-b${fast === f && playing ? ' on' : ''}`} onClick={() => usePillar.setState({ fast: f, playing: true })}>
            ×{f}
          </button>
        ))}
        <span className="pl-sep" />
        {JUMPS.map((j) => (
          <button key={j.name} className="pl-b" onClick={() => void (clock.h = j.h)}>
            {j.name}
          </button>
        ))}
      </div>
      {!camped && (
        <div className="pl-phase">
          {JOURNEY_NAME[journey]}
          {journey === 'march' && (
            <small>
              {follow ? '跟著猶大營走・實際步速' : `時間壓縮 ×${Math.round((MARCH_V * marchRate(false, 1)) / WALK_PACE)}`}
              {follow && fast > 1 && playing ? '・加倍（要跑才跟得上）' : ''}
            </small>
          )}
        </div>
      )}
      <button
        className={`ui pl-follow${follow ? ' on' : ''}`}
        aria-pressed={follow}
        onClick={() => usePillar.getState().setFollow(!follow)}
      >
        {follow ? '跟著隊伍走' : '自動運鏡'}
        <small>起行時・V 鍵切換</small>
      </button>
      {follow && journey === 'march' && <div className="hint gl-hint pl-fhint">{isTouch ? '推搖桿往前，跟著猶大營往東走' : '按住 W 往前走，跟著猶大營往東走；Shift 跑步'}</div>}
      <button className="ui pl-go" onClick={() => (camped ? startJourney() : skipJourney())}>
        {camped ? '雲彩收上去' : '跳過'}
        <small>{camped ? '起行（民 9:17）・G 鍵' : '直接再安營'}</small>
      </button>
      <div className="ui iconbar">
        <button className={`ibtn${index ? ' on' : ''}`} aria-label="經文目錄" onClick={() => setIndex(!index)}>
          <Svg d="M4 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H4zM20 5h-5a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h6z" />
          <span className="tip">經文目錄</span>
        </button>
      </div>
      {index && <Index onClose={() => setIndex(false)} />}
      <Cards />
      {isTouch && (camped || (follow && journey !== 'lift' && journey !== 'strike')) && <Joystick />}
      {hint && camped && (
        <div className="hint gl-hint">
          {isTouch ? '左下搖桿移動、拖曳畫面轉視角。' : 'WASD 移動、Shift 跑、拖曳滑鼠轉視角；空白鍵暫停時間、F 快轉、G 雲彩收上去。'}
          你在猶大營的前排，會幕在西邊。看著太陽落下：雲柱的底部會先透出火光。
        </div>
      )}
    </>
  )
}
