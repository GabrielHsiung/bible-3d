/**
 * 希律聖殿（H-1～H-4）的資料：座標、高度、尺寸、重點位置與出處。
 *
 * 座標：1 單位 = 1 公尺；x 向東、z 向南、y 向上。平面座標與耶路撒冷時空綜觀（src/scenes/Jerusalem/geo.ts）
 * 相同，原點在今日圓頂清真寺的岩石附近；這裡把「外院（外邦人院）地面」定為 y = 0。
 *
 * 可信度三級（docs/ART_BIBLE.md）：
 *   text  經文明載       arch  傳統文獻／考古（約瑟夫、米示拿、考古發掘）       infer  重建推測
 *
 * 主要來源
 *   [約瑟夫·古史]  《猶太古史》15.11（希律重建；皇家柱廊 162 根柱、四排、三條走道，側廊寬 30 尺、高 50 尺，中廊寬 1.5 倍、高 2 倍）
 *   [約瑟夫·戰記]  《猶太戰記》5.5（雙柱廊寬 30 肘、柱高 25 肘；矮欄與希臘文、拉丁文告示；內院牆外高 40 肘；殿正面 100×100 肘、
 *                  第一道門 70×25 肘無門扇、上方金葡萄樹、巴比倫織的幔子）
 *   [米多特]       米示拿〈米多特〉1–5（聖殿山 500 肘見方；矮欄 10 掌；12 級台階上「赫爾」平台 10 肘；婦女院 135×135 肘，四角房間各 40 肘；
 *                  15 級台階上尼迦挪門；內院 187×135 肘；殿 100×100×100 肘；門廊入口 40×20 肘；聖所入口 20×10 肘；祭壇底 32 肘見方）
 *   [舍客勒]       米示拿〈舍客勒〉6:5（殿中有 13 個「號筒」形奉獻箱）
 *   [考古]         南牆考古（B. Mazar 1968–78；E. Mazar）：雙門、三門（戶勒門）、南側大台階（約 64 m 寬、30 級寬窄交替）、
 *                  羅賓森拱門（西牆距西南角約 12 m，跨度約 15 m）；1871 年發現的希臘文警告石碑
 *   [以博模型]     以色列博物館 1:50 第二聖殿末期耶路撒冷模型（Avi-Yonah 設計、Tsafrir 修訂）——整體比例與外觀參照
 *   [Netzer]       皇家柱廊：寬約 33–35 m，中廊約 14.8 m 寬、約 33 m 高，側廊約 9.9 m 寬，柱徑約 1.5 m（Wikipedia「Royal Stoa (Jerusalem)」引 Netzer）
 *   [圖集]         《3D 聖經世界》圖集附錄第 18–22 頁（/home/claude/refs/*b04*.txt）：各院名稱與「聖經／傳統／重建」的分級
 */
import type { P } from '../Jerusalem/geo'

export type Confidence = 'text' | 'arch' | 'infer'
export const CONFIDENCE_LABEL: Record<Confidence, string> = { text: '經文明載', arch: '傳統文獻', infer: '重建推測' }

/** 一肘＝0.525 m（Ritmeyer 等人重建希律聖殿常用的「王肘」；會幕場景的肘切換不影響這裡） */
export const C = 0.525
/**
 * 至聖所中心的 x（公尺）。傳統把至聖所放在岩石上（x = 0）；但照米多特的尺寸往東排，婦女院東牆＋赫爾會碰到所羅門廊，
 * 這裡整組內院往西移 14 m。屬重建推測。
 */
export const OX = -14
/** 肘 → x 公尺（0 肘 = 至聖所中心，往東為正） */
export const cx = (c: number) => OX + c * C
export const cz = (c: number) => c * C

/** 地面高度（公尺）：外院 0；赫爾與婦女院（12 級，每級半肘）；以色列院（再 15 級）；祭司院（高 2.5 肘）；殿（再 12 級） */
export const Y1 = 12 * 0.5 * C
export const Y2 = Y1 + 15 * 0.5 * C
export const Y3 = Y2 + 2.5 * C
export const Y4 = Y3 + 12 * 0.5 * C

/** 聖殿山平台（與 Jerusalem/geo.ts 的 MOUNT 相同：西 488、東 470、北 315、南 280 m） */
export const MOUNT: P[] = [
  [-150, -255], // 西北
  [165, -262], // 東北
  [178, 210], // 東南
  [-100, 222], // 西南
]
export const [NW, NE, SE, SW] = MOUNT

