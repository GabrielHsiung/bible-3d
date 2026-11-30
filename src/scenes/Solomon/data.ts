/**
 * 所羅門聖殿（G-1～G-3；第 5 章「所羅門建殿」）的資料：座標、尺寸、重點位置、出處與可信度。
 *
 * 座標：1 單位 = 1 公尺；x 向東、z 向南、y 向上。平面與耶路撒冷時空綜觀（src/scenes/Jerusalem/structures.ts 的
 * solomonTemple／solomonPalace）對齊：至聖所在岩石（原點）附近，殿朝東；王宮在殿的南邊、地勢較低；再往南是俄斐勒城區。
 * 「大院（殿所在的平台）」地面定為 y = 0。
 *
 * 肘：這個場景固定用 0.525 m 的長肘（「一肘零一掌」，結 40:5；代下 3:3「按古時的尺寸」常被解為長肘）。
 *     會幕場景的肘切換不影響這裡。若改用 0.445 m 一般肘，殿長 60 肘約 26.7 m 而不是 31.5 m。
 *
 * 可信度三級（docs/ART_BIBLE.md）：text 經文明載／arch 傳統文獻與考古參照／infer 重建推測
 *
 * 主要來源
 *   [王上]  列王紀上 6（殿身、廊、旁屋、窄窗、香柏木與雕刻、貼金、至聖所、基路伯、門）、7（王宮、雅斤波阿斯、銅海、盆座、器具）、8（獻殿）
 *   [代下]  歷代志下 3（地點摩利亞山、長肘、幔子、柱高 35 肘的異文）、4（銅壇 20×20×10、十燈臺十桌子）、5:12–13（利未歌唱者、120 祭司吹號）、6:13（銅臺）
 *   [結]    以西結書 40–42 的異象聖殿（牆厚 6 肘、旁屋外牆 5 肘、殿台高 6 肘、廊前台階、基路伯與棕樹相間）——只作比例參考，屬推測
 *   [圖集]  《3D 聖經世界》附錄第 10–14 頁（/home/claude/refs/*b04*.txt）：平面、尺寸與「聖經／傳統／重建」分級；雅斤在南、波阿斯在北
 *   [考古]  同期近東的「三進式」神廟：敘利亞北部艾因達拉（Ain Dara，約主前 1300–740）有前廊兩柱、旁屋迴廊與獅身基路伯浮雕；
 *           土耳其南部 Tell Tayinat 神廟（主前 9 世紀）前廊兩柱、三進；以色列的亞拉得（Tel Arad）神龕有至聖處、兩座香壇與立石。
 *           J. Monson, "The New 'Ain Dara Temple: Closest Solomonic Parallel", BAR 26:3 (2000)；
 *           https://library.biblicalarchaeology.org/article/solomons-temple-in-context/ ；https://en.wikipedia.org/wiki/Ain_Dara_temple
 *   [Mazar] E. Mazar 在俄斐勒發掘的主前 10 世紀城門建築與城牆（屬所羅門時期的說法仍有爭議）——王宮南邊的城門位置參照
 */
export type Confidence = 'text' | 'arch' | 'infer'
export const CONFIDENCE_LABEL: Record<Confidence, string> = { text: '經文明載', arch: '傳統文獻', infer: '重建推測' }

/** 長肘（公尺） */
export const C = 0.525
/** 殿內的肘座標 u（向東）：u = 0 是至聖所與聖所之間的隔牆；至聖所 u ∈ [-20, 0]、聖所 u ∈ [1, 40]、前廊 u ∈ [43, 53] */
export const cx = (u: number) => u * C
export const cz = (v: number) => v * C

/** 殿台（podium）高度：大院地面 0 → 殿的地板（10 級台階，每級 0.16 m；結 40:49 提到上廊有台階，級數屬推測） */
export const STEPS = 10
export const RISE = 0.16
export const TREAD = 0.34
export const TY = STEPS * RISE

/** 殿的平面（肘） */
export const T = {
  devir: [-20, 0] as [number, number], // 至聖所 20×20×20（王上 6:20）
  hekhal: [1, 40] as [number, number], // 聖所 40 肘（王上 6:17；隔牆佔 1 肘，推測）
  half: 10, // 內寬 20 肘（王上 6:2）
  wall: 4, // 上段主牆厚（推測；結 41:5 為 6 肘）
  side: 23, // 旁屋外牆外面（v）：主牆 10→14、旁屋 14→21（最下層寬 5，上層 6、7，王上 6:6）、外牆 21→23
  west: -33, // 西端外面
  eastWall: [40, 43] as [number, number], // 聖所東牆（門）
  porch: [43, 53] as [number, number], // 前廊：深 10 肘、寬 20 肘（王上 6:3）
  podiumEast: 59,
  H: 30, // 高 30 肘（王上 6:2）
  devirH: 20,
  sideH: 18, // 旁屋三層，每層高 5 肘（王上 6:10）＋樓板
  doorHalf: 5, // 聖所門寬 10 肘（結 41:2，推測）
  doorH: 20,
  devirDoorHalf: 3, // 至聖所門寬 6 肘（結 41:3，推測）
  devirDoorH: 12,
}

