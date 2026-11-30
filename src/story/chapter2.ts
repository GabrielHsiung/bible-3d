/**
 * J-4 第 2 章「五種祭」：一家以色列人來到會幕獻祭，玩家是當班的祭司（利 1–7）。
 *
 * 流程：開場（一家人牽著牲畜從營地走來）→ 燔祭（迎接、按手、灑血、全燒）→ 素祭（接過、取一把燒在壇上）
 *       → 平安祭（按手、燒脂油、搖胸舉腿）→ 贖罪祭（按手承認、血抹壇角）→ 贖愆祭（賠償加五分之一、獻公綿羊）
 *       → 結尾過場（亞倫為百姓祝福；一家人同吃平安祭）→ 完成畫面與五祭比較表。
 * 宰殺不直接呈現：用剪接、讓祭壇擋住鏡頭，血只以壇上的暗紅痕跡與說明文字帶過。
 * 經文一律在 prepare() 用 src/data/bible.ts 的 getVerses() 載入（和合本），這裡只寫出處。
 * 人名「以利押、米利暗、約押」與對白是本作的創作，經文沒有記載。
 */
import { getVerses } from '../data/bible'
import type { Cine, Line, Step, StoryChapter } from './types'

const N = '旁白'
const FATHER = '以利押（猶大支派）'
const MOTHER = '米利暗'
const SON = '約押'
const ELEAZAR = '以利亞撒'

/* ---------------- 經文：先登記出處，prepare() 時一次載入 ---------------- */
const pendingLines: Line[] = []
/** 過場裡的經文字幕 */
function vl(ref: string, dur?: number): Line {
  const l: Line = { who: '經文', text: '', ref, dur }
  pendingLines.push(l)
  return l
}

/** 「利 1:3-4」→ 字幕用的「利 1:3–4」 */
const dash = (r: string) => r.replace('-', '–')

/* ---------------- 地點（肘） ---------------- */
/** 壇北邊宰牲的地方（利 1:11） */
const NORTH: [number, number] = [21.5, -6.4]
const ALTAR: [number, number] = [20, 0]
/** 放祭物托盤的小桌（壇的東北） */
export const TRAY_AT: [number, number] = [25.2, -4.2]

/** 只讓鏡頭從壇的南邊望過去：壇身擋住北邊宰牲的地方 */
function cutCine(id: string, lines: Line[]): Cine {
  return {
    id,
    linesDelay: 0.4,
    shots: [
      { dur: 6, dof: 0.6, event: id, keys: [
        { t: 0, pos: [23, 1.05, 11], look: [20, 1.5, 0], fov: 40 },
        { t: 1, pos: [21.5, 1.15, 9.5], look: [20, 2.4, 0], fov: 38 },
      ] },
      // 抬頭看壇上的煙
      { dur: 5, dof: 0.5, keys: [
        { t: 0, pos: [28, 1.5, 9.5], look: [20, 2.6, 0], fov: 44 },
        { t: 1, pos: [27, 1.6, 8.5], look: [20, 4.6, 0], fov: 46 },
      ] },
    ],
    lines,
  }
}

/* ---------------- 過場 ---------------- */
const opening: Cine = {
  id: 'opening',
  linesDelay: 2.5,
  shots: [
    // 營地的路上：一家人牽著牲畜走來
    { dur: 10, dof: 0.6, keys: [
      { t: 0, pos: [72, 1.6, 16], look: [88, 1.1, 9], fov: 40 },
      { t: 1, pos: [70, 1.7, 15], look: [78, 1.1, 7], fov: 42 },
    ] },
    // 跟在他們背後走向院門
    { dur: 9, dof: 0.7, keys: [
      { t: 0, pos: [74, 1.7, 12], look: [56, 1.3, 5], fov: 44 },
      { t: 1, pos: [64, 1.7, 9], look: [48, 1.3, 4], fov: 44 },
    ] },
    { dur: 8, dof: 0.4, keys: [
      { t: 0, pos: [36, 2.6, -4], look: [47, 1.4, 4], fov: 46 },
      { t: 1, pos: [39, 2.4, -2], look: [47, 1.4, 4], fov: 48 },
    ] },
  ],
  lines: [
    { who: N, text: '早晨的常獻燔祭獻完了。營地裡，一家人牽著牲畜，往會幕走來。' },
    { who: N, text: '他們帶來五樣供物：一隻公羊羔、一包細麵和油與乳香、一隻平安祭的羊、一隻母山羊，還有一隻公綿羊。' },
    { who: FATHER, text: '我們家要獻的，都帶來了。只是有幾件事壓在我心裡……' },
    vl('利 7:37-38', 9),
    { who: ELEAZAR, text: '今天由你接待他們。照著條例，一樣一樣地獻。' },
  ],
}

