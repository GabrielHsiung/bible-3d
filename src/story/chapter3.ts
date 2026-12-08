/**
 * J-6 第 3 章「榮光與贖罪日」（出 40:17–38；民 9:15–23；利 16）。
 *
 * 上半「榮光充滿」：會幕立起之日，摩西把器具一一安放；玩家是穿著華美衣服的亞倫，跟著摩西在壇前、洗濯盆、
 *   帳幕門口完成立會幕的那一天 → 雲彩遮蓋會幕、榮光充滿帳幕、摩西不能進去 → 到營地和百姓一同仰望：
 *   夜間雲中有火；雲彩收上去，以色列人就起行。
 * 下半「贖罪日」（利 16）：玩家是大祭司亞倫，依序脫去華美的衣服、洗身、穿細麻聖衣 → 為自己獻公牛
 *   → 兩隻公山羊拈鬮 → 盛火炭與香，進入幔子內（全遊戲唯一一次）→ 彈血七次（只用光點與說明表現）
 *   → 出來潔淨祭壇 → 按手在活山羊頭上，由人送到曠野 → 換回華美的衣服、獻燔祭 → 新約對照（來 9–10）。
 * 宰殺都在鏡頭外；血只用光點、手勢與說明文字帶過。
 * 經文一律在 prepare() 用 getVerses() 載入（和合本），這裡只寫出處。
 * 「示每」（送羊的人）這個名字與對白是本作的創作；經文只說「所派之人」（利 16:21）。
 */
import { getVerses } from '../data/bible'
import type { Cine, Line, Step, StoryChapter, Verse } from './types'

const N = '旁白'
const MOSES = '摩西'
const AARON = '亞倫（你）'
const ELEAZAR = '以利亞撒'
const MAN = '示每（送羊的人）'

/* ---------------- 經文：先登記出處，prepare() 時一次載入 ---------------- */
const pendingLines: { l: Line; nt: boolean }[] = []
function vl(ref: string, dur?: number, nt = false): Line {
  const l: Line = { who: '經文', text: '', ref, dur }
  pendingLines.push({ l, nt })
  return l
}
const dash = (r: string) => r.replace('-', '–')

/* ---------------- 地點（肘） ---------------- */
const ALTAR: [number, number] = [20, 0]
const LAVER: [number, number] = [8, 0]
const NORTH: [number, number] = [21.5, -6.4]
/** 兩隻公山羊與鬮（會幕門口、耶和華面前，利 16:7） */
export const GOAT_L: [number, number] = [14, -2.6]
export const GOAT_A: [number, number] = [14, 2.6]
export const LOTS_AT: [number, number] = [14.6, 0]
/** 拈鬮之後，活羊安置在耶和華面前，等著送走（利 16:10） */
export const AZAZEL_WAIT: [number, number] = [34, 4.2]
/** 施恩座前（幔子內，法櫃在 -25） */
export const MERCY: [number, number] = [-22.6, 0]

/* ---------------- 過場 ---------------- */
const opening: Cine = {
  id: 'opening',
  linesDelay: 2,
  shots: [
    // 黎明：營地中央，剛立起來的會幕
    { dur: 10, dof: 0.4, sfx: 'shofar', keys: [
      { t: 0, pos: [96, 12, 56], look: [0, 3, 0], fov: 40 },
      { t: 1, pos: [84, 9, 46], look: [-4, 3, 0], fov: 40 },
    ] },
    // 帳幕裡：摩西把金壇安在幔子前
    { dur: 11, dof: 0.6, event: 'setup', keys: [
      { t: 0, pos: [-3, 1.7, 3.6], look: [-17, 1.4, -1.5], fov: 50 },
      { t: 1, pos: [-6, 1.6, 2.8], look: [-18, 1.5, -1], fov: 46 },
    ] },
    // 亞倫華美的衣服：胸牌、以弗得、肩上的紅瑪瑙
    { dur: 12, dof: 0.85, event: 'vest', keys: [
      { t: 0, pos: [16.6, 1.4, -2.6], look: [12, 1.22, -4], fov: 30 },
      { t: 1, pos: [15.8, 1.38, -3.2], look: [12, 1.22, -4], fov: 28 },
    ] },
    // 下襬：金鈴鐺與石榴
    { dur: 9, dof: 0.85, sfx: 'bell', keys: [
      { t: 0, pos: [14.2, 0.42, -2.4], look: [12, 0.34, -4], fov: 34 },
      { t: 1, pos: [13.9, 0.4, -3.0], look: [12, 0.33, -4], fov: 32 },
    ] },
    // 冠冕上的金牌
    { dur: 7, dof: 0.85, keys: [
      { t: 0, pos: [14.6, 1.5, -3.3], look: [12, 1.55, -4], fov: 26 },
      { t: 1, pos: [14.3, 1.5, -3.7], look: [12, 1.55, -4], fov: 24 },
    ] },
  ],
  lines: [
    vl('出 40:17', 6),
    { who: N, text: '從埃及出來的第二年正月初一。摩西照耶和華所吩咐的，把會幕一件一件立起來。' },
    vl('出 40:21', 8),
    vl('出 40:26-27', 8),
    { who: N, text: '亞倫穿上了為他做的聖衣。' },
    vl('出 28:2', 6),
    { who: N, text: '胸前是決斷的胸牌：四行十二顆寶石，刻著十二個支派的名字；兩肩的紅瑪瑙上也刻著他們的名字（出 28:9–12）。' },
    vl('出 28:29', 8),
    { who: N, text: '藍色外袍的底邊，一個金鈴鐺、一個石榴。' },
    vl('出 28:35', 9),
    vl('出 28:36', 6),
  ],
}

