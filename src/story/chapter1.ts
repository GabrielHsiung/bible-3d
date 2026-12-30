/**
 * J-3 第 1 章「祭司的一個早晨」：地中央的帳幕（出 25–40）。
 *
 * 流程：開場（清晨號角、營地醒來）→ 進院子 → 洗手洗腳 → 在壇上加柴 → 接過羊羔 → 獻早晨的燔祭（過場）
 *       → 進聖所 → 收拾金燈臺 → 燒香（過場）→ 站在幔子前（結尾過場）→ 完成畫面。
 * 經文用和合本；出 25–27、30、35–40 取自 src/data/exodus.json，其餘（出 29、利 6）在 prepare() 用 getVerses() 載入。
 * 對白是本作的創作（經文沒有記載的對話），以旁白／人物名標示，和經文引文分開。
 */
import exodus from '../data/exodus.json'
import { getVerses } from '../data/bible'
import type { Cine, Line, StoryChapter, Verse } from './types'

const ex = exodus as Record<string, string>
/** 出埃及記經文（'30:19-21'） */
function exo(ref: string): Verse[] {
  const [ch, range] = ref.split(':')
  const [a, b] = range.split('-').map(Number)
  const out: Verse[] = []
  for (let v = a; v <= (b ?? a); v++) if (ex[`${ch}:${v}`]) out.push({ ref: `出 ${ch}:${v}`, text: ex[`${ch}:${v}`] })
  return out
}
const join = (vs: Verse[]) => vs.map((v) => v.text).join('')

/** exodus.json 沒有收錄的章節（和合本） */
/* 出 29、利 6 的經文：這裡只登記出處，prepare() 時用 getVerses() 取和合本填入 */
const pendingVerses: Verse[] = []
const pv = (ref: string): Verse => {
  const v: Verse = { ref, text: '' }
  pendingVerses.push(v)
  return v
}
const EX29_38_39: Verse[] = [pv('出 29:38'), pv('出 29:39')]
const EX29_42: Verse = pv('出 29:42')
const EX29_43: Verse = pv('出 29:43')
const LEV6_12_13: Verse[] = [pv('利 6:12'), pv('利 6:13')]
const LEV6_10: Verse = pv('利 6:10')
/** 過場字幕裡用到待載入經文的句子：載入後重組文字 */
const pendingLines: { line: Line; vs: Verse[] }[] = []

const N = '旁白'
const AARON = '亞倫'
const ELEAZAR = '以利亞撒'
const MAN = '以色列人・猶大支派的迦勒'
const V = '經文'

const verseLine = (v: Verse | Verse[], dur?: number): Line => {
  const vs = Array.isArray(v) ? v : [v]
  const ref = vs.length > 1 ? `${vs[0].ref}–${vs[vs.length - 1].ref.split(':')[1]}` : vs[0].ref
  const line: Line = { who: V, text: join(vs), ref, dur }
  if (vs.some((x) => pendingVerses.includes(x))) pendingLines.push({ line, vs })
  return line
}