const cutBurnt = cutCine('cut1', [
  { who: N, text: '（鏡頭外）以利押在壇的北邊，在耶和華面前宰了羊羔。' },
  { who: N, text: '那人要剝皮、切塊；祭司接過血。這一切都在壇的另一邊，你只聽見羊羔最後一聲。' },
])

const burnt: Cine = {
  id: 'burnt',
  linesDelay: 1,
  shots: [
    { dur: 9, dof: 0.6, event: 'burn', sfx: 'whoosh', keys: [
      { t: 0, pos: [31, 1.5, 9], look: [20, 2.2, 0], fov: 42 },
      { t: 1, pos: [28, 1.8, 6.5], look: [20, 3.0, 0], fov: 40 },
    ] },
    { dur: 10, dof: 0.5, keys: [
      { t: 0, pos: [88, 2.2, 40], look: [20, 7, 0], fov: 40 },
      { t: 1, pos: [80, 2.6, 34], look: [20, 10, 0], fov: 38 },
    ] },
  ],
  lines: [
    { who: N, text: '肉塊、頭和脂油擺在火的柴上；臟腑與腿用水洗過。全部燒在壇上，一點也不留。' },
    vl('利 1:9', 8),
    { who: ELEAZAR, text: '燔祭牲的皮歸獻祭的祭司（利 7:8）——除此以外，全都歸給耶和華。' },
  ],
}

const cutPeace = cutCine('cut3', [
  { who: N, text: '（鏡頭外）平安祭的羊在會幕門口宰了。祭司把血灑在壇的周圍。' },
  vl('利 3:2', 7),
])

const cutSin = cutCine('cut4', [
  { who: FATHER, text: '我承認：上個月我誤犯了耶和華所吩咐不可行的事，後來才知道。' },
  { who: N, text: '（鏡頭外）母山羊在宰燔祭牲的地方宰了。' },
  vl('利 5:5', 4),
])

const ending: Cine = {
  id: 'ending',
  linesDelay: 1.2,
  shots: [
    // 從一家人背後望向帳幕門口的亞倫
    { dur: 11, dof: 0.6, event: 'bless', sfx: 'bell', keys: [
      { t: 0, pos: [17, 1.55, -7.5], look: [3, 2.0, 0], fov: 42 },
      { t: 1, pos: [15, 1.6, -6.4], look: [3, 2.1, 0], fov: 40 },
    ] },
    { dur: 13, dof: 0.8, keys: [
      { t: 0, pos: [8.5, 1.5, 3.2], look: [3, 2.0, 0], fov: 38 },
      { t: 1, pos: [7.4, 1.6, 2.4], look: [3, 2.15, 0], fov: 34 },
    ] },
    // 一家人低頭領受祝福
    { dur: 12, dof: 0.7, keys: [
      { t: 0, pos: [8.6, 1.25, -7.2], look: [12.2, 1.15, -3.9], fov: 40 },
      { t: 1, pos: [8.2, 1.35, -6.2], look: [12.2, 1.2, -3.9], fov: 38 },
    ] },
    // 營地：一家人同吃平安祭
    { dur: 11, dof: 0.6, event: 'meal', keys: [
      { t: 0, pos: [66, 1.3, 18], look: [60, 0.9, 12], fov: 40 },
      { t: 1, pos: [64.5, 1.4, 17], look: [60, 0.8, 12], fov: 38 },
    ] },
    { dur: 9, dof: 0.4, keys: [
      { t: 0, pos: [72, 6, 30], look: [22, 6, 0], fov: 42 },
      { t: 1, pos: [86, 11, 40], look: [20, 8, 0], fov: 42 },
    ] },
  ],
  lines: [
    { who: N, text: '五種祭都獻完了。亞倫從帳幕門口出來，向百姓舉起雙手。' },
    vl('利 9:22', 7),
    vl('民 6:24', 5),
    vl('民 6:25', 5),
    vl('民 6:26', 5),
    vl('民 6:27', 7),
    { who: N, text: '平安祭的肉要在獻的日子吃。一家人在營地裡，在耶和華面前同吃。' },
    vl('申 12:7', 8),
    { who: SON, text: '爸爸，今天的肉好多！' },
    { who: FATHER, text: '吃吧。今天我們與耶和華和好了，也與鄰舍和好了。' },
  ],
}