/** 雅斤（南、右）與波阿斯（北、左）：王上 7:21 */
export const PILLAR = { u: 56, v: 7.5, h: 18, circ: 12, cap: 5 }
/** 銅海：殿門的右邊，就是南邊（王上 7:39）；徑 10 肘、高 5 肘 */
export const SEA = { u: 64, v: 29, r: 5, h: 5, oxH: 3.4 }
/** 十個盆座：五個在殿門右邊、五個在左邊（王上 7:39） */
export const BASES_U = [2, 10, 18, 26, 34]
export const BASE_V = 30
/** 銅祭壇：長寬 20 肘、高 10 肘（代下 4:1） */
export const ALTAR = { u: 86, v: 0, s: 20, h: 10 }
/** 所羅門站的銅臺：長寬 5 肘、高 3 肘，在院中（代下 6:13） */
export const PLATFORM = { u: 72, v: -17, s: 5, h: 3 }

/** 內院（王上 6:36：三層鑿成的石頭、一層香柏木）；範圍屬推測（肘） */
export const INNER = { w: -42, e: 114, half: 54, h: 3.2, t: 1.3 }
/** 內院南門、東門（推測） */
export const SOUTH_GATE_X: [number, number] = [25, 31]

/** 大院（殿所在的平台，王上 7:12）範圍（公尺） */
export const GREAT = { x0: -54, x1: 98, z0: -52, z1: 40 }
/** 王宮平台（公尺）：比大院低 6 m（推測） */
export const PALACE_Y = -6
export const PAL = { x0: -54, x1: 98, z0: 39.99, z1: 235 }
/** 從王宮上殿的台階（王上 10:5「上耶和華殿的台階」）：x ∈ [22, 34]，z 由 58 上到 40 */
export const STAIR = { x0: 22, x1: 34, zTop: 41.2, zFoot: 58, n: 40 }
/** 王宮的南門（俄斐勒城門） */
export const PAL_GATE: [number, number] = [24, 32]

/** 進場點：俄斐勒的街道，面向北 */
export const SPAWN: [number, number, number] = [28, 0, 268]

export interface Poi {
  id: string
  name: string
  pos: [number, number, number]
  radius: number
  refs: string[]
  confidence: Confidence
  note: string
  dims?: { label: string; value: string }[]
  src: string
}

const m = (c: number) => `${c} 肘（${(c * C).toFixed(1)} m）`

