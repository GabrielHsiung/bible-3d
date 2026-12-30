/**
 * D-3 章節專屬配樂：每個主題是同一套程序樂器（基尼琴、笛、低音持續音、合唱 pad、手鼓）的不同調式與配器。
 * 換主題時 Music.setTheme() 會先淡出、換調、再淡入。全部程序合成，不使用音檔。
 */
export type ThemeId = 'camp' | 'dawn' | 'offering' | 'glory' | 'atonement' | 'galilee' | 'jerusalem' | 'pillarDay' | 'pillarNight' | 'pillarMarch' | 'dedication' | 'ascents'

export interface Theme {
  id: ThemeId
  name: string
  /** 調式（半音） */
  scale: number[]
  /** 旋律的基準音（MIDI）；低音持續音在它下面一個八度 */
  root: number
  /** 拍子長度倍率（小 = 快） */
  tempo: number
  /** 各樂器的音量倍率 */
  kinnor: number
  flute: number
  pad: number
  drone: number
  drum: number
  /** 持續音的低通（Hz） */
  droneCut: number
  /** 基尼琴音色的亮度（低通 Hz） */
  bright: number
  /** 旋律的音域位移（音級；-7 = 低一個八度） */
  register: number
  /** 掃弦和弦的機率 */
  strum: number
  /** 高音「鐘聲」撥弦的機率（每段旋律） */
  bells: number
  /** 樂句之間休息的倍率 */
  rest: number
  /** 笛聲的間隔（秒） */
  fluteGap: [number, number]
  /** 合唱 pad 的和弦（音級，四個聲部） */
  chords: number[][]
  /** pad 的母音（共振峰） */
  vowel: 'ah' | 'oh' | 'oo'
  /** 手鼓的節奏（一拍一格，0 = 不打） */
  drumPattern?: number[]
  /** 銀號（hatzotzrah）號角齊奏的音量；沒有或 0 = 不吹（預設） */
  trumpet?: number
  /** 號角齊奏之間的間隔（秒） */
  trumpetGap?: [number, number]
  /** 鈸（metziltayim）的音量；沒有或 0 = 不敲（預設） */
  cymbal?: number
}

const PHRYGIAN_DOM = [0, 1, 4, 5, 7, 8, 10]
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10]
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10]
const LYDIAN = [0, 2, 4, 6, 7, 9, 11]
const MIXOLYDIAN = [0, 2, 4, 5, 7, 9, 10]

/** D-1 原本的配樂（院子、營地、自由探索） */
const CAMP: Theme = {
  id: 'camp',
  name: '曠野・D 弗里吉亞屬調式',
  scale: PHRYGIAN_DOM,
  root: 50,
  tempo: 1,
  kinnor: 1,
  flute: 1,
  pad: 0,
  drone: 1,
  drum: 0,
  droneCut: 420,
  bright: 3800,
  register: 0,
  strum: 0.18,
  bells: 0,
  rest: 1,
  fluteGap: [25, 50],
  chords: [
    [-7, -3, 0, 2],
    [-7, -2, 1, 3],
    [-7, -3, 0, 4],
    [-4, -2, 1, 3],
    [-7, -3, -1, 2],
  ],
  vowel: 'ah',
}

