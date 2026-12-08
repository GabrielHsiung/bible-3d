/**
 * 第 3 章的畫面（DOM）：夜裡的色調（火柱那一條不壓暗，位置由 Chapter3World 寫進 --at-px）、榮光充滿時的白光、彈血七次的計數。
 * 由 StoryHUD 在第 3 章時掛上。class 前綴 at-（src/index.css）。
 */
import { currentStep, storySince, useStory } from './engine'

export function Chapter3HUD() {
  const cine = useStory((s) => s.cine?.id ?? null)
  const shot = useStory((s) => s.shot)
  const phase = useStory((s) => s.phase)
  const prog = useStory((s) => s.prog)
  useStory((s) => s.step)
  const st = currentStep()
  const night = phase === 'cine' && cine === 'night' && storySince('night') >= 0 && storySince('dawn') < 0
  const glory = phase === 'cine' && cine === 'glory' && shot === 1
  const holy = phase === 'cine' && cine === 'holy'
  const sprinkling = phase === 'play' && st?.id === 'd-sprinkle'
  const n = Math.min(7, Math.floor(prog * 7 + 0.001))
  return (
    <>
      <div className={'at-night' + (night ? ' on' : '')} aria-hidden />
      <div className={'at-glory' + (glory ? ' on' : '')} aria-hidden />
      <div className={'at-holy' + (holy || sprinkling ? ' on' : '')} aria-hidden />
      {sprinkling && (
        <div className="ui at-count" aria-live="polite">
          <span className="at-count-k">彈血（利 16:14）</span>
          <span className="at-dots">
            {Array.from({ length: 7 }, (_, i) => (
              <i key={i} className={i < n ? 'on' : ''} />
            ))}
          </span>
          <b>{n} / 7</b>
        </div>
      )}
    </>
  )
}
