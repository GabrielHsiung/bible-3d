/**
 * K-2 圖鑑解鎖、K-3 測驗紀錄 → 存檔。
 *
 * 場景只要加一行：
 *   useCodexNear(useG, (s) => s.near, 'gal')      // 靠近重點時記下 'gal:<id>'
 * 會幕的器具由 shell 的 markVisited 記錄（原本就有）；章節完成的解鎖由 data/codex.ts 的 unlock.chapters 推導，不必另外寫入。
 */
import { useEffect } from 'react'
import { CODEX, isUnlocked } from '../data/codex'
import { useShell } from './shell'
import { flushSave, writeSave } from './save'

/** 記下一個圖鑑 id（遊戲中才算；主選單背景不算）。新解鎖時跳通知 */
export function unlockCodex(id: string) {
  const sh = useShell.getState()
  if (!sh.inGame || sh.paused) return
  if (sh.save.visited.includes(id)) return
  const before = CODEX.filter((e) => isUnlocked(e, sh.save.visited, sh.save.completed))
  const visited = [...sh.save.visited, id]
  const save = { ...sh.save, visited }
  useShell.setState({ save })
  writeSave(save)
  const fresh = CODEX.filter((e) => !before.includes(e) && isUnlocked(e, visited, save.completed))
  if (fresh.length) {
    const total = before.length + fresh.length
    sh.showToast(`圖鑑・${fresh[0].name}${fresh.length > 1 ? ` 等 ${fresh.length} 項` : ''}`, `已收錄 ${total}/${CODEX.length}`)
  }
}

interface StoreLike<S> {
  getState: () => S
  subscribe: (fn: (s: S, prev: S) => void) => () => void
}

/** 場景共用：監看場景狀態裡「靠近的重點 id」，變了就記進圖鑑 */
export function useCodexNear<S>(store: StoreLike<S>, pick: (s: S) => string | null | undefined, prefix: string) {
  useEffect(() => {
    const hit = (s: S) => {
      const k = pick(s)
      if (k) unlockCodex(`${prefix}:${k}`)
    }
    hit(store.getState())
    const un1 = store.subscribe((s, prev) => {
      if (pick(s) !== pick(prev)) hit(s)
    })
    // 載入畫面結束、真正進入遊戲時再檢查一次（場景掛上時 inGame 還是 false）
    const un2 = useShell.subscribe((s, prev) => {
      if (s.inGame && !prev.inGame) hit(store.getState())
    })
    return () => {
      un1()
      un2()
    }
    // pick 與 prefix 是常數
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store])
}

/** 測驗一輪結束：更新最高分；回傳是否破紀錄 */
export function saveQuizScore(score: number): boolean {
  const sh = useShell.getState()
  const q = sh.save.quiz
  const best = score > q.best
  const save = { ...sh.save, quiz: { best: Math.max(q.best, score), plays: q.plays + 1, ...(best ? { at: Date.now() } : q.at ? { at: q.at } : {}) } }
  useShell.setState({ save })
  writeSave(save)
  flushSave()
  return best
}
