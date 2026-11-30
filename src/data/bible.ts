/**
 * 全本和合本經文資料層（工作書 A-5）。
 * 每卷書一個 JSON 檔放在 public/bible/<編號>.json，用到時才載入，
 * 所以不會把整本聖經塞進主程式。
 *
 * 用法：
 *   const vs = await getVerses('路 2:41-52')   // [{ ref: '路 2:41', text: '…' }, …]
 *   const vs = await getVerses('出 25:31')
 *   const vs = await getVerses('太 24:1-2; 可 12:41-44')
 */
import index from './bibleIndex.json'

export interface Verse {
  ref: string
  text: string
}

const BOOK_ID = index as Record<string, string>
const cache = new Map<string, Promise<Record<string, string>>>()

function loadBook(book: string): Promise<Record<string, string>> {
  const id = BOOK_ID[book]
  if (!id) return Promise.reject(new Error(`未知的書卷：${book}`))
  let p = cache.get(id)
  if (!p) {
    // 相對路徑：在 claude.ai 的多檔 artifact 與 GitHub Pages 都能用
    p = fetch(`./bible/${id}.json`).then((r) => {
      if (!r.ok) throw new Error(`載入 ${book} 失敗（${r.status}）`)
      return r.json()
    })
    p.catch(() => cache.delete(id))
    cache.set(id, p)
  }
  return p
}

/** 解析「書 章:節-節」或「書 章:節」或「書 章」，多段用分號分隔 */
export async function getVerses(refs: string): Promise<Verse[]> {
  const out: Verse[] = []
  for (const part of refs.split(/[;；]/).map((s) => s.trim()).filter(Boolean)) {
    const m = part.match(/^(\S+?)\s*(\d+)(?::(\d+)(?:[-–](\d+))?)?$/)
    if (!m) continue
    const [, book, ch, v1, v2] = m
    const data = await loadBook(book)
    if (!v1) {
      // 整章
      for (let v = 1; data[`${ch}:${v}`]; v++) out.push({ ref: `${book} ${ch}:${v}`, text: data[`${ch}:${v}`] })
      continue
    }
    const a = Number(v1)
    const b = v2 ? Number(v2) : a
    for (let v = a; v <= b; v++) {
      const t = data[`${ch}:${v}`]
      if (t) out.push({ ref: `${book} ${ch}:${v}`, text: t })
    }
  }
  return out
}

export const BOOKS = Object.keys(BOOK_ID)