const glory: Cine = {
  id: 'glory',
  linesDelay: 1.5,
  shots: [
    { dur: 10, dof: 0.4, event: 'cloud', sfx: 'whoosh', keys: [
      { t: 0, pos: [40, 1.7, 20], look: [-12, 6, 0], fov: 48 },
      { t: 1, pos: [36, 1.8, 17], look: [-12, 9, 0], fov: 50 },
    ] },
    { dur: 10, dof: 0.5, event: 'glory', sfx: 'chime', keys: [
      { t: 0, pos: [16, 1.6, 4.5], look: [0, 2.4, 0], fov: 44 },
      { t: 1, pos: [13.5, 1.6, 3.4], look: [0, 2.6, 0], fov: 42 },
    ] },
    // 摩西退到洗濯盆旁，不能進去
    { dur: 9, dof: 0.7, keys: [
      { t: 0, pos: [12.5, 1.55, -6.6], look: [8.6, 1.5, -3], fov: 38 },
      { t: 1, pos: [12, 1.6, -6], look: [8.6, 1.55, -3], fov: 36 },
    ] },
    { dur: 10, dof: 0.3, keys: [
      { t: 0, pos: [86, 8, 46], look: [-10, 9, 0], fov: 42 },
      { t: 1, pos: [92, 11, 52], look: [-10, 11, 0], fov: 42 },
    ] },
  ],
  lines: [
    vl('出 40:34', 7),
    { who: N, text: '雲彩從天降下，遮蓋了會幕。帳幕裡透出光來，比正午的太陽還亮。' },
    vl('出 40:35', 8),
    { who: MOSES, text: '（退到洗濯盆旁）連我也不能進去……' },
    { who: N, text: '他們照著吩咐做成的帳幕，耶和華自己住了進來。' },
  ],
}

const night: Cine = {
  id: 'night',
  linesDelay: 1,
  shots: [
    // 夜裡：雲中有火
    { dur: 12, dof: 0.3, event: 'night', keys: [
      { t: 0, pos: [76, 1.6, 24], look: [-15, 14, 0], fov: 50 },
      { t: 1, pos: [72, 1.7, 22], look: [-15, 16, 0], fov: 50 },
    ] },
    // 早晨：雲彩收上去，百姓拔營
    { dur: 12, dof: 0.3, event: 'dawn', sfx: 'shofar', keys: [
      { t: 0, pos: [80, 2.2, 28], look: [-15, 14, 0], fov: 50 },
      { t: 1, pos: [84, 3, 32], look: [-15, 24, 0], fov: 52 },
    ] },
    { dur: 12, dof: 0.3, event: 'partB', keys: [
      { t: 0, pos: [64, 10, -42], look: [-5, 4, 0], fov: 44 },
      { t: 1, pos: [56, 8, -36], look: [-5, 3, 0], fov: 44 },
    ] },
  ],
  lines: [
    vl('民 9:15', 9),
    vl('出 40:38', 9),
    { who: N, text: '早晨，雲彩從帳幕收上去了。號角響起，各營拔起帳棚。' },
    vl('民 9:17', 8),
    vl('民 9:22', 9),
    { who: N, text: '雲彩停住的地方，他們又立起會幕。——到了七月初十日。' },
    vl('利 16:29-30', 12),
    { who: N, text: '這一天，全營都不做工、刻苦己心。只有一個人，要進到幔子裡面。' },
  ],
}

