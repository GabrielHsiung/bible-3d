/**
 * K-2 圖鑑畫面：器具、地點、人物。資料在 src/data/codex.ts。
 * 未解鎖顯示剪影與問號；點開看尺寸（肘）、可信度、說明與經文全文（getVerses）。
 * 鍵盤：←→↑↓ 選擇、Enter 打開、Esc 關閉／返回、Q 進測驗；觸控與滑鼠都能用。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useShell } from '../game/shell'
import { CUBITS } from '../data/tabernacle'
import { getVerses, type Verse } from '../data/bible'
import { CODEX, CONF_DESC, CONF_LABEL, ERAS, KIND_LABEL, isUnlocked, type CodexEntry, type CodexKind } from '../data/codex'
import { ui } from '../audio/ui'
import { KeyHints, PageHead, useMenuKeys } from './menu'
import './codex.css'

type Filter = 'all' | CodexKind
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'item', label: '器具' },
  { id: 'place', label: '地點' },
  { id: 'person', label: '人物' },
]

/** 剪影圖示（解鎖後是金色線條，未解鎖是暗色剪影＋問號） */
export function KindIcon({ kind, locked, size = 34 }: { kind: CodexKind; locked?: boolean; size?: number }) {
  const fill = locked ? 'currentColor' : 'none'
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} className="cx-ico" aria-hidden>
      <g fill={fill} stroke="currentColor" strokeWidth={locked ? 0 : 1.2} strokeLinejoin="round" strokeLinecap="round">
        {kind === 'item' && <path d="M14 8h12M16 8c0 4-5 6-5 14a9 9 0 0 0 18 0c0-8-5-10-5-14M13 34h14l-2-3H15z" />}
        {kind === 'place' && <path d="M6 34V18l14-10 14 10v16zM16 34V24a4 4 0 0 1 8 0v10" />}
        {kind === 'person' && <path d="M20 6a5 5 0 1 1 0 10 5 5 0 1 1 0-10zM10 35c0-10 4-16 10-16s10 6 10 16z" />}
      </g>
      {locked && (
        <text x="20" y="27" textAnchor="middle" fontSize="15" fontFamily="serif" fill="rgba(255,240,210,.55)">
          ?
        </text>
      )}
    </svg>
  )
}

const ERA_CUBIT: Partial<Record<CodexEntry['era'], number>> = { solomon: 0.525, herod: 0.525 }

function fmtDim(d: CodexEntry['dims'][number], meters: number) {
  if (d.text) return d.text
  if (d.cubits == null) return '經文未記載'
  const m = d.cubits * meters
  return `${d.cubits} 肘（約 ${m < 10 ? m.toFixed(2) : m.toFixed(1)} m）`
}

const MAX_VERSES = 12

function Verses({ refs }: { refs: string }) {
  const [vs, setVs] = useState<Verse[] | null>(null)
  const [err, setErr] = useState(false)
  useEffect(() => {
    let alive = true
    setVs(null)
    setErr(false)
    if (!refs) return
    getVerses(refs)
      .then((v) => alive && setVs(v))
      .catch(() => alive && setErr(true))
    return () => {
      alive = false
    }
  }, [refs])
  if (!refs) return null
  if (err) return <p className="cx-muted">經文載入失敗（離線時可能無法讀取）。</p>
  if (!vs) return <p className="cx-muted">載入經文中…</p>
  const shown = vs.slice(0, MAX_VERSES)
  return (
    <div className="cx-verses">
      {shown.map((v) => (
        <p key={v.ref}>
          <b>{v.ref.replace(/^\S+\s/, '')}</b>
          {v.text}
        </p>
      ))}
      {vs.length > MAX_VERSES && <p className="cx-muted">……還有 {vs.length - MAX_VERSES} 節</p>}
    </div>
  )
}

