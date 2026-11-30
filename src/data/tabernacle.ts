import exodus from './exodus.json'

/** 可信度三級 */
export type Confidence = 'text' | 'arch' | 'infer'

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  text: '經文明載',
  arch: '考古／文獻',
  infer: '學者推測',
}

/** 肘的標準（公尺） */
export const CUBITS = {
  common: { label: '一般肘', meters: 0.445 },
  royal: { label: '長肘', meters: 0.525 },
} as const
export type CubitKey = keyof typeof CUBITS

export interface Dim {
  label: string
  cubits: number | null // null = 經文未記載
}

export interface Item {
  id: string
  name: string
  /** 位置（單位：肘）。x 向東、z 向南 */
  pos: [number, number]
  /** 觸發半徑（肘） */
  radius: number
  dims: Dim[]
  /** 經文範圍，例如 ['25:10-22'] */
  refs: string[]
  confidence: Confidence
  note: string
}

export const ITEMS: Item[] = [
  {
    id: 'gate',
    name: '院子的門簾',
    pos: [50, 0],
    radius: 9,
    dims: [
      { label: '寬', cubits: 20 },
      { label: '高', cubits: 5 },
    ],
    refs: ['27:16-17'],
    confidence: 'text',
    note: '整個院子只有這一個入口，朝向東方。門簾用藍色、紫色、朱紅色線和細麻繡成，掛在四根柱子上。',
  },
  {
    id: 'court',
    name: '院子與帷子',
    pos: [36, -22],
    radius: 7,
    dims: [
      { label: '長（東西）', cubits: 100 },
      { label: '寬（南北）', cubits: 50 },
      { label: '帷子高', cubits: 5 },
    ],
    refs: ['27:9-15', '27:18-19'],
    confidence: 'text',
    note: '白色細麻帷子圍出院子，每 5 肘一根柱子，四周共 60 根：銅座、銀鉤、銀杆。',
  },
  {
    id: 'altar',
    name: '燔祭壇（銅壇）',
    pos: [20, 0],
    radius: 7,
    dims: [
      { label: '長', cubits: 5 },
      { label: '寬', cubits: 5 },
      { label: '高', cubits: 3 },
    ],
    refs: ['27:1-8', '40:6', '40:29'],
    confidence: 'text',
    note: '進門後第一件器具，四角有角，用銅包裹，中間有銅網。尺寸是經文明載；壇在院中的確切位置則是推測。',
  },
  {
    id: 'laver',
    name: '洗濯盆',
    pos: [8, 0],
    radius: 5,
    dims: [{ label: '尺寸', cubits: null }],
    refs: ['30:17-21', '38:8', '40:30-32'],
    confidence: 'infer',
    note: '經文說明它放在會幕和壇的中間、用銅做成，但沒有記載尺寸。這裡的大小和造型是推測。',
  },
  {
    id: 'door',
    name: '帳幕的門簾',
    pos: [1, 0],
    radius: 5,
    dims: [
      { label: '寬', cubits: 10 },
      { label: '高', cubits: 10 },
    ],
    refs: ['26:36-37'],
    confidence: 'text',
    note: '五根包金的皂莢木柱子，配銅座。門簾的寬高是依帳幕內部尺寸推算。',
  },
  {
    id: 'tent',
    name: '帳幕（豎板與幕幔）',
    pos: [-15, 8],
    radius: 6,
    dims: [
      { label: '長', cubits: 30 },
      { label: '寬（推算）', cubits: 10 },
      { label: '高', cubits: 10 },
      { label: '每塊板', cubits: 1.5 },
    ],
    refs: ['26:1-14', '26:15-30'],
    confidence: 'infer',
    note: '南北各 20 塊板，每塊寬 1.5 肘，所以長 30 肘；板高 10 肘。內部寬 10 肘是依西面 6 塊板加拐角推算，屬傳統推算。頂上蓋了四層：細麻、山羊毛、染紅的公羊皮、海狗皮。',
  },
  {
    id: 'table',
    name: '陳設餅的桌子',
    pos: [-10, -3],
    radius: 3.5,
    dims: [
      { label: '長', cubits: 2 },
      { label: '寬', cubits: 1 },
      { label: '高', cubits: 1.5 },
    ],
    refs: ['25:23-30', '26:35'],
    confidence: 'text',
    note: '放在聖所北面。陳設餅共 12 個，代表以色列 12 支派（數目見利未記 24 章）。',
  },
  {
    id: 'lampstand',
    name: '金燈臺',
    pos: [-10, 3],
    radius: 3.5,
    dims: [{ label: '尺寸', cubits: null }],
    refs: ['25:31-40', '26:35'],
    confidence: 'infer',
    note: '用一他連得精金錘出來，有七盞燈，放在聖所南面，和桌子相對。經文沒有記載高度，這裡的大小是推測。',
  },
  {
    id: 'incense',
    name: '香壇（金壇）',
    pos: [-18, 0],
    radius: 3,
    dims: [
      { label: '長', cubits: 1 },
      { label: '寬', cubits: 1 },
      { label: '高', cubits: 2 },
    ],
    refs: ['30:1-10'],
    confidence: 'text',
    note: '放在幔子外面，正對法櫃上的施恩座。',
  },
  {
    id: 'veil',
    name: '幔子',
    pos: [-20, 0],
    radius: 3,
    dims: [
      { label: '寬', cubits: 10 },
      { label: '高', cubits: 10 },
    ],
    refs: ['26:31-33'],
    confidence: 'text',
    note: '把聖所和至聖所隔開，上面繡有基路伯。只有大祭司每年一次（贖罪日）能進入幔子內。可按「剖面」看裡面。',
  },
  {
    id: 'ark',
    name: '法櫃與施恩座',
    pos: [-25, 0],
    radius: 4,
    dims: [
      { label: '長', cubits: 2.5 },
      { label: '寬', cubits: 1.5 },
      { label: '高', cubits: 1.5 },
    ],
    refs: ['25:10-22', '26:33-34'],
    confidence: 'text',
    note: '至聖所內唯一的器具。施恩座上有兩個基路伯，翅膀張開、臉對臉。至聖所長寬高各 10 肘是傳統推算。',
  },
]