/** 南牆（外面）在 x 處的 z */
export const southZ = (x: number) => SW[1] + ((SE[1] - SW[1]) * (x - SW[0])) / (SE[0] - SW[0])
/** 西牆在 z 處的 x */
export const westX = (z: number) => NW[0] + ((SW[0] - NW[0]) * (z - NW[1])) / (SW[1] - NW[1])
/** 東牆在 z 處的 x */
export const eastX = (z: number) => NE[0] + ((SE[0] - NE[0]) * (z - NE[1])) / (SE[1] - NE[1])

/** 南側：雙門（西戶勒門）與通道 */
export const DG = { x: -25, half: 6.5 } // 雙門中心 x、通道半寬
export const TG = { x: 45 } // 三門（東戶勒門）
export const PLAZA_Y = -13 // 戶勒門前的廣場（門檻）
export const STREET_Y = -19.5 // 南側台階底下的街道
export const STAIR_TOP_Z = 238
export const STAIR_FOOT_Z = 262
/** 通道：從門（南牆）往北上坡到平台（z = TUNNEL_N 時 y = 0） */
export const TUNNEL_N = 158
export const tunnelY = (z: number) => {
  const zs = southZ(DG.x)
  return PLAZA_Y * Math.min(1, Math.max(0, (z - TUNNEL_N) / (zs - TUNNEL_N)))
}
/** 皇家柱廊深度（Netzer 約 33–35 m；含南牆內側壁柱） */
export const STOA_DEPTH = 36
/** 其他三面雙柱廊的深度（約瑟夫：30 肘） */
export const PORTICO_DEPTH = 30 * C

/** 內院範圍（肘）：以至聖所中心為 0，往東為正 */
export const AZ = { w: -38, e: 149, half: 67.5 } // 內院（祭司院＋以色列院）187×135
export const WC = { w: 149, e: 284, half: 67.5 } // 婦女院 135×135
export const CHEL = 10 // 赫爾（平台）寬 10 肘
export const SOREG = { w: -62, e: 306, half: 92 } // 矮欄（推測位置）
export const PRIEST_LINE = 138 // 祭司院與以色列院的分界（肘）
export const ALTAR = { x: 111, size: 32 } // 祭壇中心（肘）、底邊
export const TEMPLE = { w: -27, e: 73, body: 35, porch: 50 } // 殿（肘）：西端、東面、殿身半寬、門廊半寬

/** 出生點：南邊下城的街上，面向北 */
export const SPAWN: [number, number, number] = [-23, -21, 330]

export interface Poi {
  id: string
  name: string
  /** 所在位置（公尺）與觸發半徑 */
  pos: [number, number, number]
  radius: number
  refs: string[]
  confidence: Confidence
  note: string
  /** 尺寸（顯示用） */
  dims?: { label: string; value: string }[]
  /** 出處 */
  src: string
}

const m = (c: number) => `${c} 肘（${(c * C).toFixed(1)} m）`