const linenShow: Cine = {
  id: 'linen',
  linesDelay: 0.6,
  shots: [
    { dur: 8, dof: 0.7, event: 'linenShow', keys: [
      { t: 0, pos: [18.5, 1.0, -2.6], look: [11, 0.95, -3.5], fov: 34 },
      { t: 1, pos: [17, 1.05, -2.9], look: [11, 0.98, -3.5], fov: 34 },
    ] },
    { dur: 7, dof: 0.85, keys: [
      { t: 0, pos: [13.6, 1.55, -3.0], look: [11, 1.45, -3.5], fov: 30 },
      { t: 1, pos: [13.2, 1.58, -3.2], look: [11, 1.5, -3.5], fov: 28 },
    ] },
  ],
  lines: [
    { who: N, text: '金子、寶石、藍紫朱紅都脫下了。今天大祭司只穿白色的細麻：內袍、褲子、帶子、冠冕。' },
    { who: ELEAZAR, text: '父親，今天你看起來和我們一樣，只是一個祭司。' },
    { who: AARON, text: '今天我進去，不是帶著榮耀，是帶著罪。' },
  ],
}

/** 只讓鏡頭從壇的南邊望過去：壇身擋住北邊宰牲的地方（和第 2 章相同的做法） */
const cutBull: Cine = {
  id: 'cutBull',
  linesDelay: 0.4,
  shots: [
    { dur: 6, dof: 0.6, event: 'bull', keys: [
      { t: 0, pos: [23, 1.05, 11], look: [20, 1.5, 0], fov: 40 },
      { t: 1, pos: [21.5, 1.15, 9.5], look: [20, 2.4, 0], fov: 38 },
    ] },
    { dur: 5, dof: 0.5, keys: [
      { t: 0, pos: [28, 1.5, 9.5], look: [20, 2.6, 0], fov: 44 },
      { t: 1, pos: [27, 1.6, 8.5], look: [20, 4.6, 0], fov: 46 },
    ] },
  ],
  lines: [
    { who: N, text: '（鏡頭外）公牛在壇的北邊宰了。以利亞撒用盆接住血，交給你。' },
    { who: N, text: '這血要帶進幔子內。先為大祭司自己和他的家，然後才為百姓。' },
  ],
}

const lots: Cine = {
  id: 'lots',
  linesDelay: 0.5,
  shots: [
    { dur: 9, dof: 0.6, event: 'lots', sfx: 'bell', keys: [
      { t: 0, pos: [21, 2.3, -7], look: [14, 0.6, 0], fov: 42 },
      { t: 1, pos: [20, 2.2, -6.6], look: [14, 0.6, 0], fov: 40 },
    ] },
    { dur: 9, dof: 0.5, keys: [
      { t: 0, pos: [24, 1.6, 10], look: [28, 0.7, 4], fov: 44 },
      { t: 1, pos: [26, 1.6, 10], look: [32, 0.7, 4], fov: 42 },
    ] },
  ],
  lines: [
    { who: N, text: '兩個鬮從罐子裡抽出來，放在兩隻公山羊的頭上。' },
    vl('利 16:8', 6),
    vl('利 16:9-10', 11),
    { who: N, text: '一隻要為百姓獻為贖罪祭；另一隻活著，被牽到壇的東邊，等著送走。' },
  ],
}