/* ---------------- 過場 ---------------- */
const opening: Cine = {
  id: 'opening',
  linesDelay: 4.5,
  shots: [
    // 營地上空的晨霧，遠看會幕
    { dur: 12, dof: 0.7, keys: [
      { t: 0, pos: [150, 26, 70], look: [0, 4, 0], fov: 38 },
      { t: 1, pos: [118, 17, 46], look: [0, 3, 0], fov: 40 },
    ] },
    // 號角：低角度從帳棚之間望向院門
    { dur: 10, dof: 0.8, sfx: 'shofar', event: 'dawn', keys: [
      { t: 0, pos: [96, 1.7, -34], look: [52, 2.2, 0], fov: 42 },
      { t: 1, pos: [86, 1.9, -24], look: [50, 2.2, 0], fov: 44 },
    ] },
    // 壇上的火燒了一整夜
    { dur: 10, dof: 0.6, keys: [
      { t: 0, pos: [36, 4.2, 15], look: [20, 2.2, 0], fov: 40 },
      { t: 1, pos: [31, 3.4, 10], look: [20, 2.4, 0], fov: 38 },
    ] },
    // 回到祭司（玩家）背後
    { dur: 7, dof: 0.3, keys: [
      { t: 0, pos: [74, 3.4, 6], look: [62, 1.5, 0], fov: 46 },
      { t: 1, pos: [66.5, 2.6, 0.6], look: [58, 1.6, 0], fov: 50 },
    ] },
  ],
  lines: [
    { who: N, text: '天還沒有全亮。西乃山下，以色列的營地還在晨霧裡。' },
    { who: N, text: '羊角號響了。帳棚的門簾一一掀開，炊煙升起，營地醒來。' },
    { who: AARON, text: '我兒，壇上的火燒了一整夜，沒有熄滅。今天早晨的燔祭，由你來獻。' },
    verseLine(EX29_38_39, 8),
    { who: AARON, text: '先到洗濯盆洗手洗腳，再上壇供職。去吧。' },
  ],
}

const offering: Cine = {
  id: 'offering',
  linesDelay: 1,
  shots: [
    { dur: 9, dof: 0.6, event: 'offer', sfx: 'whoosh', keys: [
      { t: 0, pos: [31, 1.5, 9], look: [20, 2.2, 0], fov: 42 },
      { t: 1, pos: [28, 1.8, 6.5], look: [20, 3.0, 0], fov: 40 },
    ] },
    { dur: 10, dof: 0.4, keys: [
      { t: 0, pos: [9, 6, -16], look: [20, 2.2, 0], fov: 46 },
      { t: 0.5, pos: [20, 7, -20], look: [20, 3.2, 0], fov: 46 },
      { t: 1, pos: [31, 6.5, -16], look: [20, 4.2, 0], fov: 46 },
    ] },
    // 從營地看：煙柱直上清晨的天空
    { dur: 11, dof: 0.5, keys: [
      { t: 0, pos: [88, 2.2, 40], look: [20, 7, 0], fov: 40 },
      { t: 1, pos: [80, 2.6, 34], look: [20, 10, 0], fov: 38 },
    ] },
  ],
  lines: [
    { who: N, text: '你按手在羊羔頭上，把牠全然獻給耶和華。' },
    { who: N, text: '燔祭擺在柴上。火焰騰起，煙柱直上清晨的天空，全營的人都看得見。' },
    verseLine(EX29_42, 9),
    { who: ELEAZAR, text: '一點也不留給自己——燔祭是全然燒在壇上的。' },
    verseLine(EX29_43, 6),
  ],
}

const incense: Cine = {
  id: 'incense',
  linesDelay: 0.8,
  shots: [
    { dur: 8, dof: 0.8, event: 'incense', sfx: 'whoosh', keys: [
      { t: 0, pos: [-13, 1.6, -3.2], look: [-18, 1.2, 0], fov: 40 },
      { t: 1, pos: [-14.6, 1.5, -2.2], look: [-18, 1.5, 0], fov: 36 },
    ] },
    { dur: 9, dof: 0.6, keys: [
      { t: 0, pos: [-15.5, 0.9, 2.6], look: [-18.5, 2.2, 0], fov: 44 },
      { t: 1, pos: [-15.8, 1.2, 1.4], look: [-19.5, 3.4, 0], fov: 44 },
    ] },
  ],
  lines: [
    { who: N, text: '你從燔祭壇上取來炭火，把搗細的馨香料撒在金壇上。' },
    verseLine(exo('30:7-8'), 9),
    { who: N, text: '香煙升起，一直飄到幔子前面。' },
  ],
}

