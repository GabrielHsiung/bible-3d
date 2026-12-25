/**
 * K-3 經文測驗：每輪 10 題選擇題，作答後顯示解說與經文全文；記錄最高分。
 * 鍵盤：1–4 或 ↑↓＋Enter 作答，Enter／→ 下一題，Esc 返回。從主選單的「遊戲模式」或圖鑑進入。
 */
import { useEffect, useMemo, useState } from 'react'
import { useShell } from '../game/shell'
import { saveQuizScore } from '../game/codex'
import { makeRound, type Question } from '../data/quiz'
import { CODEX_BY_ID } from '../data/codex'
import { getVerses, type Verse } from '../data/bible'
import { ui } from '../audio/ui'
import { KeyHints, PageHead, useMenuKeys } from './menu'
import './codex.css'

function QuizVerses({ refs }: { refs: string }) {
  const [vs, setVs] = useState<Verse[] | null>(null)
  useEffect(() => {
    let alive = true
    setVs(null)
    if (refs) getVerses(refs).then((v) => alive && setVs(v), () => alive && setVs([]))
    return () => {
      alive = false
    }
  }, [refs])
  if (!refs) return null
  if (!vs) return <p className="cx-muted">載入經文中…</p>
  return (
    <div className="cx-verses">
      {vs.slice(0, 4).map((v) => (
        <p key={v.ref}>
          <b>{v.ref}</b>
          {v.text}
        </p>
      ))}
      {vs.length > 4 && <p className="cx-muted">……共 {vs.length} 節，可在圖鑑中看全文</p>}
    </div>
  )
}

export default function QuizPage() {
  const go = useShell((s) => s.go)
  const save = useShell((s) => s.save)
  const [seed, setSeed] = useState(0)
  const qs = useMemo<Question[]>(() => makeRound(save.visited, save.completed), [seed]) // eslint-disable-line react-hooks/exhaustive-deps
  const [k, setK] = useState(0)
  const [focus, setFocus] = useState(0)
  const [picked, setPicked] = useState<(number | null)[]>([])
  const [result, setResult] = useState<{ score: number; record: boolean; prev: number } | null>(null)
  const q = qs[k]
  const chosen = picked[k] ?? null
  const answered = chosen != null
  const score = picked.filter((p, i) => p === qs[i]?.answer).length

  const restart = () => {
    ui.select()
    setSeed((s) => s + 1)
    setK(0)
    setFocus(0)
    setPicked([])
    setResult(null)
  }
  const answer = (i: number) => {
    if (answered || !q) return
    const p = [...picked]
    p[k] = i
    setPicked(p)
    if (i === q.answer) ui.select()
    else ui.deny()
    // 手機：解說在選項下方，捲到看得見「下一題」
    setTimeout(() => document.querySelector('.qz-vrow')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60)
  }
  const next = () => {
    if (!answered) return
    ui.move()
    if (k + 1 < qs.length) {
      setK(k + 1)
      setFocus(0)
      return
    }
    const prev = useShell.getState().save.quiz.best
    const record = saveQuizScore(score)
    setResult({ score, record, prev })
  }
  const back = () => {
    ui.back()
    go('codex')
  }

  useMenuKeys({
    up: () => !answered && !result && setFocus((f) => (f + 3) % 4),
    down: () => !answered && !result && setFocus((f) => (f + 1) % 4),
    left: () => !answered && !result && setFocus((f) => (f + 3) % 4),
    right: () => (result ? undefined : answered ? next() : setFocus((f) => (f + 1) % 4)),
    enter: () => (result ? restart() : answered ? next() : answer(focus)),
    back,
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code)
      if (n >= 0 && !result) answer(n)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <section className="page qz-page">
      <PageHead kicker="複習" title="經文測驗" onBack={back} />
      {result ? (
        <div className="qz-wrap">
          <div className="qz-score">
            {result.score}
            <small>／{qs.length}</small>
          </div>
          <div className="qz-best">{result.record ? `新紀錄！（之前最高 ${result.prev}）` : `最高分 ${Math.max(result.prev, result.score)}／10・已玩 ${save.quiz.plays} 輪`}</div>
          <div className="qz-actions">
            <button className="qz-btn main" onClick={restart}>
              再來一輪
            </button>
            <button className="qz-btn" onClick={back}>
              回圖鑑
            </button>
            <button className="qz-btn" onClick={() => (ui.back(), go('menu'))}>
              主選單
            </button>
          </div>
          <ol className="qz-review">
            {qs.map((x, i) => (
              <li key={i} className={picked[i] === x.answer ? 'ok' : ''}>
                <b>{x.prompt}</b>
                <br />
                答案：{x.options[x.answer]}
                {picked[i] !== x.answer && picked[i] != null && `（你選了：${x.options[picked[i]!]}）`}　<span className="qz-ref">{x.refLabel ?? x.refs}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : q ? (
        <div className="qz-wrap" key={`${seed}-${k}`}>
          <div className="qz-top">
            <span>
              第 {k + 1}／{qs.length} 題
            </span>
            <span className="qz-dots" aria-hidden>
              {qs.map((x, i) => (
                <i key={i} className={i === k ? 'cur' : picked[i] == null ? '' : picked[i] === x.answer ? 'ok' : 'no'} />
              ))}
            </span>
            <span>
              得分 {score}・最高 {save.quiz.best}
            </span>
          </div>
          <span className="qz-kind">{q.tag}</span>
          <h3 className="qz-q">{q.prompt}</h3>
          <div className="qz-opts" role="radiogroup">
            {q.options.map((o, i) => {
              const cls = answered ? (i === q.answer ? ' right' : i === chosen ? ' wrong' : ' dim') : i === focus ? ' focus' : ''
              return (
                <button key={i} role="radio" aria-checked={chosen === i} className={`qz-opt${cls}`} onClick={() => answer(i)} onPointerEnter={(e) => e.pointerType === 'mouse' && !answered && setFocus(i)}>
                  <kbd>{i + 1}</kbd>
                  {o}
                </button>
              )
            })}
          </div>
          {answered && (
            <div className="qz-explain">
              <div className="qz-vrow">
                <div className={`qz-verdict ${chosen === q.answer ? 'ok' : 'no'}`}>{chosen === q.answer ? '答對了' : `答案是「${q.options[q.answer]}」`}</div>
                <button className="qz-btn main" onClick={next} autoFocus>
                  {k + 1 < qs.length ? '下一題 ›' : '看成績'}
                </button>
              </div>
              <p>{q.explain}</p>
              <div className="qz-ref">
                經文・{q.refLabel ?? q.refs}
                {q.codex && CODEX_BY_ID.get(q.codex) ? `　圖鑑：${CODEX_BY_ID.get(q.codex)!.name}` : ''}
              </div>
              <QuizVerses refs={q.refs} />
            </div>
          )}
        </div>
      ) : (
        <p className="cx-muted">題目準備中…</p>
      )}
      <KeyHints>1–4 作答　Enter 下一題　Esc 返回</KeyHints>
    </section>
  )
}
