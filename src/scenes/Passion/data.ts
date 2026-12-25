/**
 * 最後一週路線（I-4；第 11 章「最後的一週」）的配置資料。單位：公尺；x 向東、z 向南、y 向上。
 *
 * 路線（距離經過壓縮，說明卡會註明）：
 *   上城的上房（樓上大廳）→ 大祭司的院子 → 東邊的城門 → 古台階路下到汲淪溪 → 過橋 → 橄欖山腳的客西馬尼（橄欖樹、油醡洞）
 *   → 回城，經上城大街、希律王宮（彼拉多的衙門）→ 西邊的城門 → 城外採石場邊的各各他 → 園中鑿在磐石裡的新墳墓。
 * 實際上：上房（傳統在錫安山）到客西馬尼約 1.5 公里；客西馬尼到各各他約 1.5 公里。這裡壓縮成約 550 m 的一條路。
 * 聖殿山在北邊遠處（只做遠景）；尺寸照實際比例縮小約一半。
 *
 * 時間跟著故事走：城內與城東是逾越節的夜（滿月、燈、火把）；出了西邊的城門是七日的頭一日清早（可 16:2）。
 *
 * 資料來源：
 * - 以色列博物館「第二聖殿末期耶路撒冷模型」（Holyland Model，Avi-Yonah 1966，Tsafrir 修訂）：城牆、上城、希律王宮三座塔、聖殿山
 * - 錫安山「雞鳴堂」（St. Peter in Gallicantu）旁的古台階路：第二聖殿時期鋪的石階，從上城下到汲淪谷／西羅亞（考古；耶穌走過是傳統）
 * - 客西馬尼洞（Grotto of Gethsemane）：洞裡有油醡的痕跡；「客西馬尼」意為「油醡」（考古＋語源）
 * - 聖墓教堂一帶：一世紀是城外廢棄的採石場，有鑿在岩石裡的猶太墳墓（kokhim）（考古：Corbo、Broshi 的發掘）
 * - 滾石封口的墓：耶路撒冷附近有四座一世紀的圓形滾石墓（如「希律家族墓」）（考古）
 * - 押沙龍柱：汲淪谷東岸一世紀的墓碑建築（考古；名稱是後來的傳說）
 */
export type Confidence = 'text' | 'arch' | 'infer'
export const CONFIDENCE_LABEL: Record<Confidence, string> = { text: '經文明載', arch: '考古文獻', infer: '重建推測' }

/** 上城台地的地面高度 */
export const YW = 24
/** 客西馬尼的台地 */
export const YG = 6
/** 城西採石場的谷底（園子） */
export const YQ = 20
/** 街道鋪石的頂面 */
export const PAVE = 0.05

/** 上城大街（東西向）：z ∈ [STREET.z0, STREET.z1] */
export const STREET = { x0: -204, x1: -68, z0: -13, z1: -7, zc: -10 }
/** 城牆：東牆中心 x、西牆中心 x、南牆中心 z；厚 3 m，高 9 m；城門開口 z ∈ [-12.5, -7.5] */
export const WALL = { east: -68, west: -205, south: 51, north: -130, t: 3, h: 9, gate0: -12.5, gate1: -7.5, gateH: 5.2 }

/** 古台階路：從東城門外（x0，頂端 = YW）往東下到汲淪谷的西坡（x1） */
export const STEPS = { x0: -66.5, x1: -14, z0: -12.2, z1: -7.8, n: 132 }
/** 汲淪谷西坡：x 從 -4（谷底，y = 0）到 STEPS.x0（y = YW）是一個斜坡 */
export const bankY = (x: number) => (YW * (-4 - x)) / (-4 - STEPS.x0)
/** 古台階路踏面前緣連線的高度 */
export const stepLine = (x: number) => bankY(x)

/** 汲淪溪上的石橋 */
export const BRIDGE = { x0: -6.5, x1: 6.5, z0: -12, z1: -8, top: 1.2 }

/** 上房：兩層的房子，下層是封閉的儲藏室；樓上大廳（可 14:15） */
export const HOUSE = { x0: -120, x1: -102, z0: -31, z1: -17, wallT: 0.5, h1: 3.4, h2: 3.3 }
export const Y1 = YW + HOUSE.h1 // 樓上大廳的地面
/** 外梯：沿前牆（z = HOUSE.z1）外面，從東端（x = 底）往西上到樓上的平台 */
export const USTAIR = { xBot: -100.4, xTop: -106.1, z0: -17, z1: -15.8, n: 17, landX0: -109.2 }
export const UDOOR = { x0: -108.6, x1: -107.4 }
/** 樓上的 U 形矮桌（中心）、桌高、臥榻高 */
export const TABLE = { cx: -111, cz: -25.6, top: 0.62, couch: 0.42 }

