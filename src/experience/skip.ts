/**
 * 進場運鏡的「跳過」：運鏡期間按任意鍵、點畫面或觸控就跳過。
 * 右下角顯示一個淡淡的提示（DOM，不經過 HUD）。
 */
const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

export function armSkip(onSkip: () => void) {
  let done = false
  const el = document.createElement('div')
  el.textContent = isTouch ? '輕觸畫面跳過' : '按任意鍵跳過'
  el.setAttribute('style', [
    'position:fixed', 'right:max(4vw,18px)', 'bottom:calc(9vh + 14px)', 'z-index:15', 'pointer-events:none',
    'font-size:12px', 'letter-spacing:0.35em', 'color:rgba(255,246,228,0.72)', 'text-shadow:0 1px 6px rgba(0,0,0,0.6)',
    'opacity:0', 'transition:opacity 1.2s ease 1.5s', 'font-family:inherit',
  ].join(';'))
  document.body.appendChild(el)
  requestAnimationFrame(() => (el.style.opacity = '1'))
  const fire = (e: Event) => {
    if (done) return
    if (e instanceof KeyboardEvent && (e.repeat || e.key === 'Escape')) return
    // 外框的暫停按鈕等 UI 不算
    if (e.target instanceof HTMLElement && e.target.closest('button')) return
    done = true
    onSkip()
  }
  // 延遲一下才開始聽，避免「開始旅程」那一下 Enter／點擊直接跳過
  const t = setTimeout(() => {
    window.addEventListener('keydown', fire)
    window.addEventListener('pointerdown', fire)
  }, 600)
  return () => {
    done = true
    clearTimeout(t)
    window.removeEventListener('keydown', fire)
    window.removeEventListener('pointerdown', fire)
    el.style.transition = 'opacity .4s ease'
    el.style.opacity = '0'
    setTimeout(() => el.remove(), 500)
  }
}
