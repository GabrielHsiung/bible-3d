/**
 * 獻殿演出的時間軸（秒，從按下「獻殿」起算；代下 5:11–14）。
 * 字幕的經文取自 verses.json（和合本）。
 */
export const DED = {
  /** 三次號角齊奏（一百二十個祭司吹號，代下 5:12） */
  fanfare: [2.5, 6.6, 10.2] as const,
  /** 合唱「耶和華本為善，他的慈愛永遠長存」開始（5:13） */
  choir: 13,
  /** 雲彩開始充滿殿（5:13 下） */
  cloud: 27,
  /** 雲彩充滿（填滿所需秒數） */
  fill: 14,
  /** 演出結束（聲音停止；雲彩留著，直到再按一次） */
  end: 60,
}

/** 字幕：何時出現、內容（ref 為 verses.json 的鍵；text 為直接顯示的文字） */
export const DED_LINES: { t: number; refs?: string[]; text?: string; big?: boolean }[] = [
  { t: 0, refs: ['代下5:11', '代下5:12'] },
  { t: 10.2, refs: ['代下5:13'] },
  { t: 13, text: '耶和華本為善，他的慈愛永遠長存！', big: true },
  { t: 27, text: '那時，耶和華的殿有雲充滿，', big: true },
  { t: 36, refs: ['代下5:14'] },
  { t: 52, text: '（再按一次「獻殿」可以重看；雲彩會一直留在殿裡）' },
]

/** 演出進行到第幾秒（沒有演出時為 -1） */
export function dedTime(start: number) {
  return start > 0 ? performance.now() / 1000 - start : -1
}