const holy: Cine = {
  id: 'holy',
  linesDelay: 1.2,
  shots: [
    // 幔子內：香的煙雲遮掩施恩座
    { dur: 11, dof: 0.6, event: 'holy', keys: [
      { t: 0, pos: [-20.9, 1.7, 2.5], look: [-25, 0.8, -0.4], fov: 50 },
      { t: 1, pos: [-21.1, 1.6, 2.4], look: [-25, 0.9, -0.3], fov: 46 },
    ] },
    { dur: 10, dof: 0.8, keys: [
      { t: 0, pos: [-22.2, 1.25, 2.6], look: [-25, 0.8, 0], fov: 40 },
      { t: 1, pos: [-22.6, 1.2, 2.2], look: [-25, 0.85, 0], fov: 36 },
    ] },
  ],
  lines: [
    { who: N, text: '你掀開幔子走進去。外面的聲音一下子都遠了。只有金鈴鐺……不，今天沒有鈴鐺。只有自己的呼吸。' },
    vl('利 16:12-13', 13),
    { who: N, text: '法櫃、施恩座、兩個展開翅膀的基路伯，在香的煙雲裡若隱若現。' },
  ],
}

const azazel: Cine = {
  id: 'azazel',
  linesDelay: 0.6,
  shots: [
    { dur: 9, dof: 0.7, event: 'hands', keys: [
      { t: 0, pos: [37, 1.45, 0.6], look: [33.4, 0.85, 3.9], fov: 40 },
      { t: 1, pos: [36.5, 1.45, 0.9], look: [33.4, 0.9, 3.9], fov: 36 },
    ] },
    { dur: 9, dof: 0.5, event: 'azazel', keys: [
      { t: 0, pos: [44, 1.6, -5], look: [40, 1, 4], fov: 44 },
      { t: 1, pos: [46, 1.7, -4], look: [52, 1, 3], fov: 42 },
    ] },
    { dur: 10, dof: 0.4, keys: [
      { t: 0, pos: [56, 2.2, -3], look: [80, 1, 7], fov: 34 },
      { t: 1, pos: [58, 2.4, -3], look: [100, 1, 10], fov: 30 },
    ] },
    { dur: 12, dof: 0.2, keys: [
      { t: 0, pos: [70, 6, -6], look: [130, 2, 14], fov: 26 },
      { t: 1, pos: [72, 7, -6], look: [170, 2, 20], fov: 22 },
    ] },
  ],
  lines: [
    vl('利 16:21', 12),
    { who: AARON, text: '（雙手按在羊頭上）耶和華啊，你的百姓以色列家在你面前犯了罪……' },
    { who: MAN, text: '交給我吧。我帶牠走，走到沒有人的地方。' },
    vl('利 16:22', 7),
    { who: N, text: '百姓站在營門兩旁，看著那隻羊越走越遠，直到看不見。' },
  ],
}

const ending: Cine = {
  id: 'ending',
  linesDelay: 1,
  shots: [
    { dur: 9, dof: 0.6, event: 'burn', sfx: 'whoosh', keys: [
      { t: 0, pos: [31, 1.5, 9], look: [20, 2.2, 0], fov: 42 },
      { t: 1, pos: [28, 1.8, 6.5], look: [20, 3.0, 0], fov: 40 },
    ] },
    // 新約對照：幔子
    { dur: 12, dof: 0.6, event: 'nt', keys: [
      { t: 0, pos: [-6, 1.7, 2.2], look: [-20, 2.2, 0], fov: 46 },
      { t: 1, pos: [-12, 1.7, 1.0], look: [-20, 2.4, 0], fov: 42 },
    ] },
    { dur: 12, dof: 0.6, keys: [
      { t: 0, pos: [-15, 1.7, 0.6], look: [-20, 2.5, 0], fov: 40 },
      { t: 1, pos: [-17.5, 1.7, 0.3], look: [-20, 2.8, 0], fov: 38 },
    ] },
    { dur: 12, dof: 0.3, keys: [
      { t: 0, pos: [86, 8, 46], look: [-10, 9, 0], fov: 42 },
      { t: 1, pos: [94, 12, 54], look: [-10, 12, 0], fov: 42 },
    ] },
  ],
  lines: [
    vl('利 16:34', 9),
    { who: N, text: '一年一次。明年的七月初十，還要再來一次。' },
    vl('來 9:7', 9, true),
    vl('來 9:11-12', 14, true),
    vl('來 10:19-20', 11, true),
    { who: N, text: '（以上為新約對照：希伯來書把贖罪日讀成一個預表。）' },
  ],
}