/** 大祭司的院子（街南） */
export const CAIAPHAS = { x0: -101, x1: -79, z0: -7, z1: 14, gx: -90, fire: [-90, 4] as [number, number] }

/** 希律王宮（彼拉多的衙門）：街北，靠西牆；前面是鋪石的廣場與審判台（約 19:13） */
export const PALACE = { x0: -200, x1: -150, z0: -70, z1: -22, plaza: { x0: -186, x1: -160, z0: -22, z1: -13 } }
export const BEMA = { x0: -185, x1: -178, z0: -21.5, z1: -18, h: 1.2 }

/** 客西馬尼：石牆圍著的橄欖園，門朝西（對著橋） */
export const GARDEN = { x0: 30, x1: 80, z0: -40, z1: 18, gate0: -12, gate1: -8 }
/** 油醡洞：在園子東邊的岩塊裡，洞口朝西 */
export const CAVE = { x0: 80, x1: 95, z0: -32, z1: -12, top: YG + 5.2, void: { x0: 80, x1: 90, z0: -26, z1: -18, h: 2.8 } }
/** 耶穌禱告的大石頭（路 22:41「約有扔一塊石頭那麼遠」） */
export const ROCK = { x: 63, z: -29 }

/** 押沙龍柱（汲淪谷東岸） */
export const ABSALOM = { x: 15, z: -46, base: 6.4 }

/** 各各他：採石場裡留下的一塊岩丘 */
export const GOLGOTHA = { x: -231, z: -28, r: 11, h: 8.5 }
/** 鑿墓的岩壁（東面是崖面），墓口朝東 */
export const CLIFF = { x0: -270, x1: -252, z0: -40, z1: 16, top: YQ + 7.5 }
/** 墓前的小院（鑿進崖面）、墓門、墓室 */
export const TOMB = {
  court: { x0: -255, x1: -252, z0: -15, z1: -5 },
  door: { x0: -256, x1: -255, z0: -10.5, z1: -9.5, h: 1.75 },
  room: { x0: -259.6, x1: -256, z0: -12, z1: -8, h: 2.25 },
  /** 滾石：圓盤（半徑、厚），已經滾到門的南邊 */
  stone: { r: 1.0, t: 0.42, z: -7.6 },
}
/** 園子 */
export const TGARDEN = { x0: -252, x1: -236, z0: -24, z1: 14 }

/** 出生點：上房門前的街上 */
export const SPAWN: [number, number, number] = [-104, YW + PAVE, -10.5]

/** 可走範圍外圍的看不見的牆 */
export const BOUNDS = { kidron: { x0: -66.5, x1: 96, z0: -62, z1: 48 }, west: { x0: -273, x1: -206.5, z0: -62, z1: 40 } }

/** 月亮（逾越節在尼散月十四日，正是滿月）與清晨的太陽 */
export const MOON_DIR: [number, number, number] = [0.42, 0.58, 0.7]
export const SUN_DIR: [number, number, number] = [0.955, 0.13, -0.26]

export interface Poi {
  id: string
  name: string
  pos: [number, number, number]
  radius: number
  /** getVerses() 的經文出處（和合本），例如 '可 14:12-16' */
  refs: string[]
  confidence: Confidence
  note: string
  dims?: { label: string; value: string }[]
  src: string
}

const COMPRESS = '這條路的距離經過壓縮：'