function Detail({ e, unlocked, onClose, onStep, pos }: { e: CodexEntry; unlocked: boolean; onClose: () => void; onStep: (d: number) => void; pos: string }) {
  const cubit = useShell((s) => s.save.settings.cubit)
  const meters = ERA_CUBIT[e.era] ?? CUBITS[cubit].meters
  const era = ERAS.find((x) => x.id === e.era)
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    body.current?.scrollTo({ top: 0 })
  }, [e.id])
  return (
    <div className="cx-detail-wrap" onClick={onClose}>
      <article className="cx-detail" onClick={(ev) => ev.stopPropagation()} role="dialog" aria-label={unlocked ? e.name : '未發現'}>
        <header className="cx-d-head">
          <span className={`cx-d-ico${unlocked ? '' : ' locked'}`}>
            <KindIcon kind={e.kind} locked={!unlocked} size={44} />
          </span>
          <span className="cx-d-title">
            <small>
              {KIND_LABEL[e.kind]}・{era?.name}
            </small>
            <b>{unlocked ? e.name : '？？？'}</b>
          </span>
          <button className="cx-x" onClick={onClose} aria-label="關閉">
            ×
          </button>
        </header>
        <div className="cx-d-body" ref={body}>
          {unlocked ? (
            <>
              <div className={`cx-conf c-${e.confidence}`}>
                <i />
                {CONF_LABEL[e.confidence]}
                <small>{CONF_DESC[e.confidence]}</small>
              </div>
              {e.dims.length > 0 && (
                <dl className="cx-dims">
                  {e.dims.map((d) => (
                    <div key={d.label}>
                      <dt>{d.label}</dt>
                      <dd>{fmtDim(d, meters)}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {e.dims.some((d) => d.cubits != null) && (
                <p className="cx-muted cx-cubit">
                  一肘 = {meters} m{ERA_CUBIT[e.era] ? '（這個場景用長肘）' : `（${CUBITS[cubit].label}，可在設定中切換）`}
                </p>
              )}
              <p className="cx-note">{e.note}</p>
              <div className="cx-sec">經文・{e.refLabel ?? (e.refs || '—')}</div>
              <Verses refs={e.refs} />
              {e.src && <p className="cx-src">{e.src}</p>}
            </>
          ) : (
            <div className="cx-locked">
              <p>還沒有發現這一項。</p>
              <p className="cx-hint">{e.hint}</p>
            </div>
          )}
        </div>
        <footer className="cx-d-foot">
          <button onClick={() => onStep(-1)} aria-label="上一項">
            ‹ 上一項
          </button>
          <span>{pos}</span>
          <button onClick={() => onStep(1)} aria-label="下一項">
            下一項 ›
          </button>
        </footer>
      </article>
    </div>
  )
}

export default function CodexPage() {
  const go = useShell((s) => s.go)
  const visited = useShell((s) => s.save.visited)
  const completed = useShell((s) => s.save.completed)
  const best = useShell((s) => s.save.quiz.best)
  const [filter, setFilter] = useState<Filter>(() => (sessionStorageGet('cx.filter') as Filter) || 'all')
  const [i, setI] = useState(0)
  const [open, setOpen] = useState<number | null>(null)
  const grid = useRef<HTMLDivElement>(null)

  const list = useMemo(() => {
    const l = CODEX.filter((e) => filter === 'all' || e.kind === filter)
    // 依時期分組（ERAS 的順序）
    return ERAS.flatMap((era) => l.filter((e) => e.era === era.id))
  }, [filter])
  const unlocked = useMemo(() => new Set(CODEX.filter((e) => isUnlocked(e, visited, completed)).map((e) => e.id)), [visited, completed])
  const total = CODEX.length
  const got = unlocked.size

  useEffect(() => {
    sessionStorageSet('cx.filter', filter)
    setI(0)
  }, [filter])
  useEffect(() => {
    document.getElementById(`cx-${i}`)?.scrollIntoView({ block: 'nearest' })
  }, [i])

  const cols = () => {
    const g = grid.current?.querySelector('.cx-grid') as HTMLElement | null
    if (!g) return 1
    return Math.max(1, getComputedStyle(g).gridTemplateColumns.split(' ').length)
  }
  const mv = (d: number) =>
    setI((v) => {
      const n = Math.min(list.length - 1, Math.max(0, v + d))
      if (n !== v) ui.move()
      return n
    })
  const step = (d: number) => {
    setOpen((o) => {
      if (o == null) return o
      const n = (o + d + list.length) % list.length
      setI(n)
      ui.move()
      return n
    })
  }
  const cycleFilter = (d: number) => {
    const k = FILTERS.findIndex((f) => f.id === filter)
    setFilter(FILTERS[(k + d + FILTERS.length) % FILTERS.length].id)
    ui.move()
  }
  const toQuiz = () => {
    ui.select()
    go('quiz')
  }

  useMenuKeys({
    left: () => (open != null ? step(-1) : mv(-1)),
    right: () => (open != null ? step(1) : mv(1)),
    up: () => (open != null ? undefined : mv(-cols())),
    down: () => (open != null ? undefined : mv(cols())),
    enter: () => {
      if (open != null) return setOpen(null)
      ui.select()
      setOpen(i)
    },
    back: () => {
      ui.back()
      if (open != null) setOpen(null)
      else go('menu')
    },
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault()
        cycleFilter(e.shiftKey ? -1 : 1)
      } else if (e.code === 'KeyQ' && open == null) toQuiz()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  let k = -1
  return (
    <section className="page cx-page">
      <PageHead kicker="收藏" title="圖鑑" onBack={() => go('menu')} />
      <div className="cx-bar">
        <div className="cx-prog" aria-label={`已收錄 ${got}／${total}`}>
          <b>{got}</b>／{total}
          <i>
            <em style={{ width: `${(got / total) * 100}%` }} />
          </i>
        </div>
        <div className="cx-chips" role="tablist">
          {FILTERS.map((f) => (
            <button key={f.id} role="tab" aria-selected={filter === f.id} className={filter === f.id ? 'on' : ''} onClick={() => (setFilter(f.id), ui.move())}>
              {f.label}
            </button>
          ))}
        </div>
        <button className="cx-quiz" onClick={toQuiz}>
          經文測驗<small>{best > 0 ? `最高 ${best}/10` : '每輪 10 題'}</small>
        </button>
      </div>
      <div className="cx-scroll" ref={grid}>
        {ERAS.map((era) => {
          const es = list.filter((e) => e.era === era.id)
          if (!es.length) return null
          const n = es.filter((e) => unlocked.has(e.id)).length
          return (
            <div key={era.id} className="cx-era">
              <h3>
                {era.name}
                <small>{era.sub}</small>
                <span>
                  {n}／{es.length}
                </span>
              </h3>
              <div className="cx-grid">
                {es.map((e) => {
                  k++
                  const idx = k
                  const u = unlocked.has(e.id)
                  return (
                    <button
                      key={e.id}
                      id={`cx-${idx}`}
                      className={`cx-tile${u ? ' seen' : ''}${idx === i ? ' focus' : ''}`}
                      onPointerEnter={(ev) => ev.pointerType === 'mouse' && idx !== i && setI(idx)}
                      onClick={() => {
                        setI(idx)
                        setOpen(idx)
                        ui.select()
                      }}
                    >
                      <KindIcon kind={e.kind} locked={!u} />
                      <span className="cx-name">{u ? e.name : '未發現'}</span>
                      {u && <i className={`cx-dot c-${e.confidence}`} title={CONF_LABEL[e.confidence]} />}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
        <p className="cx-legend">
          <i className="cx-dot c-text" />
          經文明載　<i className="cx-dot c-arch" />
          傳統文獻　<i className="cx-dot c-infer" />
          重建推測
        </p>
      </div>
      <KeyHints>←→↑↓ 選擇　Enter 打開　Tab 分類　Q 測驗　Esc 返回</KeyHints>
      {open != null && list[open] && <Detail e={list[open]} unlocked={unlocked.has(list[open].id)} onClose={() => setOpen(null)} onStep={step} pos={`${open + 1} / ${list.length}`} />}
    </section>
  )
}

function sessionStorageGet(k: string) {
  try {
    return window.sessionStorage.getItem(k)
  } catch {
    return null
  }
}
function sessionStorageSet(k: string, v: string) {
  try {
    window.sessionStorage.setItem(k, v)
  } catch {
    /* 內嵌頁面可能不能用 */
  }
}