/* ---------------- 步驟 ---------------- */
const steps: Step[] = [
  /* ---- 上半：榮光充滿 ---- */
  {
    id: 'a-altar',
    group: '榮光充滿',
    title: '跟著摩西到燔祭壇前',
    hint: '摩西在壇前等你',
    verses: [],
    verseRefs: '出 40:29',
    goal: { kind: 'reach', at: [27, 3], r: 3.2 },
    spawn: [40, 1],
    intro: [{ who: MOSES, text: '亞倫，壇安好了。今天第一次在這壇上獻燔祭和素祭。過來。' }],
    outro: [{ who: N, text: '摩西在壇上獻了燔祭和素祭，是照耶和華所吩咐他的。' }],
    event: 'aAltar',
  },
  {
    id: 'a-wash',
    group: '榮光充滿',
    title: '和摩西一同在洗濯盆洗手洗腳',
    hint: '到洗濯盆旁，按住互動鍵',
    verses: [],
    verseRefs: '出 40:30-32',
    goal: { kind: 'act', at: LAVER, r: 5, label: '洗手洗腳', hold: 2.5 },
    spawn: [24, 4],
    intro: [{ who: MOSES, text: '我們進會幕、就近壇的時候，都要洗。' }],
    sfx: 'water',
    event: 'aWash',
  },
  {
    id: 'a-door',
    group: '榮光充滿',
    title: '在帳幕門口等候',
    hint: '站在帳幕門口，停一會兒',
    verses: [],
    verseRefs: '出 40:33',
    goal: { kind: 'stay', at: [4, 3], r: 2.6, secs: 3 },
    spawn: [10, 3],
    intro: [{ who: MOSES, text: '院子的門簾也掛上了。這樣，工就完了。' }],
    cine: glory,
  },
  {
    id: 'a-camp',
    group: '榮光充滿',
    title: '到營地，和百姓一同仰望雲柱',
    hint: '出院門，到東邊的營地',
    verses: [],
    verseRefs: '出 40:36-38; 民 9:15-18',
    goal: { kind: 'reach', at: [57, 9], r: 4 },
    spawn: [30, 4],
    intro: [{ who: N, text: '雲彩停在帳幕上。從今以後，營地什麼時候起行、在哪裡安營，都看這朵雲。' }],
    outro: [{ who: '百姓', text: '你看，雲還在。今天不用拔營了。' }],
    cine: night,
  },
  /* ---- 下半：贖罪日（利 16） ---- */
  {
    id: 'd-wash',
    group: '預備',
    title: '脫去華美的衣服、洗身、穿上細麻聖衣',
    hint: '到洗濯盆旁，按住互動鍵',
    verses: [],
    verseRefs: '利 16:2-4',
    goal: { kind: 'act', at: LAVER, r: 5, label: '脫衣、洗身、穿細麻衣', hold: 3 },
    spawn: [24, 4],
    intro: [
      { who: ELEAZAR, text: '父親，今天是贖罪日。照摩西傳的話：先洗身，換上細麻布的聖衣。' },
      { who: N, text: '不可隨時進幔子內。一年只有這一天，只有大祭司一人。' },
    ],
    sfx: 'water',
    event: 'linen',
    cine: linenShow,
  },
  {
    id: 'd-bull',
    group: '為自己和本家',
    title: '為自己和本家獻公牛為贖罪祭',
    hint: '到壇的北邊，按互動鍵按手在公牛頭上',
    verses: [],
    verseRefs: '利 16:3; 利 16:6; 利 16:11',
    goal: { kind: 'act', at: NORTH, r: 3.4, label: '按手、為自己承認' },
    spawn: [26, -3],
    intro: [{ who: N, text: '大祭司要先為自己和家人贖罪，才能為百姓贖罪。' }],
    outro: [{ who: AARON, text: '（按手在公牛頭上）我和我的家，在你面前犯了罪。' }],
    sfx: 'bell',
    cine: cutBull,
  },
  {
    id: 'd-lots',
    group: '兩隻公山羊',
    title: '為兩隻公山羊拈鬮',
    hint: '兩隻公山羊在帳幕門口，按互動鍵抽鬮',
    verses: [],
    verseRefs: '利 16:5; 利 16:7',
    goal: { kind: 'act', at: LOTS_AT, r: 3, label: '拈鬮' },
    marker: LOTS_AT,
    spawn: [22, 4],
    intro: [{ who: ELEAZAR, text: '會眾的兩隻公山羊，安置在會幕門口、耶和華面前了。' }],
    cine: lots,
  },
  {
    id: 'd-coals',
    group: '幔子內',
    title: '從壇上盛滿火炭，拿兩捧搗細的香',
    hint: '到燔祭壇旁，按住互動鍵',
    verses: [],
    verseRefs: '利 16:12; 利 16:17',
    goal: { kind: 'act', at: ALTAR, r: 6.2, label: '盛火炭、捧香', hold: 2.5 },
    spawn: [26, 4],
    intro: [
      { who: N, text: '會幕裡的人都出來了。從現在起，會幕裡不可有人，直到大祭司出來（利 16:17）。' },
      { who: ELEAZAR, text: '香爐、火炭、香都在這裡。我們在外面等你。' },
    ],
    outro: [{ who: N, text: '一手是盛滿火炭的香爐，一手捧著搗細的香。公牛的血由以利亞撒端到聖所門口等你。' }],
    event: 'censer',
  },
  {
    id: 'd-enter',
    group: '幔子內',
    title: '進入幔子內',
    hint: '穿過聖所，走進幔子裡面（今天幔子可以穿過）',
    verses: [],
    verseRefs: '利 16:2; 來 9:3-5',
    goal: { kind: 'reach', at: [-22, 0], r: 1.8 },
    marker: [-22.4, 0],
    spawn: [-3, 1.2],
    intro: [{ who: N, text: '全遊戲只有這一次，可以走進幔子裡面。' }],
    sfx: 'bell',
    cine: holy,
  },
  {
    id: 'd-sprinkle',
    group: '幔子內',
    title: '用指頭彈血在施恩座東面與前面七次',
    hint: '在施恩座前按住互動鍵：先是公牛的血，然後是百姓的公山羊的血',
    verses: [],
    verseRefs: '利 16:14-16',
    goal: { kind: 'act', at: MERCY, r: 2.4, label: '彈血七次', hold: 6 },
    spawn: [-22.2, 0.8],
    intro: [{ who: N, text: '血是生命（利 17:11）。這裡只用光點表示：一次、兩次……七次。' }],
    outro: [
      { who: N, text: '以利亞撒在外面宰了百姓的公山羊，把血遞進來；你照樣彈在施恩座的上面和前面（利 16:15）。' },
      { who: N, text: '為至聖所、為會幕，贖了以色列人一切的污穢。' },
    ],
    event: 'sprinkle',
  },
  /* ---- 出來 ---- */
  {
    id: 'd-altar',
    group: '出來',
    title: '出來，潔淨祭壇',
    hint: '走出幔子，到燔祭壇旁按住互動鍵',
    verses: [],
    verseRefs: '利 16:18-19',
    goal: { kind: 'act', at: ALTAR, r: 6.2, label: '抹壇角、彈血七次', hold: 3 },
    spawn: [10, 3],
    intro: [{ who: N, text: '在壇上行贖罪之禮：抹在壇的四角，又用指頭彈七次，使壇成聖。' }],
    outro: [{ who: N, text: '壇的四角亮了一下。從壇上除去了以色列人諸般的污穢。' }],
    event: 'altarClean',
  },
  {
    id: 'd-goat',
    group: '送走的山羊',
    title: '按手在活山羊頭上，承認百姓一切的罪孽',
    hint: '活的公山羊在壇的東邊，按互動鍵',
    verses: [],
    verseRefs: '利 16:20-22',
    goal: { kind: 'act', at: [32.8, 3.4], r: 3, label: '兩手按在羊頭上' },
    marker: AZAZEL_WAIT,
    spawn: [26, 4],
    intro: [{ who: MAN, text: '大祭司，我準備好了。' }],
    sfx: 'bell',
    cine: azazel,
  },
  /* ---- 燔祭 ---- */
  {
    id: 'd-change',
    group: '燔祭',
    title: '脫下細麻衣、洗身，換回華美的衣服',
    hint: '到帳幕門口，按住互動鍵',
    verses: [],
    verseRefs: '利 16:23-24',
    goal: { kind: 'act', at: [3, 2], r: 3, label: '換回華美的衣服', hold: 3 },
    spawn: [12, 3],
    outro: [{ who: N, text: '細麻衣留在會幕裡。鈴鐺又響起來了。' }],
    sfx: 'bell',
    event: 'glory2',
  },
  {
    id: 'd-burnt',
    group: '燔祭',
    title: '為自己和百姓獻燔祭',
    hint: '到燔祭壇旁，按住互動鍵',
    verses: [],
    verseRefs: '利 16:24-25',
    goal: { kind: 'act', at: ALTAR, r: 6.2, label: '獻上兩隻公綿羊為燔祭', hold: 3 },
    spawn: [26, 4],
    intro: [{ who: ELEAZAR, text: '你的公綿羊和百姓的公綿羊都在這裡。贖罪祭的脂油也燒在壇上。' }],
    sfx: 'done',
    cine: ending,
  },
]