const ex = exodus as Record<string, string>

/** 展開 '25:10-22' 成經文陣列 */
export function verses(ref: string): { ref: string; text: string }[] {
  const [ch, range] = ref.split(':')
  const [a, b] = range.split('-').map(Number)
  const out: { ref: string; text: string }[] = []
  for (let v = a; v <= (b ?? a); v++) {
    const k = `${ch}:${v}`
    if (ex[k]) out.push({ ref: `出 ${k}`, text: ex[k] })
  }
  return out
}

export function fmtRefs(refs: string[]) {
  return '出埃及記 ' + refs.join('、')
}

/* =====================================================================
 * 自由探索的器具清單：每件器具怎樣算「看過」（至聖所走不進去，改在幔子前看）
 * ===================================================================== */
export const VISIT_HOW: Record<string, string> = {
  gate: '走到院子東面的門簾',
  court: '沿著帷子走到院子的北邊',
  altar: '走近燔祭壇',
  laver: '走近洗濯盆',
  door: '走到帳幕的門簾前',
  tent: '繞到帳幕的南面看豎板與幕幔',
  table: '進聖所，北面的桌子',
  lampstand: '進聖所，南面的燈臺',
  incense: '走到幔子前的金香壇',
  veil: '走到香壇後面，在幔子前站一會兒',
  ark: '在幔子前按「剖面」，看至聖所裡的法櫃',
}

/* =====================================================================
 * B-6 法櫃裡有什麼（經文卡片的附加段落）
 * ===================================================================== */
export interface ArkThing {
  name: string
  refs: string
  confidence: Confidence
  note: string
}
export const ARK_CONTENTS: ArkThing[] = [
  { name: '兩塊法版（十條誡）', refs: '出 25:16; 申 10:1-5', confidence: 'text', note: '摩西照吩咐把第二次鑿的兩塊石版放在櫃裡。石版的大小與形狀經文沒有記載，模型是推測。' },
  { name: '盛嗎哪的金罐', refs: '出 16:33-34', confidence: 'text', note: '出埃及記說「放在法櫃前」；希伯來書 9:4 說在櫃裡。罐子的樣式是推測。' },
  { name: '亞倫發過芽的杖', refs: '民 17:10', confidence: 'text', note: '民數記說「放在法櫃前」；希伯來書 9:4 說在櫃裡。杖上的杏花與花苞照民 17:8。' },
]
export const ARK_NOTES: { title: string; refs: string; confidence: Confidence; note: string }[] = [
  { title: '兩處記載', refs: '王上 8:9; 來 9:4', confidence: 'text', note: '所羅門把約櫃抬進聖殿時，「櫃裡惟有兩塊石版」；希伯來書則列出金罐、杖和約版。可能是不同時期的情形（金罐與杖後來不在了），也可能「在法櫃前」與「在櫃裡」指的是同一個存放處——兩說並存。' },
  { title: '不能打開', refs: '撒下 6:6-7; 民 4:15', confidence: 'text', note: '連抬法櫃的哥轄子孫都不可摸聖物；烏撒伸手扶約櫃就死了。所以這裡不讓你打開，只在剖面模式用「透視」說明裡面放了什麼。' },
  { title: '擺放方向', refs: '王上 8:8', confidence: 'infer', note: '本作讓法櫃長邊東西向、槓頭朝東伸向幔子（照「槓頭在聖所可以看見」的傳統解釋）。另一派重建讓長邊南北向、正面朝東——兩者都是推測。' },
]