export const POIS: Poi[] = [
  {
    id: 'stairs',
    name: '南側台階',
    pos: [-20, -16, 250],
    radius: 22,
    refs: ['詩122:1', '詩122:2', '路2:41', '路2:42'],
    confidence: 'arch',
    note: '朝聖的人從下城走上這道寬闊的台階，到戶勒門前。台階寬窄交替，迫使人放慢腳步。耶穌十二歲那年，也是隨著上耶路撒冷守節的人潮來到這裡。',
    dims: [
      { label: '寬', value: '約 64 m' },
      { label: '級數', value: '約 30 級（寬窄交替）' },
    ],
    src: '考古：B. Mazar 南牆發掘（1968–78）；米多特 1:3（南面兩個戶勒門）',
  },
  {
    id: 'huldah',
    name: '戶勒門（雙門）',
    pos: [DG.x, PLAZA_Y, 226],
    radius: 12,
    refs: ['詩24:3', '詩24:4'],
    confidence: 'arch',
    note: '南牆上的兩座戶勒門（西邊是雙門、東邊是三門）。米示拿說進殿的人從右邊進、左邊出。門後是往上斜的通道，從皇家柱廊底下穿出到外院。',
    dims: [{ label: '通道', value: '寬約 13 m，上升約 13 m' }],
    src: '米多特 1:3、2:2；考古：雙門的圓頂通道至今仍在阿克薩清真寺下方',
  },
  {
    id: 'robinson',
    name: '羅賓森拱門',
    pos: [-112, -22, 196],
    radius: 20,
    refs: ['太24:1', '太24:2'],
    confidence: 'arch',
    note: '西南角的巨大拱門，撐著一道從泰羅邊谷街道上來、轉角上到皇家柱廊的階梯。今天只剩牆上的拱基。門徒指著殿宇的建築給耶穌看，耶穌說：將來沒有一塊石頭留在石頭上。',
    dims: [{ label: '跨度', value: '約 15 m' }],
    src: '考古：E. Robinson 1838 年辨認拱基；B. Mazar 發掘拱墩；1968 年起出土的西南角「吹號之處」石塊',
  },
  {
    id: 'royalstoa',
    name: '皇家柱廊',
    pos: [5, 0, 195],
    radius: 26,
    refs: ['約2:13', '約2:14', '約2:15', '約2:16'],
    confidence: 'arch',
    note: '南邊整排的巴西利卡式柱廊：四排柱子、三條走道，中廊特別高，屋頂下開高窗。兌換銀錢的人和賣牛羊鴿子的，通常重建在這一帶。',
    dims: [
      { label: '柱子', value: '162 根（四排）' },
      { label: '寬', value: '約 35 m' },
      { label: '中廊', value: '約 14.8 m 寬、約 33 m 高' },
    ],
    src: '約瑟夫《猶太古史》15.11.5；Netzer 的復原；兌換銀錢的位置屬重建推測',
  },
  {
    id: 'changers',
    name: '兌換銀錢的桌子',
    pos: [30, 0, 166],
    radius: 14,
    refs: ['可11:15', '可11:16', '可11:17', '太21:12', '太21:13'],
    confidence: 'text',
    note: '殿的稅要用推羅的舍客勒繳納，所以院子裡有兌換銀錢的人。耶穌推倒他們的桌子和賣鴿子之人的凳子，說：我的殿必稱為萬國禱告的殿。',
    src: '經文：可 11:15–17；米示拿〈舍客勒〉1:3（亞達月 25 日起在殿中設兌換桌）',
  },
  {
    id: 'doves',
    name: '賣鴿子與牛羊的攤位',
    pos: [62, 0, 162],
    radius: 14,
    refs: ['約2:14', '約2:15', '約2:16', '路2:24'],
    confidence: 'text',
    note: '窮人獻不起羊羔，可以獻一對斑鳩或兩隻雛鴿（利 12:8）。馬利亞和約瑟在耶穌滿月後就是這樣獻祭的（路 2:24）。',
    src: '經文：約 2:14；路 2:24；攤位的擺設屬重建推測',
  },
  {
    id: 'solomon',
    name: '所羅門廊',
    pos: [150, 0, 40],
    radius: 22,
    refs: ['約10:22', '約10:23', '徒3:11'],
    confidence: 'text',
    note: '東邊的雙柱廊，傳說建在所羅門時代的牆基上。冬天修殿節的時候，耶穌在這裡行走；後來使徒們也在這裡聚集。',
    dims: [
      { label: '深', value: `30 肘（${(30 * C).toFixed(1)} m）` },
      { label: '柱高', value: `25 肘（${(25 * C).toFixed(1)} m）` },
    ],
    src: '經文：約 10:23；徒 3:11、5:12；尺寸：約瑟夫《猶太戰記》5.5.2',
  },
  {
    id: 'teachers',
    name: '在教師中間的孩子',
    pos: [163, 0, 82],
    radius: 9,
    refs: ['路2:43', '路2:44', '路2:45', '路2:46', '路2:47', '路2:48', '路2:49'],
    confidence: 'text',
    note: '過了三天，馬利亞和約瑟在殿裡找到耶穌，他坐在教師中間，一面聽、一面問。他說：「豈不知我應當以我父的事為念嗎？」（具體在哪個廊下，經文沒有說。）',
    src: '經文：路 2:46–49；放在所羅門廊屬重建推測',
  },
  {
    id: 'pinnacle',
    name: '殿頂（東南角）',
    pos: [165, 0, 195],
    radius: 16,
    refs: ['太4:5', '太4:6'],
    confidence: 'infer',
    note: '傳統認為「殿頂」是皇家柱廊東端、俯瞰汲淪谷的東南角，牆頂離谷底很高。',
    src: '經文：太 4:5；位置是傳統說法',
  },
  {
    id: 'soreg',
    name: '矮欄與警告石碑',
    pos: [cx(250), 0, cz(-SOREG.half) - 1],
    radius: 14,
    refs: ['徒21:27', '徒21:28', '徒21:29'],
    confidence: 'arch',
    note: '外邦人只能走到這道矮欄。欄上立著希臘文和拉丁文的石碑：「外族人不得越過聖所四周的欄杆和圍牆；被抓到的，要為隨之而來的死負責。」1871 年和 1935 年各發現一塊。保羅就是被控帶外邦人進了殿。',
    dims: [
      { label: '矮欄', value: '10 掌（約 0.9 m）' },
      { label: '赫爾平台', value: m(10) },
    ],
    src: '約瑟夫《猶太戰記》5.5.2、《猶太古史》15.11.5；米多特 2:3；考古：Clermont-Ganneau 1871',
  },
  {
    id: 'women',
    name: '婦女院',
    pos: [cx(216), Y1, cz(10)],
    radius: 26,
    refs: ['路2:36', '路2:37', '路2:38'],
    confidence: 'arch',
    note: '以色列的男女都可以進來。四角是沒有屋頂的房間：拿細耳人、木柴、痲瘋得潔淨者、油和酒。女先知亞拿晝夜在殿裡禁食祈求，正是在這一帶遇見嬰孩耶穌。',
    dims: [
      { label: '院子', value: '135 × 135 肘' },
      { label: '四角房間', value: '各 40 肘見方' },
    ],
    src: '米多特 2:5；經文：路 2:36–38',
  },
  {
    id: 'treasury',
    name: '奉獻箱（十三個號筒）',
    pos: [cx(205), Y1, cz(-WC.half) + 6],
    radius: 11,
    refs: ['可12:41', '可12:42', '可12:43', '可12:44', '約8:20'],
    confidence: 'arch',
    note: '耶穌對銀庫坐著，看眾人投錢。有一個窮寡婦投了兩個小錢——她投的比眾人都多。米示拿說殿中有十三個口窄底寬、像號角的奉獻箱，各有用途。',
    dims: [{ label: '數量', value: '13 個' }],
    src: '經文：可 12:41–44；米示拿〈舍客勒〉6:5；箱子的形狀與位置屬重建推測',
  },
  {
    id: 'nicanor',
    name: '十五級台階與尼迦挪門',
    pos: [cx(140), Y2, 0],
    radius: 14,
    refs: ['路2:22', '路2:27', '路2:28', '徒3:2', '徒3:10'],
    confidence: 'arch',
    note: '從婦女院有十五級半圓台階上到尼迦挪門，利未人在台階上唱十五篇「上行之詩」。門扇是哥林多銅，亮得像金子。使徒行傳的「美門」是不是這道門，學者仍有爭議。',
    dims: [
      { label: '台階', value: '15 級，每級半肘' },
      { label: '門', value: '20 × 10 肘（米多特）' },
    ],
    src: '米多特 2:3、2:5；約瑟夫《猶太戰記》5.5.3',
  },
  {
    id: 'israel',
    name: '以色列人院與祭司院',
    pos: [cx(143), Y2, cz(30)],
    radius: 14,
    refs: ['路18:10', '路1:8', '路1:9', '路1:10'],
    confidence: 'arch',
    note: '以色列的男子站在這條 11 肘寬的地帶，看祭司在祭壇前獻祭。再往前只有祭司能進去。撒迦利亞進殿燒香的時候，眾百姓就在外面禱告。',
    dims: [
      { label: '內院', value: '187 × 135 肘' },
      { label: '以色列人院', value: '135 × 11 肘' },
    ],
    src: '米多特 2:6、5:1；經文：路 1:8–10、18:10',
  },
  {
    id: 'altar',
    name: '燔祭壇、洗濯盆與宰牲處',
    pos: [cx(ALTAR.x + 20), Y2, cz(-8)],
    radius: 16,
    refs: ['約2:19', '約2:20', '約2:21'],
    confidence: 'arch',
    note: '祭壇用伯哈基琳谷沒有被鐵器碰過的整塊石頭築成，一年刷兩次石灰（米多特 3:4）。底 32 肘見方：底座高 1 肘，只沿北面與西面整條，南、東各一肘；再升 5 肘、收 1 肘是祭司彈血走的圍台，壇身中間一道紅線分上下的血；上段 28 肘見方，四角各一肘的角，壇頂中間 24 肘是火的地方（3:1）。壇頂東邊是大柴堆、西南是燒香取炭的小柴堆、中間是灰堆（塔米德 2）；西南角上兩個銀碗盛奠酒與奠水（住棚 4:9），角下有兩個細孔讓血流到底座。南邊斜坡長 32 肘、寬 16 肘（3:3）。北邊是宰牲處：地上的環、短柱上的鉤子、大理石桌。殿和祭壇之間偏南是洗濯盆。形制據米示拿（傳統文獻）；石塊的樣子、坡面石條是重建推測。',
    dims: [
      { label: '祭壇底', value: m(32) },
      { label: '圍台（彈血處）', value: m(30) },
      { label: '壇頂', value: m(28) },
      { label: '火的地方', value: m(24) },
      { label: '高（含角）', value: m(10) },
      { label: '斜坡', value: `${m(32)} × ${m(16)}` },
    ],
    src: '米多特 3:1–5、5:2；塔米德 2:1–5；住棚 4:9；經文：出 20:25、約 2:19–21（希律修殿已 46 年）',
  },
  {
    id: 'sanctuary',
    name: '聖所正面（門廊）',
    pos: [cx(PRIEST_LINE), Y2, cz(-20)],
    radius: 18,
    refs: ['可13:1', '可13:2', '太24:1', '太24:2'],
    confidence: 'arch',
    note: '殿的正面 100 肘見方，門廊入口沒有門扇；裡面聖所的門口上方有一棵金葡萄樹，葡萄串像人那麼高，門前掛著巴比倫織的幔子。門徒說：「請看，這是何等的石頭！何等的殿宇！」',
    dims: [
      { label: '正面', value: '100 × 100 肘' },
      { label: '門廊入口', value: '40 × 20 肘（米多特）' },
      { label: '聖所門', value: '20 × 10 肘' },
    ],
    src: '米多特 3:7–8、4:1–7；約瑟夫《猶太戰記》5.5.4；剖面模式看得到聖所與至聖所',
  },
  {
    id: 'veil',
    name: '幔子（剖面）',
    pos: [cx(PRIEST_LINE), Y2, cz(20)],
    radius: 12,
    refs: ['太27:51'],
    confidence: 'arch',
    note: '聖所長 40 肘：金燈臺、陳設餅桌、香壇。至聖所 20 肘見方，第二聖殿時期裡面是空的，只有一塊「根基石」。兩者之間掛著兩層幔子，相隔一肘。按「剖面」看裡面。',
    dims: [
      { label: '聖所', value: '40 × 20 肘' },
      { label: '至聖所', value: '20 × 20 肘' },
    ],
    src: '米多特 4:1、4:7；米示拿〈約瑪〉5:1–2；經文：太 27:51',
  },
]