/* ---------------- 總結表：贖罪日流程 ---------------- */
const table = {
  title: '贖罪日流程（利 16；七月初十日）',
  head: ['', '大祭司做什麼', '穿什麼', '在哪裡', '為誰', '經文'],
  rows: [
    ['一、預備\n利 16:2–4', '洗身，穿上細麻聖衣', '細麻內袍、褲子、帶子、冠冕（全白）', '會幕院子', '—', '16:4'],
    ['二、公牛\n利 16:6、11', '按手，宰公牛為贖罪祭', '細麻衣', '壇的北邊', '自己和本家', '16:6、11'],
    ['三、拈鬮\n利 16:7–10', '兩隻公山羊拈鬮：一歸耶和華、一歸阿撒瀉勒', '細麻衣', '會幕門口', '全會眾', '16:8'],
    ['四、香\n利 16:12–13', '香爐盛滿壇上的火炭，兩捧搗細的香帶入幔子內，煙雲遮掩施恩座', '細麻衣', '至聖所', '「免得他死亡」', '16:13'],
    ['五、彈血\n利 16:14–16', '公牛的血、再公山羊的血，彈在施恩座東面與前面七次', '細麻衣', '至聖所', '自己、百姓、聖所', '16:14–15'],
    ['六、壇\n利 16:18–19', '抹壇的四角，彈血七次，潔淨壇', '細麻衣', '燔祭壇', '壇', '16:18–19'],
    ['七、活羊\n利 16:20–22', '兩手按在羊頭上，承認以色列人一切罪孽，由所派之人送到曠野', '細麻衣', '壇東、營外', '全以色列', '16:21–22'],
    ['八、燔祭\n利 16:23–25', '脫下細麻衣留在會幕，洗身，穿回華美的衣服，獻燔祭、燒脂油', '華美的衣服', '會幕、燔祭壇', '自己和百姓', '16:24'],
  ],
  note: '「七次」「東面與前面」都照經文。兩隻公山羊的鬮怎樣做、送羊的人走多遠，經文沒有細說；後來的猶太傳統（如密西拿〈贖罪日〉篇）有更多規定，這裡不採用。本章為了示範，把會幕立起之日（正月初一）和七月初十的贖罪日放在同一座會幕前。',
}