export const POIS: Poi[] = [
  {
    id: 'ophel',
    name: '俄斐勒城區與城門',
    pos: [28, -9, 252],
    radius: 16,
    refs: ['王上3:1', '王上9:15'],
    confidence: 'infer',
    note: '所羅門修築耶路撒冷的城牆，把大衛城往北延伸，包住俄斐勒、王宮與聖殿。這裡的城門與城牆參照俄斐勒發掘的主前十世紀城門建築（屬所羅門時期與否仍有爭議），房屋是常見的四室屋形制。',
    src: '王上 9:15；E. Mazar 俄斐勒發掘；形制屬重建推測',
  },
  {
    id: 'forest',
    name: '黎巴嫩林宮',
    pos: [-14, PALACE_Y, 158],
    radius: 22,
    refs: ['王上7:2', '王上7:3', '王上7:4', '王上7:5'],
    confidence: 'text',
    note: '因為裡面有一排排香柏木柱，像黎巴嫩的樹林，所以叫「黎巴嫩林宮」。後來用來存放金盾牌（王上 10:17）。尺寸是經文明載；柱子排數（四行或三行）、窗的位置屬推測。',
    dims: [
      { label: '長', value: m(100) },
      { label: '寬', value: m(50) },
      { label: '高', value: m(30) },
    ],
    src: '王上 7:2–5；外觀屬重建推測',
  },
  {
    id: 'halls',
    name: '柱廊與審判廊',
    pos: [52, PALACE_Y, 120],
    radius: 20,
    refs: ['王上7:6', '王上7:7', '王上7:8'],
    confidence: 'text',
    note: '柱廊長 50 肘、寬 30 肘，前面有廊和柱子；審判廊裡有王的寶座，從地到頂都用香柏木遮蔽。王的宮室與法老女兒的宮在後院，做法相同。排列的位置屬推測（常參照北敘利亞的「希拉尼」宮殿）。',
    dims: [
      { label: '柱廊', value: '50 × 30 肘' },
      { label: '審判廊', value: '香柏木遮蔽' },
    ],
    src: '王上 7:6–8；布局屬重建推測',
  },
  {
    id: 'stair',
    name: '上耶和華殿的台階',
    pos: [28, -3, 50],
    radius: 10,
    refs: ['王上10:5', '王上7:12'],
    confidence: 'infer',
    note: '示巴女王看見所羅門「上耶和華殿的台階」，就詫異得神不守舍。王宮比聖殿低，台階的位置與級數屬推測。大院的周圍用三層鑿成的石頭、一層香柏木樑建造（王上 7:12）。',
    src: '王上 10:5；7:12',
  },
  {
    id: 'court',
    name: '內院',
    pos: [28, 0, 22],
    radius: 9,
    refs: ['王上6:36', '王上8:64'],
    confidence: 'text',
    note: '內院的牆用三層鑿成的石頭、一層香柏木樑建造。院子的大小經文沒有記載，這裡約 156 × 108 肘，屬推測。獻殿那天祭物太多，銅壇容不下，王就把院子中間分別為聖，在那裡獻祭（王上 8:64）。',
    src: '王上 6:36；8:64',
  },
  {
    id: 'pillars',
    name: '雅斤與波阿斯',
    pos: [cx(PILLAR.u + 2), 0, 0],
    radius: 8,
    refs: ['王上7:15', '王上7:16', '王上7:17', '王上7:18', '王上7:19', '王上7:20', '王上7:21', '王上7:22', '代下3:15', '代下3:17'],
    confidence: 'text',
    note: '推羅的巧匠戶蘭用銅鑄成。右邊（南）的叫雅斤，左邊（北）的叫波阿斯。柱頂有網子、鍊索、兩行石榴（每根二百個），頂上是百合花的樣式。代下 3:15 記柱高 35 肘，這裡採王上 7:15 的 18 肘。名字常解為「他必堅立」「能力在他」，屬傳統解釋。',
    dims: [
      { label: '高', value: m(18) },
      { label: '周圍', value: m(12) },
      { label: '柱頂', value: m(5) },
    ],
    src: '王上 7:15–22；代下 3:15–17；柱頂細部屬重建推測',
  },
  {
    id: 'porch',
    name: '殿前的廊子',
    pos: [cx(49), TY, 0],
    radius: 3.5,
    refs: ['王上6:3', '王上6:33', '王上6:34'],
    confidence: 'text',
    note: '廊長 20 肘（與殿寬相同）、深 10 肘。聖所的門框用橄欖木，門扇是兩扇松木門，每扇分兩片可以摺疊，刻著基路伯、棕樹和初開的花，貼上金子。廊的高度王上沒有記載（代下 3:4 作 120 肘），這裡與殿同高，屬推測。',
    dims: [
      { label: '長', value: m(20) },
      { label: '深', value: m(10) },
    ],
    src: '王上 6:3、31–35',
  },
  {
    id: 'hekhal',
    name: '聖所',
    pos: [cx(20), TY, 0],
    radius: 11,
    refs: ['王上6:4', '王上6:15', '王上6:17', '王上6:18', '王上6:29', '王上6:30', '王上7:48', '王上7:49', '代下4:7', '代下4:8'],
    confidence: 'text',
    note: '聖所長 40 肘。牆從地到天花板都貼香柏木，刻著基路伯、棕樹和初開的花，全殿都貼上金子；地板鋪松木也貼金。高處有窄窗。所羅門做了十個金燈臺（右邊五個、左邊五個）、十張桌子和金香壇。器具的排法屬推測。',
    dims: [
      { label: '長', value: m(40) },
      { label: '寬', value: m(20) },
      { label: '高', value: m(30) },
    ],
    src: '王上 6:4、15–22、29–30；7:48–50；代下 4:7–8',
  },
  {
    id: 'devir',
    name: '至聖所與基路伯',
    pos: [cx(3), TY, 0],
    radius: 5,
    refs: ['王上6:16', '王上6:19', '王上6:20', '王上6:21', '王上6:23', '王上6:24', '王上6:25', '王上6:26', '王上6:27', '王上6:28', '代下3:14', '王上8:6'],
    confidence: 'text',
    note: '至聖所長、寬、高各 20 肘，全貼精金，前面有金鍊子。兩個橄欖木基路伯各高 10 肘，翅膀共長 10 肘，張開時一個翅膀碰這邊的牆、一個碰那邊的牆，兩個翅膀在殿中間相接。祭司把約櫃抬進來，放在基路伯的翅膀底下。幔子出自代下 3:14。按「剖面」可以看見裡面。基路伯的形狀屬推測。',
    dims: [
      { label: '至聖所', value: '20 × 20 × 20 肘' },
      { label: '基路伯', value: '高 10 肘' },
    ],
    src: '王上 6:16–28；8:6–9；代下 3:10–14',
  },
  {
    id: 'sea',
    name: '銅海',
    pos: [cx(SEA.u), 0, cz(SEA.v)],
    radius: 10,
    refs: ['王上7:23', '王上7:24', '王上7:25', '王上7:26', '王上7:39', '代下4:6'],
    confidence: 'text',
    note: '徑 10 肘、高 5 肘、周圍 30 肘，厚一掌，邊像杯邊、又像百合花；邊以下有兩行野瓜。立在十二隻銅牛上，三隻向北、三隻向西、三隻向南、三隻向東，牛尾都向內。容兩千罷特（代下 4:5 作三千），是給祭司沐浴用的。放在殿門的右邊，就是南邊。',
    dims: [
      { label: '直徑', value: m(10) },
      { label: '高', value: m(5) },
      { label: '周圍', value: m(30) },
    ],
    src: '王上 7:23–26、39；代下 4:2–6',
  },
  {
    id: 'bases',
    name: '十個銅盆座',
    pos: [cx(18), 0, cz(BASE_V)],
    radius: 10,
    refs: ['王上7:27', '王上7:28', '王上7:29', '王上7:30', '王上7:32', '王上7:38', '王上7:39'],
    confidence: 'text',
    note: '每座長 4 肘、寬 4 肘、高 3 肘，鑲板上刻著獅子、牛和基路伯；每座有四個銅輪，輪高一肘半，像車輪。上面的盆徑 4 肘，容 40 罷特，用來洗燔祭牲。五座在殿的右邊，五座在左邊。',
    dims: [
      { label: '座', value: '4 × 4 × 3 肘' },
      { label: '輪高', value: m(1.5) },
    ],
    src: '王上 7:27–39；代下 4:6',
  },
  {
    id: 'altar',
    name: '銅祭壇',
    pos: [cx(ALTAR.u), 0, 0],
    radius: 10,
    refs: ['代下4:1', '王上8:64', '代下7:1', '代下7:3'],
    confidence: 'text',
    note: '長 20 肘、寬 20 肘、高 10 肘（代下 4:1）。王上 7 沒有記載這座壇。上去的斜坡（不用台階，出 20:26）與方向屬推測。所羅門禱告完了，有火從天上降下來，燒盡燔祭（代下 7:1）。',
    dims: [
      { label: '長寬', value: m(20) },
      { label: '高', value: m(10) },
    ],
    src: '代下 4:1；7:1–3',
  },
  {
    id: 'choir',
    name: '利未歌唱者與吹號的祭司',
    pos: [cx(104), 0, 0],
    radius: 10,
    refs: ['代下5:12', '代下5:13', '代下5:14', '代下6:13', '王上8:22'],
    confidence: 'text',
    note: '利未歌唱的亞薩、希幔、耶杜頓和他們的眾子、弟兄都穿細麻衣，站在壇的東邊敲鈸、鼓瑟、彈琴，同著他們有一百二十個吹號的祭司。他們一齊發聲讚美：「耶和華本為善，他的慈愛永遠長存！」那時有雲充滿耶和華的殿。所羅門站在院中的銅臺上，向天舉手禱告（銅臺 5×5×3 肘）。',
    src: '代下 5:12–14；6:12–13；王上 8:22',
  },
]