export const POIS: Poi[] = [
  {
    id: 'upper',
    name: '上房：樓上擺設整齊的大廳',
    pos: [-111, Y1, -24],
    radius: 7.5,
    refs: ['可 14:12-16', '路 22:7-13'],
    confidence: 'text',
    note: '除酵節的第一天，門徒照耶穌的吩咐跟著拿水瓶的人進城，那家的主人給他們「擺設整齊、預備好了的一間大樓」（可 14:15）。房子在哪裡經文沒有說；四世紀以來的傳統把它放在錫安山（上城的西南角），今天的「最後晚餐廳」是十字軍時期的建築。這裡照上城富人家的樣式：石灰抹牆、外梯上樓。',
    dims: [
      { label: '大廳', value: '約 17 × 13 m（推測）' },
      { label: '位置', value: '上城（傳統）' },
    ],
    src: '經文；上城大宅的形式參考「燒毀之屋」與希律區（Herodian Quarter）發掘；位置屬傳統',
  },
  {
    id: 'supper',
    name: '逾越節的筵席',
    pos: [TABLE.cx, Y1, TABLE.cz],
    radius: 4.2,
    refs: ['可 14:17-18', '可 14:22-25', '約 13:23'],
    confidence: 'arch',
    note: '「坐席」原文是「斜靠著」：一世紀的筵席照希臘羅馬的習慣，客人斜靠在 U 形矮桌三面的臥榻上，左肘撐著、右手取食，所以約翰「側身挨近耶穌的胸膛」（約 13:23，和合本作「靠著耶穌的懷裡」）。桌上有無酵餅、杯、苦菜；經文沒有提到羔羊，這裡不擺。為了讓人物坐得穩，這裡畫成坐著。',
    dims: [
      { label: '桌高', value: '0.62 m' },
      { label: '臥榻', value: '0.42 m' },
    ],
    src: '經文；三面臥榻（triclinium）的形式見龐貝、上城發掘的宴會廳；人數與座位屬推測',
  },
  {
    id: 'footwash',
    name: '洗腳的盆與手巾',
    pos: [-106, Y1, -19.4],
    radius: 2.4,
    refs: ['約 13:4-5', '約 13:14-15'],
    confidence: 'text',
    note: '耶穌離席，脫了衣服，拿一條手巾束腰，把水倒在盆裡，就洗門徒的腳。洗腳通常是僕人的工作。盆與水罐的形制照一世紀的陶器與石器（石器不沾不潔，上城的房子裡常見）。',
    src: '經文；石器與陶器形制參考上城發掘',
  },
  {
    id: 'judas',
    name: '「那時候是夜間了」',
    pos: [-103, YW, -15],
    radius: 4,
    refs: ['約 13:27-30'],
    confidence: 'text',
    note: '猶大受了那點餅，立刻就出去；那時候是夜間了。走下外梯、往東走進夜色裡的那個人，就是在表現這一節。',
    src: '經文；人物動線屬推測',
  },
  {
    id: 'caiaphas',
    name: '大祭司的院子：炭火與雞叫',
    pos: [CAIAPHAS.fire[0], YW, CAIAPHAS.fire[1]],
    radius: 7,
    refs: ['可 14:53-54', '約 18:18', '可 14:66-72'],
    confidence: 'text',
    note: '彼得遠遠地跟著，進了大祭司的院子，和差役一同坐著烤火。院子裡的使女三次認出他，他三次不認；雞叫了第二遍，彼得想起耶穌的話就哭了。院子的位置經文沒有說：一說在上城（今亞美尼亞區），一說在錫安山東坡的雞鳴堂。這裡把它放在上房附近，屬推測。',
    src: '經文；位置屬推測（兩種傳統）',
  },
  {
    id: 'egate',
    name: '城門：往汲淪溪去',
    pos: [WALL.east, YW, STREET.zc],
    radius: 6,
    refs: ['可 14:26', '約 18:1'],
    confidence: 'infer',
    note: COMPRESS + '實際的路要從上城往南、經西羅亞附近的城門出城，再沿汲淪谷往北走大約 1.5 公里。這裡把城門放在上城的東邊，出了門就是往下的石階。',
    dims: [
      { label: '城牆', value: '厚 3 m、高 9 m（推測）' },
    ],
    src: '城牆走向參考 Holyland Model；城門位置屬推測（距離壓縮）',
  },
  {
    id: 'steps',
    name: '古台階路',
    pos: [-40, bankY(-40), STREET.zc],
    radius: 9,
    refs: ['可 14:26', '路 22:39'],
    confidence: 'arch',
    note: '錫安山東坡的雞鳴堂旁邊，保留了一段第二聖殿時期鋪的石階路，從上城一級一級下到汲淪谷。耶穌在逾越節的晚上「照常往橄欖山去」，很可能走過這樣的路；那一段石階本身，傳統上就說是祂走過的。踏面寬、級高低，是給人和牲口一起走的。',
    dims: [
      { label: '級數', value: `${STEPS.n} 級` },
      { label: '級高', value: '約 18 cm' },
    ],
    src: '雞鳴堂旁的古台階（考古）；耶穌走過屬傳統',
  },
  {
    id: 'kidron',
    name: '汲淪溪',
    pos: [0, 0.5, STREET.zc],
    radius: 9,
    refs: ['約 18:1', '撒下 15:23'],
    confidence: 'text',
    note: '耶穌和門徒「過了汲淪溪」。汲淪是冬天才有水的溪谷，春天的逾越節還有一點細流。一千年前大衛逃避押沙龍時，也是哭著過這條溪上橄欖山（撒下 15:23、30）。那天晚上是尼散月十四日，月亮正圓。',
    src: '經文；溪谷地形參考今日汲淪谷',
  },
  {
    id: 'absalom',
    name: '押沙龍柱',
    pos: [ABSALOM.x, 3, ABSALOM.z],
    radius: 9,
    refs: ['撒下 18:18'],
    confidence: 'arch',
    note: '汲淪谷東岸這座方座圓頂、頂上像漏斗的墓碑建築，是主後一世紀的作品；中世紀的人把它當作撒下 18:18 押沙龍為自己立的石柱，名字就這樣傳下來。耶穌的時代它很可能剛蓋好不久。',
    dims: [{ label: '高', value: '約 20 m' }],
    src: '考古；名稱屬後世傳說',
  },
  {
    id: 'gethsemane',
    name: '客西馬尼',
    pos: [45, YG, -10],
    radius: 10,
    refs: ['可 14:32-34', '約 18:1-2'],
    confidence: 'text',
    note: '「客西馬尼」是亞蘭文「油醡」的意思：橄欖山腳的橄欖園，園裡有榨油的地方。約翰說那裡是一個園子，耶穌常和門徒在那裡聚集，所以猶大知道地方。石牆、門的位置屬推測。',
    dims: [{ label: '園子', value: '約 50 × 58 m（推測）' }],
    src: '經文；名稱語源；圍牆屬推測',
  },
  {
    id: 'olives',
    name: '老橄欖樹',
    pos: [55, YG, 4],
    radius: 8,
    refs: ['路 22:39', '可 11:1'],
    confidence: 'arch',
    note: '今天客西馬尼園裡的八棵老橄欖樹，2012 年的研究測得樹幹大約是 12 世紀的，根可能更老。約瑟夫說主後 70 年羅馬軍圍城時把城外的樹都砍光了，所以耶穌那時的樹大概沒有留下來；這裡的樹照老橄欖樹的樣子：粗短、扭轉、裂成好幾股。',
    src: 'Bernabei 等 2012（樹齡）；約瑟夫《猶太戰記》6.1.1',
  },
  {
    id: 'oilpress',
    name: '油醡洞',
    pos: [84, YG, -22],
    radius: 6.5,
    refs: ['可 14:32', '路 22:45-46'],
    confidence: 'arch',
    note: '園子旁的「客西馬尼洞」裡有古代油醡的痕跡：秋天收橄欖，先在圓石槽裡用立著的石輪壓碎，再把果泥裝進草編的籃子，用一根長木梁壓出油；梁的一頭插進岩壁，另一頭吊著石塊。春天的逾越節不是榨油的季節，洞裡空著；傳統說門徒那晚就睡在這裡附近。',
    dims: [
      { label: '石槽', value: '直徑約 2 m' },
      { label: '壓梁', value: '約 6 m' },
    ],
    src: '客西馬尼洞（考古，Corbo 1956）；梁式油醡形制見各地發掘',
  },
  {
    id: 'pray',
    name: '禱告的地方',
    pos: [ROCK.x, YG, ROCK.z],
    radius: 6,
    refs: ['路 22:41-44', '可 14:35-36'],
    confidence: 'text',
    note: '耶穌離開門徒「約有扔一塊石頭那麼遠」（大約三十公尺），跪下禱告：「父啊，你若願意，就把這杯撤去；然而，不要成就我的意思，只要成就你的意思。」今日萬國堂裡圍著的那塊岩石是傳統的地點。',
    src: '經文；岩石位置屬傳統',
  },
  {
    id: 'sleep',
    name: '睡著的門徒',
    pos: [47, YG, -19],
    radius: 5,
    refs: ['可 14:37-41'],
    confidence: 'text',
    note: '耶穌帶著彼得、雅各、約翰往前走一點，叫他們「儆醒」。祂回來三次，三次看見他們睡著了，「因為他們的眼睛甚是困倦」。',
    src: '經文',
  },
  {
    id: 'torches',
    name: '燈籠、火把、兵器',
    pos: [18, 1, STREET.zc],
    radius: 9,
    refs: ['約 18:2-3', '可 14:43-46'],
    confidence: 'text',
    note: '猶大領著一隊兵和祭司長、法利賽人的差役，拿著燈籠、火把、兵器來到園子。雖然是滿月，橄欖樹下仍然很暗。這一隊人在城門、石階與園門之間來回走，畫面只用火光表現，不演出捉拿。',
    src: '經文；人數與動線屬推測',
  },
  {
    id: 'temple',
    name: '遠處的聖殿',
    pos: [40, YG, -36],
    radius: 9,
    refs: ['可 13:1-2', '約 2:20'],
    confidence: 'arch',
    note: '從橄欖山腳往西北看，就是希律重修的聖殿：聖殿山的平台、皇家柱廊與高高的聖所正面。前幾天門徒才指著說「何等的石頭！何等的殿宇！」耶穌說將來沒有一塊石頭留在石頭上。這裡的聖殿只是遠景，大小約為實際的一半；走進去請到「自由探索・希律聖殿」。',
    src: 'Holyland Model；約瑟夫《猶太古史》15.11',
  },
  {
    id: 'palace',
    name: '希律王宮與鋪華石處',
    pos: [(BEMA.x0 + BEMA.x1) / 2, YW, -16],
    radius: 9,
    refs: ['可 15:15-16', '約 19:13'],
    confidence: 'arch',
    note: '巡撫彼拉多逾越節時從該撒利亞上耶路撒冷，很可能住在上城西邊的希律王宮（腓羅與約瑟夫都說羅馬巡撫在那裡審案）。約翰說他在「鋪華石處」坐堂。王宮北邊的三座高塔（希皮庫斯、法撒勒、米利暗）在主後 70 年被留下；今天雅法門旁「大衛塔」的底座就是其中一座。',
    dims: [{ label: '高塔', value: '約 30–40 m（這裡縮小）' }],
    src: '約瑟夫《猶太戰記》5.4.3–4；腓羅《使節記》299；衙門位置有爭議（另一說在安東尼亞樓）',
  },
  {
    id: 'wgate',
    name: '城門外',
    pos: [WALL.west - 4, YW, STREET.zc],
    radius: 6,
    refs: ['約 19:16-17', '約 19:20', '來 13:12'],
    confidence: 'text',
    note: '耶穌背著自己的十字架出來，到了「髑髏地」；那地方「與城相近」，在城門外（來 13:12）。' + COMPRESS + '從客西馬尼回城再到這裡實際約 1.5 公里。出了這個門，時間跳到七日的頭一日清早。',
    src: '經文；第二道城牆與「園門」（Gennath）的位置參考約瑟夫《猶太戰記》5.4.2，屬推測',
  },
  {
    id: 'golgotha',
    name: '各各他（髑髏地）',
    pos: [GOLGOTHA.x + 9, YQ, GOLGOTHA.z + 12],
    radius: 10,
    refs: ['約 19:17-18', '可 15:25', '路 23:44-46'],
    confidence: 'arch',
    note: '「各各他」翻出來是「髑髏地」。聖墓教堂底下的發掘顯示，一世紀那裡是城外一個廢棄的採石場：好的石頭被鑿走，留下一塊有裂縫、不值得開採的岩丘。十字架的樣子、數目以外的細節經文沒有說；這裡只在清晨畫三根空的木架，用剪影表現，不畫受刑的場面。',
    dims: [{ label: '岩丘', value: '高約 8.5 m（推測；今日殘存約 5 m）' }],
    src: 'Corbo《聖墓教堂》1981–82；Gibson & Taylor 1994；形式屬推測',
  },
  {
    id: 'watch',
    name: '婦女們在遠處觀看',
    pos: [-218, YW - 1, 2],
    radius: 6,
    refs: ['可 15:40-41', '路 23:49'],
    confidence: 'text',
    note: '還有些婦女遠遠地觀看：抹大拉的馬利亞、小雅各和約西的母親馬利亞、並撒羅米。耶穌斷氣以後，她們看著安放祂身體的墳墓，就回去預備香料（路 23:55–56）。',
    src: '經文',
  },
  {
    id: 'garden',
    name: '園子裡的新墳墓',
    pos: [-244, YQ, -2],
    radius: 9,
    refs: ['約 19:41-42', '路 23:53'],
    confidence: 'text',
    note: '在耶穌釘十字架的地方有一個園子，園子裡有一座從來沒有葬過人的新墳墓；因為是猶太人的預備日，墳墓又近，就把耶穌安放在那裡。',
    src: '經文；園子的植物與圍牆屬推測',
  },
  {
    id: 'tomb',
    name: '鑿在磐石裡的墳墓與滾石',
    pos: [-253.5, YQ, -10],
    radius: 4.5,
    refs: ['可 15:46', '太 27:59-60', '可 16:3-4'],
    confidence: 'arch',
    note: '亞利馬太人約瑟把耶穌的身體用細麻布裹好，安放在磐石中鑿出來的墳墓裡，又輥過一塊石頭來擋住墓門。耶路撒冷附近有四座一世紀的圓形滾石墓（例如希律家族墓），不過大多數的墓是用方形石塞封口。墓門很低（約 1 m，要「低頭往裡看」，約 20:5）；為了讓角色走得進去，這裡把門做到 1.75 m。',
    dims: [
      { label: '滾石', value: '直徑 2 m、厚 0.42 m' },
      { label: '墓室', value: '3.6 × 4 m、高 2.25 m（推測）' },
    ],
    src: '經文；滾石墓見 Kloner 1999「Did a Rolling Stone Close Jesus’ Tomb?」；墓室形制屬推測',
  },
  {
    id: 'empty',
    name: '空墳墓',
    pos: [-257.8, YQ, -10],
    radius: 2.6,
    refs: ['可 16:2-6', '約 20:5-7', '路 24:5-6'],
    confidence: 'text',
    note: '七日的頭一日清早，出太陽的時候，婦女們帶著香料來到墳墓，看見石頭已經輥開了。墓裡只有細麻布放著，裹頭巾沒有和細麻布放在一處，是另在一處捲著。「不在這裡，已經復活了。」墓口朝東是這裡的安排（推測），讓清晨的陽光可以照進來。',
    src: '經文；擺設屬推測',
  },
]