/* ---------------- 步驟 ---------------- */
const steps: Step[] = [
  /* ---- 燔祭（利 1） ---- */
  {
    id: 'b-meet',
    group: '燔祭',
    title: '在院門迎接獻祭的人',
    hint: '一家人在院子門口等你',
    verses: [],
    verseRefs: '利 1:2-3',
    goal: { kind: 'reach', at: [46, 3], r: 3.6 },
    spawn: [36, -2],
    intro: [{ who: ELEAZAR, text: '他們到了。燔祭要在會幕門口、耶和華面前獻上——去接他們進來。' }],
    outro: [
      { who: FATHER, text: '祭司，這是燔祭的羊羔，一歲的公羊，沒有殘疾。' },
      { who: N, text: '燔祭：為什麼獻？把自己全然獻上，求耶和華悅納、為他贖罪。' },
    ],
  },
  {
    id: 'b-hand',
    group: '燔祭',
    title: '請他按手在羊頭上',
    hint: '帶他到壇的北邊，靠近後按互動鍵',
    verses: [],
    verseRefs: '利 1:4; 利 1:10-11',
    goal: { kind: 'act', at: NORTH, r: 3.4, label: '請他按手' },
    spawn: [40, 2],
    intro: [{ who: ELEAZAR, text: '羊要宰在壇的北邊。先讓獻祭的人親手按在羊頭上——這是他的祭，不是別人的。' }],
    outro: [{ who: FATHER, text: '（雙手按在羊羔頭上）耶和華啊，這是我獻給你的。' }],
    sfx: 'bell',
    event: 'hand1',
    cine: cutBurnt,
  },
  {
    id: 'b-blood',
    group: '燔祭',
    title: '把血灑在壇的周圍',
    hint: '到燔祭壇旁，按住互動鍵',
    verses: [],
    verseRefs: '利 1:5; 利 1:11',
    goal: { kind: 'act', at: ALTAR, r: 6.2, label: '灑血在壇的周圍', hold: 3 },
    spawn: [24, -5],
    intro: [{ who: N, text: '祭司的工作：把血奉上，灑在壇的四圍。' }],
    outro: [{ who: N, text: '壇的四面留下暗紅的痕跡。生命在血中，血歸給耶和華（利 17:11）。' }],
    event: 'blood1',
  },
  {
    id: 'b-burn',
    group: '燔祭',
    title: '把全牲燒在壇上',
    hint: '按住互動鍵，把肉塊、頭和脂油擺在火的柴上',
    verses: [],
    verseRefs: '利 1:8-9; 利 7:8',
    goal: { kind: 'act', at: ALTAR, r: 6.2, label: '全部燒在壇上', hold: 3 },
    spawn: [24, -5],
    intro: [{ who: ELEAZAR, text: '燔祭要全燒。臟腑與腿先用水洗，然後全部擺上去。' }],
    cine: burnt,
  },
  /* ---- 素祭（利 2） ---- */
  {
    id: 'g-take',
    group: '素祭',
    title: '接過素祭',
    hint: '米利暗捧著細麵、油和乳香',
    verses: [],
    verseRefs: '利 2:1; 利 2:11; 利 2:13',
    goal: { kind: 'act', at: [25.5, -7.2], r: 3, label: '接過細麵、油、乳香' },
    spawn: [24, -3],
    intro: [
      { who: MOTHER, text: '這是我磨的細麵，澆了油，加上乳香。沒有放酵，有放鹽。' },
      { who: N, text: '素祭：不流血的禮物，把勞苦的收成獻上，感謝、記念。' },
    ],
    outro: [{ who: N, text: '你把素祭放在壇旁的小桌上。' }],
    event: 'grainTake',
    sfx: 'bell',
  },
  {
    id: 'g-burn',
    group: '素祭',
    title: '取一把燒在壇上',
    hint: '從細麵中取一把，連同些油和所有的乳香，按住互動鍵燒在壇上',
    verses: [],
    verseRefs: '利 2:2-3',
    goal: { kind: 'act', at: ALTAR, r: 6.2, label: '取一把作記念燒在壇上', hold: 2.5 },
    spawn: [24, -4],
    outro: [
      { who: N, text: '乳香的香氣升起。這一把叫作「記念」。' },
      { who: ELEAZAR, text: '其餘的歸亞倫和他的子孫，是至聖的——我們要在聖處吃，不可帶酵。' },
    ],
    event: 'grain',
  },
  /* ---- 平安祭（利 3；7:11–34） ---- */
  {
    id: 'p-hand',
    group: '平安祭',
    title: '請他按手（平安祭）',
    hint: '以利押牽著平安祭的羊在壇北邊',
    verses: [],
    verseRefs: '利 3:1-2; 利 7:12',
    goal: { kind: 'act', at: NORTH, r: 3.4, label: '請他按手' },
    spawn: [24, -3],
    intro: [
      { who: FATHER, text: '這隻是平安祭。去年冬天孩子病得很重，我許了願：他好了，我要來感謝。' },
      { who: N, text: '平安祭：為感謝、還願或甘心獻上；是唯一獻祭者自己也能吃的祭。' },
    ],
    outro: [{ who: FATHER, text: '（按手）耶和華啊，我感謝你。' }],
    sfx: 'bell',
    event: 'hand3',
    cine: cutPeace,
  },
  {
    id: 'p-fat',
    group: '平安祭',
    title: '把脂油燒在壇上',
    hint: '蓋臟的脂油、兩個腰子和肝上的網子，按住互動鍵燒在燔祭上',
    verses: [],
    verseRefs: '利 3:3-5; 利 3:16-17',
    goal: { kind: 'act', at: ALTAR, r: 6.2, label: '燒脂油', hold: 2.5 },
    spawn: [24, -4],
    intro: [{ who: ELEAZAR, text: '脂油都是耶和華的。燒在早晨的燔祭上面。' }],
    event: 'fat3',
  },
  {
    id: 'p-wave',
    group: '平安祭',
    title: '搖祭與舉祭：胸和右腿',
    hint: '到壇東北的小桌，按互動鍵把胸在耶和華面前搖一搖',
    verses: [],
    verseRefs: '利 7:30-34',
    goal: { kind: 'act', at: TRAY_AT, r: 2.8, label: '搖胸、舉右腿' },
    spawn: [23, -3],
    intro: [{ who: N, text: '獻祭者親手把脂油和胸帶來。你托著他的手，把胸在耶和華面前搖一搖。' }],
    outro: [
      { who: ELEAZAR, text: '胸和右腿歸祭司。其餘的肉，他和家人今天就要吃完。' },
      { who: SON, text: '我們可以吃？' },
      { who: FATHER, text: '可以。這是在耶和華面前的筵席。' },
    ],
    event: 'wave',
  },
  /* ---- 贖罪祭（利 4:27–35） ---- */
  {
    id: 's-hand',
    group: '贖罪祭',
    title: '聽他承認，請他按手',
    hint: '以利押牽著母山羊在壇北邊',
    verses: [],
    verseRefs: '利 4:27-29',
    goal: { kind: 'act', at: NORTH, r: 3.4, label: '聽他承認、請他按手' },
    spawn: [24, -3],
    intro: [
      { who: N, text: '贖罪祭：為誤犯的罪。依身分不同：受膏的祭司和全會眾獻公牛，官長獻公山羊，一般百姓獻母山羊或母綿羊羔（利 4）。' },
      { who: FATHER, text: '我是平民，帶來一隻母山羊。' },
    ],
    sfx: 'bell',
    event: 'hand4',
    cine: cutSin,
  },
  {
    id: 's-horns',
    group: '贖罪祭',
    title: '用指頭蘸血抹在壇的四角',
    hint: '按住互動鍵：抹壇角、把脂油燒在壇上',
    verses: [],
    verseRefs: '利 4:30-31; 利 6:26',
    goal: { kind: 'act', at: ALTAR, r: 6.2, label: '抹壇角、燒脂油', hold: 3 },
    spawn: [24, -4],
    intro: [{ who: ELEAZAR, text: '贖罪祭的血不是灑在四圍，要用指頭抹在燔祭壇的四個角上；其餘的倒在壇腳。' }],
    outro: [
      { who: N, text: '四個壇角上留下暗紅的指痕。脂油燒在壇上。' },
      { who: ELEAZAR, text: '他必蒙赦免。這肉歸獻祭的祭司，要在會幕的院子裡吃。' },
    ],
    event: 'horns',
  },
  /* ---- 贖愆祭（利 5:14–6:7） ---- */
  {
    id: 'a-pay',
    group: '贖愆祭',
    title: '收下賠償，另加五分之一',
    hint: '以利押拿著銀子在壇北邊等你',
    verses: [],
    verseRefs: '利 6:4-5; 利 5:16',
    goal: { kind: 'act', at: [23.5, -7.6], r: 3, label: '收下賠償' },
    spawn: [24, -3],
    intro: [
      { who: FATHER, text: '還有一件。我借了鄰舍便雅憫的一把斧頭，弄丟了，卻對他起誓說我早還了。' },
      { who: FATHER, text: '我已經把斧頭的價錢如數還給他，另外加上五分之一。這是給聖所估的銀子。' },
      { who: N, text: '贖愆祭：虧欠了聖物或虧欠了人。先賠償，加五分之一，再獻祭。' },
    ],
    outro: [{ who: N, text: '你收下銀子。對人的虧欠先還清，才到耶和華面前。' }],
    event: 'pay',
    sfx: 'bell',
  },
  {
    id: 'a-ram',
    group: '贖愆祭',
    title: '獻上贖愆祭的公綿羊',
    hint: '按住互動鍵：灑血在壇的周圍、燒脂油',
    verses: [],
    verseRefs: '利 6:6-7; 利 7:2-7',
    goal: { kind: 'act', at: ALTAR, r: 6.2, label: '獻上贖愆祭', hold: 3 },
    spawn: [24, -4],
    intro: [{ who: ELEAZAR, text: '贖愆祭和贖罪祭是一個條例。公綿羊宰在宰燔祭牲的地方，血灑在壇的周圍。' }],
    outro: [{ who: FATHER, text: '我心裡輕省了。' }],
    event: 'guilt',
    sfx: 'done',
    cine: ending,
  },
]