export const PLACES: { id: string; name: string; at: [number, number, number]; look: [number, number, number] }[] = [
  { id: 'start', name: '俄斐勒城區（起點）', at: SPAWN, look: [28, 0, 150] },
  { id: 'road', name: '王宮大道（望向聖殿）', at: [30, PALACE_Y, 128], look: [20, 6, 0] },
  { id: 'palace', name: '王宮・黎巴嫩林宮', at: [28, PALACE_Y, 190], look: [-14, PALACE_Y + 6, 158] },
  { id: 'stair', name: '上耶和華殿的台階', at: [28, PALACE_Y, 72], look: [28, 2, 20] },
  { id: 'court', name: '內院南門', at: [28, 0, 34], look: [20, 6, -5] },
  { id: 'pillars', name: '雅斤與波阿斯・前廊', at: [cx(80), 0, -11], look: [cx(54), 10, -2] },
  { id: 'sea', name: '銅海', at: [cx(76), 0, 22], look: [cx(SEA.u), 1.5, cz(SEA.v)] },
  { id: 'hekhal', name: '聖所內部', at: [cx(35), TY, 1.2], look: [cx(0), TY + 3, 0] },
  { id: 'altar', name: '銅祭壇與利未歌唱者', at: [cx(110), 0, 14], look: [cx(86), 3, 0] },
]