export const THEMES: Record<ThemeId, Theme> = {
  camp: CAMP,
  /** 第 1 章：祭司的早晨——同一個調式，笛聲較常出現、琴更清亮 */
  dawn: { ...CAMP, id: 'dawn', name: '第一章・清晨的院子', tempo: 0.92, bright: 4400, fluteGap: [16, 32], rest: 0.85, pad: 0.12, vowel: 'oh' },
  /** 第 2 章：五種祭——A 弗里吉亞、緩慢的行進手鼓、較多掃弦 */
  offering: {
    ...CAMP,
    id: 'offering',
    name: '第二章・A 弗里吉亞的行進',
    scale: PHRYGIAN,
    root: 45,
    tempo: 1.05,
    drum: 0.55,
    strum: 0.34,
    droneCut: 380,
    flute: 0.7,
    fluteGap: [30, 55],
    pad: 0.15,
    chords: [
      [-7, -3, 0, 2],
      [-7, -2, 1, 3],
      [-5, -3, 0, 2],
      [-7, -3, -1, 1],
    ],
    drumPattern: [1, 0, 0, 0.5, 0.8, 0, 0.4, 0],
  },
  /** 第 3 章・榮光充滿：D 利地亞的明亮和聲、高音鐘聲、開放五度 */
  glory: {
    ...CAMP,
    id: 'glory',
    name: '第三章・榮光（D 利地亞）',
    scale: LYDIAN,
    root: 50,
    tempo: 0.95,
    kinnor: 0.75,
    flute: 0.45,
    pad: 0.5,
    drone: 0.7,
    droneCut: 900,
    bright: 5200,
    register: 2,
    strum: 0.42,
    bells: 0.55,
    rest: 1.1,
    fluteGap: [30, 60],
    chords: [
      [0, 4, 7, 9],
      [1, 4, 8, 11],
      [-1, 2, 4, 7],
      [0, 3, 5, 9],
      [0, 4, 6, 11],
    ],
    vowel: 'ah',
  },
  /** 第 3 章・贖罪日：D 自然小調、低一個八度的稀疏琴聲、厚重低音、沒有笛 */
  atonement: {
    ...CAMP,
    id: 'atonement',
    name: '第三章・贖罪日（D 自然小調）',
    scale: AEOLIAN,
    root: 50,
    tempo: 1.45,
    kinnor: 0.5,
    flute: 0,
    pad: 0.5,
    drone: 1.5,
    droneCut: 230,
    bright: 2200,
    register: -5,
    strum: 0.05,
    bells: 0,
    rest: 2.1,
    fluteGap: [60, 90],
    chords: [
      [-14, -7, -5, -2],
      [-14, -9, -5, -3],
      [-16, -9, -7, -4],
      [-14, -10, -7, -5],
    ],
    vowel: 'oo',
  },
  /** 加利利的清晨湖邊：G 米索利地亞、輕快的手鼓、常常出現的笛 */
  galilee: {
    ...CAMP,
    id: 'galilee',
    name: '加利利・湖邊的清晨（G 米索利地亞）',
    scale: MIXOLYDIAN,
    root: 55,
    tempo: 0.62,
    kinnor: 0.95,
    flute: 1.1,
    pad: 0,
    drone: 0.45,
    drum: 0.7,
    droneCut: 520,
    bright: 5200,
    register: 0,
    strum: 0.25,
    bells: 0.15,
    rest: 0.7,
    fluteGap: [10, 22],
    chords: [
      [-7, -3, 0, 2],
      [-4, 0, 2, 4],
    ],
    vowel: 'oh',
    drumPattern: [1, 0, 0.45, 0.6, 0.9, 0, 0.5, 0.35],
  },
  /** 耶路撒冷時空綜觀：C 自然小調的緩慢合唱與長音，沉思、遼闊 */
  jerusalem: {
    ...CAMP,
    id: 'jerusalem',
    name: '耶路撒冷・三千年（C 自然小調）',
    scale: AEOLIAN,
    root: 48,
    tempo: 1.25,
    kinnor: 0.7,
    flute: 0.6,
    pad: 0.6,
    drone: 0.9,
    droneCut: 360,
    bright: 3400,
    register: 0,
    strum: 0.22,
    bells: 0.12,
    rest: 1.4,
    fluteGap: [35, 60],
    chords: [
      [-7, -3, 0, 2],
      [-9, -5, -2, 0],
      [-8, -4, -1, 1],
      [-10, -5, -3, 0],
    ],
    vowel: 'oh',
  },
  /** 雲柱火柱・白日：雲彩遮蓋帳幕的白天，E 弗里吉亞屬調式，開闊的笛聲與長持續音、少量合唱 */
  pillarDay: {
    ...CAMP,
    id: 'pillarDay',
    name: '雲柱火柱・雲彩遮蓋的白日（E 弗里吉亞屬調式）',
    scale: PHRYGIAN_DOM,
    root: 52,
    tempo: 1.08,
    kinnor: 0.8,
    flute: 1.15,
    pad: 0.22,
    drone: 0.9,
    droneCut: 520,
    bright: 4600,
    register: 0,
    strum: 0.2,
    bells: 0.08,
    rest: 1.15,
    fluteGap: [14, 30],
    chords: [
      [-7, -3, 0, 2],
      [-7, -2, 1, 4],
      [-5, -3, 0, 2],
    ],
    vowel: 'oh',
  },
  /** 曠野夜火：夜裡整根火柱照亮營地。B 弗里吉亞、低沉的持續音與合唱「oo」，稀疏的琴聲、像火星的高音鐘聲 */
  pillarNight: {
    ...CAMP,
    id: 'pillarNight',
    name: '曠野夜火（B 弗里吉亞）',
    scale: PHRYGIAN,
    root: 47,
    tempo: 1.35,
    kinnor: 0.6,
    flute: 0.35,
    pad: 0.62,
    drone: 1.35,
    droneCut: 300,
    bright: 2600,
    register: -2,
    strum: 0.1,
    bells: 0.35,
    rest: 1.8,
    fluteGap: [45, 80],
    chords: [
      [-7, -3, 0, 4],
      [-7, -4, -1, 2],
      [-8, -5, -1, 1],
      [-7, -3, 0, 2],
    ],
    vowel: 'oo',
  },
  /** 起行（民 10）：銀號之後跟著雲柱走，D 弗里吉亞屬調式、穩定的行進手鼓 */
  pillarMarch: {
    ...CAMP,
    id: 'pillarMarch',
    name: '雲柱火柱・按著次序起行（D 弗里吉亞屬調式）',
    scale: PHRYGIAN_DOM,
    root: 50,
    tempo: 0.82,
    kinnor: 0.95,
    flute: 0.8,
    pad: 0.28,
    drone: 1,
    drum: 0.75,
    droneCut: 460,
    bright: 4200,
    register: 0,
    strum: 0.38,
    bells: 0.05,
    rest: 0.8,
    fluteGap: [20, 40],
    chords: [
      [-7, -3, 0, 2],
      [-7, -2, 1, 3],
      [-5, -2, 0, 3],
    ],
    vowel: 'ah',
    drumPattern: [1, 0, 0.5, 0, 0.9, 0, 0.5, 0.3],
  },
  /**
   * 所羅門獻殿（代下 5:12–13）：D 大調色彩的米索利地亞、開放五度的厚合唱、
   * 銀號齊奏（主音—五度—八度的號角信號）與鈸，手鼓穩定的行進。輝煌、寬廣。
   */
  dedication: {
    ...CAMP,
    id: 'dedication',
    name: '所羅門獻殿・號與鈸（D 米索利地亞）',
    scale: MIXOLYDIAN,
    root: 50,
    tempo: 0.88,
    kinnor: 0.9,
    flute: 0.35,
    pad: 0.75,
    drone: 1.1,
    drum: 0.75,
    droneCut: 700,
    bright: 5600,
    register: 1,
    strum: 0.55,
    bells: 0.4,
    rest: 0.8,
    fluteGap: [35, 60],
    chords: [
      [-7, 0, 2, 4],
      [-4, 0, 3, 5],
      [-7, -3, 2, 4],
      [-6, -1, 1, 3],
      [-7, 0, 4, 7],
    ],
    vowel: 'ah',
    drumPattern: [1, 0, 0.5, 0, 0.9, 0, 0.5, 0.4],
    trumpet: 1,
    trumpetGap: [14, 26],
    cymbal: 0.8,
  },
  /**
   * 希律聖殿・節期朝聖：上行之詩（詩 120–134）的氣氛——E 弗里吉亞、步行速度的手鼓、
   * 笛與琴交替應答，像朝聖隊伍邊走邊唱；偶爾遠處一聲號（殿裡吹號的祭司）。
   */
  ascents: {
    ...CAMP,
    id: 'ascents',
    name: '希律聖殿・上行之詩（E 弗里吉亞）',
    scale: PHRYGIAN,
    root: 52,
    tempo: 0.8,
    kinnor: 0.95,
    flute: 1.05,
    pad: 0.28,
    drone: 0.75,
    drum: 0.5,
    droneCut: 480,
    bright: 4600,
    register: 0,
    strum: 0.3,
    bells: 0.1,
    rest: 0.9,
    fluteGap: [14, 28],
    chords: [
      [-7, -3, 0, 2],
      [-7, -2, 1, 3],
      [-5, -3, 0, 2],
      [-7, -4, -1, 2],
    ],
    vowel: 'oh',
    drumPattern: [1, 0, 0.5, 0, 0.8, 0, 0.5, 0],
    trumpet: 0.35,
    trumpetGap: [45, 80],
  },
}