/* =====================================================================
 * J-5 祭司與利未人的職分：場景中 NPC 的位置（肘）與靠近時的說明卡
 * ===================================================================== */
export interface Duty {
  id: string
  title: string
  who: string
  /** 位置（肘；meters = true 時是公尺，營地裡的位置不隨肘的標準縮放） */
  pos: [number, number]
  meters?: boolean
  /** 觸發半徑（肘） */
  radius: number
  refs: string
  note: string
  confidence: Confidence
}
export const DUTIES: Duty[] = [
  { id: 'daily', title: '每天早晚的燔祭', who: '祭司', pos: [23, -8.5], radius: 4, refs: '出 29:38-39; 民 28:3-4', confidence: 'text', note: '每天兩隻一歲的公羊羔，早晨一隻、黃昏一隻，作常獻的燔祭。百姓帶來的祭物也在這裡交給祭司。' },
  { id: 'fire', title: '看守壇上的火', who: '祭司', pos: [25, 4], radius: 3.5, refs: '利 6:12-13', confidence: 'text', note: '壇上的火要常常燒著，不可熄滅。祭司每天早晨加柴，收起燔祭的灰（利 6:10–11）。' },
  { id: 'lamp', title: '整理燈臺', who: '祭司', pos: [-10, 1.4], radius: 2.6, refs: '利 24:2-4; 出 27:20-21', confidence: 'text', note: '從晚上到早晨經理這燈：剪燈芯、添上搗成的清橄欖油，使燈常常點著。' },
  { id: 'incense', title: '燒香', who: '祭司', pos: [-16.2, -1.4], radius: 2.4, refs: '出 30:7-8', confidence: 'text', note: '每早晨收拾燈的時候、黃昏點燈的時候，都要在金香壇上燒香。炭火取自燔祭壇。' },
  { id: 'bread', title: '每安息日更換陳設餅', who: '祭司', pos: [-10, -1.4], radius: 2.6, refs: '利 24:5-9', confidence: 'text', note: '十二個餅擺成兩行，每行六個，上面放淨乳香。每安息日換上新的，換下來的歸亞倫和他子孫在聖處吃。' },
  { id: 'trumpet', title: '吹銀號', who: '祭司', pos: [46, -7.5], radius: 3.5, refs: '民 10:1-2; 民 10:8; 民 10:10', confidence: 'text', note: '兩枝錘出來的銀號，由亞倫的子孫吹：招聚會眾、叫眾營起行；在節期與月朔獻祭時也要吹。' },
  { id: 'bless', title: '為百姓祝福', who: '大祭司亞倫', pos: [4, 3.2], radius: 3.2, refs: '民 6:22-27', confidence: 'text', note: '祭司奉耶和華的名為以色列人祝福。舉起雙手的姿勢參利 9:22；手指的形狀是後來的傳統。' },
  { id: 'teach', title: '教導律法', who: '利未人', pos: [30, -17], meters: true, radius: 5, refs: '利 10:10-11; 申 33:10', confidence: 'text', note: '把聖的、俗的，潔淨的、不潔淨的分別出來，將耶和華的律例教訓百姓。在營地裡坐著講解是本作的想像。' },
  { id: 'leper', title: '察看痲瘋', who: '祭司', pos: [29, 23], meters: true, radius: 5, refs: '利 13:2-3', confidence: 'text', note: '皮膚上有了災病，要帶到祭司面前。祭司察看後定他潔淨或不潔淨，必要時隔離七天再看。' },
  { id: 'guard', title: '看守會幕', who: '利未人', pos: [53, -11.5], radius: 3.5, refs: '民 3:7-8; 民 3:38', confidence: 'text', note: '利未人在會幕前守所吩咐的，辦理帳幕的事；摩西、亞倫和他兒子在東邊安營守聖所。' },
]