const ending: Cine = {
  id: 'ending',
  linesDelay: 1.5,
  shots: [
    { dur: 12, dof: 0.9, keys: [
      { t: 0, pos: [-11, 1.7, 0.4], look: [-20, 2.6, 0], fov: 44 },
      { t: 1, pos: [-16.5, 1.6, 0.2], look: [-20, 2.8, 0], fov: 40 },
    ] },
    { dur: 12, dof: 0.9, keys: [
      { t: 0, pos: [-18.2, 1.2, 3.4], look: [-20, 2.0, 1.5], fov: 38 },
      { t: 1, pos: [-18.2, 2.0, -3.4], look: [-20, 2.6, -1.5], fov: 38 },
    ] },
    { dur: 14, dof: 0.6, keys: [
      { t: 0, pos: [-15, 2.0, 0], look: [-20, 2.6, 0], fov: 46 },
      { t: 1, pos: [-1.5, 2.6, 0], look: [-20, 2.4, 0], fov: 50 },
    ] },
    // 走出帳幕：早晨的光
    { dur: 10, dof: 0.4, keys: [
      { t: 0, pos: [10, 3, 8], look: [0, 3.5, 0], fov: 46 },
      { t: 1, pos: [34, 9, 20], look: [-6, 5, 0], fov: 42 },
    ] },
  ],
  lines: [
    { who: N, text: '你站在幔子前。幔子後面是至聖所，法櫃在那裡，施恩座上有兩個基路伯。' },
    verseLine(exo('26:33'), 8),
    verseLine(exo('25:22'), 9),
    { who: AARON, text: '你不能再往前。一年只有一天，大祭司要獨自進到幔子裡面。' },
    verseLine(exo('25:8'), 6),
    { who: N, text: '早晨的獻祭完成了。黃昏點燈的時候，你還要再來。' },
  ],
}