const coda = { title: '新約對照（希伯來書）', verses: [] as Verse[] }

/* ---------------- 章節 ---------------- */
let prepared: Promise<void> | null = null
async function prepare() {
  prepared ??= (async () => {
    await Promise.all([
      ...steps.map(async (st) => {
        if (st.verseRefs) st.verses = await getVerses(st.verseRefs)
      }),
      ...pendingLines.map(async ({ l, nt }) => {
        const src = l.ref!.replace(/（新約對照）$/, '')
        const vs = await getVerses(src)
        l.text = vs.map((v) => v.text).join('')
        l.ref = dash(src) + (nt ? '（新約對照）' : '')
      }),
      getVerses('來 9:7; 來 9:11-12; 來 10:19-20').then((v) => (coda.verses = v)),
      getVerses('利 16:34').then((v) => (CHAPTER3.next!.verse = v[0] ?? CHAPTER3.next!.verse)),
    ])
  })()
  prepared.catch(() => (prepared = null))
  return prepared
}

export const CHAPTER3: StoryChapter = {
  n: 3,
  title: '榮光與贖罪日',
  subtitle: '雲彩、幔子與兩隻公山羊',
  opening,
  ending,
  steps,
  table,
  coda,
  prepare,
  codex: ['tent', 'veil', 'ark', 'incense', 'altar'],
  next: {
    n: 4,
    title: '大衛的城',
    teaser: '幾百年後，約櫃被抬上耶路撒冷。大衛在耶和華面前極力跳舞。（建置中）',
    verse: { ref: '利 16:34', text: '' },
  },
}