export const PLACES: { id: string; name: string; at: [number, number, number]; look: [number, number, number] }[] = [
  { id: 'street', name: '上城大街（起點）', at: SPAWN, look: [-110, Y1 + 2, -24] },
  { id: 'upper', name: '上房（樓上大廳）', at: [-106.5, Y1, -20.2], look: [-112, Y1 + 0.6, -26] },
  { id: 'caiaphas', name: '大祭司的院子', at: [-90, YW, -3], look: [-90, YW + 1, 6] },
  { id: 'egate', name: '東城門', at: [-80, YW + PAVE, -10], look: [-60, YW - 3, -10] },
  { id: 'steps', name: '古台階路', at: [-64, YW - 1, -10], look: [-10, 2, -10] },
  { id: 'kidron', name: '汲淪溪的橋', at: [-9, 1.6, -11], look: [40, 5, -10] },
  { id: 'gethsemane', name: '客西馬尼', at: [33, YG, -10], look: [55, YG + 1, -20] },
  { id: 'pray', name: '禱告的大石頭', at: [ROCK.x - 3, YG, ROCK.z + 5], look: [ROCK.x, YG + 0.6, ROCK.z] },
  { id: 'oilpress', name: '油醡洞', at: [77, YG, -22], look: [88, YG + 1, -22] },
  { id: 'temple', name: '從客西馬尼看聖殿', at: [36, YG, -36], look: [-120, 40, -420] },
  { id: 'palace', name: '希律王宮', at: [-172, YW + PAVE, -10], look: [-175, YW + 6, -30] },
  { id: 'wgate', name: '西城門（往各各他）', at: [-196, YW + PAVE, -10], look: [-230, YW, -15] },
  { id: 'golgotha', name: '各各他', at: [-218, YW - 2, 2], look: [GOLGOTHA.x, YQ + 8, GOLGOTHA.z] },
  { id: 'garden', name: '園子', at: [-240, YQ, 6], look: [-253, YQ + 1, -10] },
  { id: 'tomb', name: '空墳墓', at: [-251.2, YQ, -10.5], look: [-260, YQ + 0.5, -10] },
  { id: 'dawn', name: '從墓口看日出', at: [-256.6, YQ, -10], look: [-200, YQ + 6, -25] },
]
