/**
 * J-1／J-2 故事系統的資料型別（之後的章節共用）。
 *
 * 座標：x、z 用「肘」（和 src/data/tabernacle.ts 的 ITEMS 一致，執行時乘上 C），y 用「公尺」。
 */
export type P2 = [x: number, z: number]
/** [x 肘, y 公尺, z 肘] */
export type P3 = [x: number, y: number, z: number]

/** 一句對白或旁白。who = '經文' 時以引文樣式顯示，ref 標出處（和合本） */
export interface Line {
  who: string
  text: string
  ref?: string
  /** 顯示秒數（預設依字數） */
  dur?: number
}

export interface Verse {
  ref: string
  text: string
}

/** 鏡頭關鍵格：t 是鏡頭內的 0–1 時間 */
export interface CamKey {
  t: number
  pos: P3
  look: P3
  fov?: number
}

export interface Shot {
  /** 秒 */
  dur: number
  keys: CamKey[]
  /** 景深 0–1（對焦在 look 上） */
  dof?: number
  /** 鏡頭開始時觸發的事件（例如火焰騰起） */
  event?: string
  /** 鏡頭開始時的音效 */
  sfx?: SfxId
}

export interface Cine {
  id: string
  shots: Shot[]
  /** 依序播放的字幕（與鏡頭並行；全部播完且鏡頭結束才結束） */
  lines: Line[]
  /** 第一句字幕延後幾秒出現 */
  linesDelay?: number
}

export type Goal =
  /** 走到某處 */
  | { kind: 'reach'; at: P2; r: number }
  /** 靠近某處並停留 */
  | { kind: 'stay'; at: P2; r: number; secs: number }
  /** 靠近後按互動鍵（hold > 0：按住幾秒） */
  | { kind: 'act'; at: P2; r: number; label: string; hold?: number }

export type SfxId = 'shofar' | 'chime' | 'whoosh' | 'water' | 'done' | 'bell'

export interface Step {
  id: string
  title: string
  /** 任務清單的分組標題（例如「燔祭」）；同組相鄰的步驟收在一起 */
  group?: string
  /** 經文出處（「利 1:3-4」），章節載入時用 getVerses() 填入 verses */
  verseRefs?: string
  /** 目標的提示（顯示在目標清單下） */
  hint: string
  /** 經文卡片 */
  verses: Verse[]
  goal: Goal
  /** 提示光圈與箭頭的位置（預設 goal.at） */
  marker?: P2
  /** 從這一步繼續時的出生點（肘） */
  spawn?: P2
  /** 步驟開始時的對白（不鎖操作） */
  intro?: Line[]
  /** 完成時的對白 */
  outro?: Line[]
  /** 完成時觸發的世界事件 */
  event?: string
  /** 完成時的音效（預設 chime） */
  sfx?: SfxId
  /** 完成後播放的過場 */
  cine?: Cine
}

export interface StoryChapter {
  n: number
  title: string
  subtitle: string
  opening: Cine
  steps: Step[]
  ending: Cine
  /** 完成時加入圖鑑的器具 id（src/data/tabernacle.ts） */
  codex: string[]
  /** 開始前的準備（例如用 getVerses() 載入經文） */
  prepare?: () => Promise<void>
  /** 完成畫面的比較表 */
  table?: { title: string; head: string[]; rows: string[][]; note?: string }
  /** 完成畫面的經文對照（例如「新約對照」） */
  coda?: { title: string; verses: Verse[] }
  /** 完成畫面的下一章預告 */
  next?: { n: number; title: string; teaser: string; verse: Verse }
}