/* ---------------- 比較表 ---------------- */
const table = {
  title: '五種祭的比較（利 1–7）',
  head: ['', '為什麼獻', '獻什麼', '獻祭者做什麼', '燒在壇上', '歸誰'],
  rows: [
    ['燔祭\n利 1；6:8–13', '全然獻上，蒙悅納、為他贖罪（1:4）', '沒有殘疾的公牛、公綿羊或公山羊；窮人可獻斑鳩或雛鴿（1:3、10、14）', '按手、宰、剝皮切塊', '全部', '只有皮歸祭司（7:8）'],
    ['素祭\n利 2；6:14–18', '感謝、獻上收成，作為「記念」', '細麵、油、乳香；不可有酵，要用鹽（2:1、11、13）', '帶到祭司那裡', '一把細麵、些油和所有的乳香（2:2）', '其餘歸祭司，在聖處吃（2:3；6:16）'],
    ['平安祭\n利 3；7:11–34', '感謝、還願、甘心獻（7:12、16）', '牛或羊，公母都可，沒有殘疾（3:1、6）', '按手、宰；親手帶脂油和胸', '脂油、兩個腰子、肝上的網子（3:3–5）', '胸與右腿歸祭司；其餘獻祭者與家人同吃（7:15、31–34）'],
    ['贖罪祭\n利 4:1–5:13；6:24–30', '誤犯了罪（4:27）', '依身分：祭司或全會眾公牛、官長公山羊、百姓母山羊或母綿羊羔；窮人斑鳩或細麵（4:3、14、23、28、32；5:7、11）', '按手、承認（5:5）', '脂油（4:31）', '血抹壇角、倒在壇腳；肉歸祭司在院子裡吃（4:30；6:26）'],
    ['贖愆祭\n利 5:14–6:7；7:1–7', '虧欠了聖物或虧欠了人', '沒有殘疾的公綿羊；先照價賠償，另加五分之一（5:15–16；6:5）', '承認、賠償加五分之一', '脂油（7:3–5）', '肉歸祭司（7:6–7）；賠償歸本主或祭司'],
  ],
  note: '本章依利未記 1–7 章的排列順序示範。實際獻祭時常是贖罪祭在先、燔祭與平安祭在後（例如利 9）。按手與承認的細節以經文為準；宰殺的位置、步驟分工有些屬傳統解釋。',
}

/* ---------------- 章節 ---------------- */
let prepared: Promise<void> | null = null
async function prepare() {
  prepared ??= (async () => {
    await Promise.all([
      ...steps.map(async (st) => {
        if (st.verseRefs) st.verses = await getVerses(st.verseRefs)
      }),
      ...pendingLines.map(async (l) => {
        const vs = await getVerses(l.ref!)
        l.text = vs.map((v) => v.text).join('')
        l.ref = dash(l.ref!)
      }),
      getVerses('利 7:37').then((v) => (CHAPTER2.next!.verse = v[0] ?? CHAPTER2.next!.verse)),
    ])
  })()
  prepared.catch(() => (prepared = null))
  return prepared
}

export const CHAPTER2: StoryChapter = {
  n: 2,
  title: '五種祭',
  subtitle: '一家人來到會幕',
  opening,
  ending,
  steps,
  table,
  prepare,
  codex: ['gate', 'court', 'altar', 'laver', 'door'],
  next: {
    n: 3,
    title: '榮光與贖罪日',
    teaser: '雲彩遮蓋會幕，耶和華的榮光充滿帳幕。一年一次，大祭司要獨自帶著血進入幔子內。',
    verse: { ref: '利 7:37', text: '' },
  },
}