/* ---------------- 章節 ---------------- */
export const CHAPTER1: StoryChapter = {
  n: 1,
  title: '地中央的帳幕',
  subtitle: '祭司的一個早晨',
  opening,
  ending,
  codex: ['gate', 'court', 'laver', 'altar', 'door', 'tent', 'lampstand', 'table', 'incense', 'veil'],
  next: {
    n: 2,
    title: '五種祭',
    teaser: '一家以色列人牽著牲畜來到會幕：燔祭、素祭、平安祭、贖罪祭、贖愆祭。這一次，由你來接待他們，照著條例一樣一樣地獻。',
    verse: { ref: '利 7:37', text: '' },
  },
  // 下一章預告的經文用 getVerses() 載入（和合本）
  prepare: async () => {
    const [next, ...got] = await Promise.all([getVerses('利 7:37'), ...pendingVerses.map((v) => getVerses(v.ref))])
    got.forEach((g, i) => {
      if (g[0]) pendingVerses[i].text = g[0].text
    })
    for (const p of pendingLines) p.line.text = join(p.vs)
    if (next[0] && CHAPTER1.next) CHAPTER1.next.verse = next[0]
  },
  steps: [
    {
      id: 'gate',
      title: '進入院子',
      hint: '院子的門朝東，走進門簾',
      verses: exo('27:16'),
      goal: { kind: 'reach', at: [48, 0], r: 4 },
      spawn: [62, 0],
      intro: [{ who: N, text: '你是亞倫的子孫，一位祭司。院子的門朝著日出的方向。' }],
    },
    {
      id: 'laver',
      title: '洗手洗腳',
      hint: '走到洗濯盆前，按住互動鍵洗濯',
      verses: exo('30:19-21'),
      goal: { kind: 'act', at: [8, 0], r: 3.6, label: '洗手洗腳', hold: 3 },
      spawn: [40, 2],
      sfx: 'water',
      intro: [{ who: AARON, text: '進會幕、或就近壇前供職以前，必須用水洗濯，免得死亡。' }],
      outro: [{ who: N, text: '冰涼的水從銅盆流下。你的手和腳都潔淨了。' }],
    },
    {
      id: 'ash',
      title: '收起壇上的灰',
      hint: '到燔祭壇旁，按住互動鍵收灰',
      verses: [LEV6_10],
      goal: { kind: 'act', at: [20, 0], r: 6.2, label: '收起燔祭的灰', hold: 3 },
      spawn: [10, 4],
      intro: [{ who: ELEAZAR, text: '先把昨夜燔祭的灰收起來，倒在壇旁邊倒灰的地方。' }],
      outro: [{ who: N, text: '灰倒在壇的旁邊。稍後會有人換了衣服，把它帶到營外潔淨之處。' }],
    },
    {
      id: 'wood',
      title: '在壇上加柴',
      hint: '按住互動鍵，把柴添在壇上的火上',
      verses: LEV6_12_13,
      goal: { kind: 'act', at: [20, 0], r: 6.2, label: '添柴', hold: 2.5 },
      spawn: [25, 3],
      event: 'wood',
      intro: [{ who: ELEAZAR, text: '火燒了一夜，柴快盡了。每早晨要在火上加柴，壇上的火不可熄滅。' }],
      outro: [{ who: N, text: '乾柴劈啪作響，火又旺了起來。' }],
    },
    {
      id: 'lamb',
      title: '接過羊羔',
      hint: '壇的北邊有人牽著羊羔等你',
      verses: EX29_38_39,
      goal: { kind: 'act', at: [23, -9], r: 3, label: '接過羊羔' },
      spawn: [26, 5],
      event: 'lamb',
      sfx: 'bell',
      intro: [{ who: MAN, text: '祭司！這是今天早晨的羊羔，一歲的，沒有殘疾。' }],
      outro: [
        { who: MAN, text: '願耶和華悅納全營的獻祭。' },
        { who: N, text: '羊羔安靜地跟在你身後。' },
      ],
    },
    {
      id: 'offer',
      title: '獻上早晨的燔祭',
      hint: '牽羊羔到燔祭壇前',
      verses: [EX29_42, ...exo('40:29')],
      goal: { kind: 'act', at: [20, 0], r: 6.2, label: '獻上燔祭' },
      spawn: [24, -6],
      intro: [{ who: ELEAZAR, text: '把羊羔帶到壇前，在耶和華面前獻上。' }],
      cine: offering,
    },
    {
      id: 'holy',
      title: '進入聖所',
      hint: '穿過帳幕的門簾，往西走',
      verses: exo('26:35'),
      goal: { kind: 'reach', at: [-3, 0], r: 2.6 },
      spawn: [14, 3],
      intro: [{ who: AARON, text: '現在進聖所。只有祭司可以進去。' }],
    },
    {
      id: 'lamp',
      title: '收拾金燈臺',
      hint: '在帳幕南邊的燈臺前，按住互動鍵剪燈芯、添油',
      verses: exo('27:20-21'),
      goal: { kind: 'act', at: [-10, 3], r: 3.6, label: '剪燈芯、添油', hold: 4 },
      spawn: [-4, 1],
      event: 'lamps',
      intro: [{ who: AARON, text: '燈要常常點著。把燒過的燈芯剪齊，添上搗成的清橄欖油。' }],
      outro: [{ who: N, text: '七盞燈的火苗重新明亮起來，照著對面的陳設餅桌子。' }],
    },
    {
      id: 'incense',
      title: '在金香壇燒香',
      hint: '幔子前的金壇，按住互動鍵燒香',
      verses: [...exo('30:7-8'), ...exo('40:26-27')],
      goal: { kind: 'act', at: [-18, 0], r: 2.8, label: '燒香', hold: 3 },
      spawn: [-12, 2],
      intro: [{ who: AARON, text: '每早晨收拾燈的時候，就要燒這香。' }],
      cine: incense,
    },
    {
      id: 'veil',
      title: '站在幔子前',
      hint: '靠近幔子，安靜地站一會兒',
      verses: exo('26:31-33'),
      goal: { kind: 'stay', at: [-18.4, 2.4], r: 1.9, secs: 3 },
      spawn: [-15, 2],
      sfx: 'done',
      cine: ending,
    },
  ],
}