/** 地點目錄（傳送點：位置＋看向哪裡） */
export const PLACES: { id: string; name: string; at: [number, number, number]; look: [number, number, number] }[] = [
  { id: 'street', name: '下城街道（起點）', at: SPAWN, look: [-23, -10, 240] },
  { id: 'stairs', name: '南側台階', at: [-22, -19, 270], look: [-24, -6, 215] },
  { id: 'gentiles', name: '外邦人院・皇家柱廊', at: [-12, 0, 146], look: [25, 8, 200] },
  { id: 'market', name: '兌換銀錢與賣鴿子', at: [40, 0, 140], look: [45, 1, 170] },
  { id: 'solomon', name: '所羅門廊', at: [138, 0, 66], look: [160, 3, 84] },
  { id: 'women', name: '婦女院・奉獻箱', at: [cx(222), Y1, cz(-18)], look: [cx(203), Y1 + 1, cz(-WC.half) + 5] },
  { id: 'nicanor', name: '尼迦挪門', at: [cx(182), Y1, cz(10)], look: [cx(149), Y1 + 6, 0] },
  { id: 'facade', name: '聖所正面', at: [cx(262), Y1, cz(6)], look: [cx(73), Y4 + 26, 0] },
  { id: 'israel', name: '以色列人院', at: [cx(PRIEST_LINE) + 2.2, Y2, cz(-17)], look: [cx(73), Y4 + 9, cz(-2)] },
  { id: 'womensteps', name: '婦女院台階', at: [cx(AZ.e) + 24, Y1, cz(-14)], look: [cx(AZ.e), Y2 + 4, 0] },
  { id: 'stoa', name: '皇家柱廊內部', at: [8, 0, 203], look: [60, 7, 199] },
  { id: 'animals', name: '牲畜圍欄', at: [96, 0, 147.5], look: [98, 0.5, 157] },
]
