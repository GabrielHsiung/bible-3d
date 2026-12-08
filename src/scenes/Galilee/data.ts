/**
 * 加利利（I-1～I-3；第 10 章「加利利的春天」）的配置資料。單位：公尺；x 向東、z 向南、y 向上。
 *
 * 迦百農在加利利海北岸：湖在南邊（z > 岸線），村子在北邊的湖邊台地（平坦，y = VY）。
 * 拿撒勒實際在西南約 30 公里外的山區；為了可以走到，這裡把它「壓縮」放在迦百農西北的山丘上（說明卡會註明）。
 *
 * 資料來源與可信度（每個重點的 src 欄另有說明）：
 * - 迦百農的玄武岩房屋群、共用院子、蘆葦泥土平屋頂：義大利方濟會 Corbo、Loffreda 1968–1986 發掘（考古）
 * - 「彼得的家」：五世紀八角教堂底下的一世紀房屋（Insula Sacra），一世紀後期起有特別使用的痕跡（考古；是否彼得的家屬傳統）
 * - 會堂：今日可見的是四至五世紀的白色石灰岩會堂，底下有更早的玄武岩地基與鋪石（多數學者認為屬一世紀；推測）
 * - 抹大拉一世紀會堂（2009 發掘）：沿牆的石凳、柱子、刻有七枝燈臺的「抹大拉石」（考古）
 * - 加利利海之船（Ginosar boat，1986）：長約 8.2 m、寬約 2.3 m、深約 1.2 m，主前一世紀到主後一世紀（考古）
 *   https://en.wikipedia.org/wiki/Sea_of_Galilee_Boat
 * - 拿撒勒：一世紀是小農村，有洞穴式房屋、梯田、葡萄酒醡、橄欖油醡（考古；Nazareth Village 農場的發掘）
 * - 圖集：3D 聖經世界第 7 部「耶穌的世界」7.10–7.14；聖經時代的日常生活「漁網、船與捕魚」「工匠」「會堂」
 */
export type Confidence = 'text' | 'arch' | 'infer'
export const CONFIDENCE_LABEL: Record<Confidence, string> = { text: '經文明載', arch: '考古文獻', infer: '重建推測' }

/** 湖面高度 */
export const WATER_Y = 0
/** 村子台地的地面高度 */
export const VY = 2
/** 台地南緣（往南是沙灘斜坡） */
export const PLAIN_Z = -14
/** 岸線（水面與陸地的交界） */
export const shoreZ = (x: number) => 2 + 3 * Math.sin(x / 70)
/** 淺水邊界：水深約 0.7 m 的地方有看不見的牆，不能往湖裡走 */
export const WADE_Z = 15

/* ---------------- 迦百農的街區 ---------------- */
/** 房屋：一般高 2.7 m，屋頂（梁＋蘆葦＋泥土）厚 0.28 m */
export const WALL_H = 2.7
export const ROOF_T = 0.28
export const ROOF_Y = VY + WALL_H + ROOF_T
export const WALL_T = 0.6
/** 外梯：每級 0.25 m 高、0.32 m 深、0.95 m 寬 */
export const STEP_RISE = ROOF_Y - VY
export const STEP_N = 12
export const STEP_TREAD = 0.36

export interface Insula {
  id: string
  x0: number
  x1: number
  z0: number
  z1: number
  /** 臨街大門在哪一面 */
  door: 'n' | 's' | 'e' | 'w'
  /** 房間排在哪幾面（其餘是院牆） */
  rooms: ('n' | 's' | 'e' | 'w')[]
  seed: number
}

/** 南北主街 x ∈ [-4, 4]；東西大街 z ∈ [-75, -70]；小巷 z ∈ [-50, -47]、x ∈ ±[31, 34]、±[59, 62] */
export const INSULAE: Insula[] = [
  // 南排（臨湖）
  { id: 'w1a', x0: -30, x1: -5, z0: -46, z1: -19, door: 's', rooms: ['n', 'w', 'e'], seed: 1 },
  { id: 'w2a', x0: -58, x1: -34, z0: -46, z1: -19, door: 's', rooms: ['n', 'w'], seed: 2 },
  { id: 'w3a', x0: -86, x1: -62, z0: -46, z1: -21, door: 'e', rooms: ['n', 's', 'w'], seed: 3 },
  // 彼得的家（Insula Sacra）在 e1a，單獨處理
  { id: 'e2a', x0: 34, x1: 58, z0: -46, z1: -19, door: 's', rooms: ['n', 'e'], seed: 5 },
  { id: 'e3a', x0: 62, x1: 86, z0: -46, z1: -22, door: 'w', rooms: ['n', 'e', 's'], seed: 6 },
  // 中排
  { id: 'w1b', x0: -30, x1: -5, z0: -69, z1: -51, door: 'e', rooms: ['n', 'w'], seed: 7 },
  { id: 'w2b', x0: -58, x1: -34, z0: -69, z1: -51, door: 's', rooms: ['n', 'e', 'w'], seed: 8 },
  { id: 'w3b', x0: -86, x1: -62, z0: -69, z1: -51, door: 'n', rooms: ['s', 'w'], seed: 9 },
  { id: 'e1b', x0: 5, x1: 30, z0: -69, z1: -51, door: 'w', rooms: ['n', 'e', 's'], seed: 10 },
  { id: 'e2b', x0: 35, x1: 58, z0: -69, z1: -51, door: 's', rooms: ['n', 'w'], seed: 11 },
  { id: 'e3b', x0: 63, x1: 86, z0: -69, z1: -51, door: 'w', rooms: ['n', 'e'], seed: 12 },
  // 北排
  { id: 'w2c', x0: -58, x1: -34, z0: -100, z1: -77, door: 's', rooms: ['n', 'w', 'e'], seed: 13 },
  { id: 'w3c', x0: -86, x1: -62, z0: -98, z1: -77, door: 'e', rooms: ['n', 'w'], seed: 14 },
  { id: 'e1c', x0: 5, x1: 30, z0: -100, z1: -77, door: 'w', rooms: ['n', 'e'], seed: 15 },
  { id: 'e3c', x0: 63, x1: 86, z0: -98, z1: -77, door: 's', rooms: ['n', 'e', 'w'], seed: 16 },
]

/** 彼得的家：院落式，東南角是大房間（可 2:1–4 拆了房頂的那一間） */
export const PETER = { x0: 6, x1: 31, z0: -46, z1: -19 }
/** 大房間（內部）與屋頂上的洞 */
export const PETER_ROOM = { x0: 23.4, x1: 30.4, z0: -27, z1: -19.6 }
export const ROOF_HOLE = { x0: 24.2, x1: 26.0, z0: -24.6, z1: -22.6 }

/** 會堂（一世紀的玄武岩地基；上部牆身以石灰抹白、石灰岩柱，屬推測）：大門朝南 */
export const SYN = { x0: -29, x1: -5, z0: -112, z1: -92, podium: 0.75, h: 7.2 }
/** 會堂前的廣場 */
export const PLAZA = { x0: -30, x1: 4, z0: -90, z1: -76 }

/** 磨坊廣場（驢拉的沙漏形玄武岩磨） */
export const MILL = { x: 46, z: -88 }
/** 稅關（可 2:14）：東邊沿湖大路進村的地方 */
export const TAX = { x: 96, z: -12 }
/** 魚市 */
export const FISH = { x0: -32, x1: -8, z0: -12, z1: -6 }
/** 碼頭（石砌岸）與兩道防波堤 */
export const QUAY = { x0: -96, x1: 74, z0: -5.5, top: 0.95 }
export const JETTIES: { x: number; w: number; len: number; hook: number }[] = [
  { x: -52, w: 4, len: 30, hook: 18 },
  { x: 44, w: 4, len: 26, hook: -14 },
]
/** 拖上岸的船（可以走上去）：x、船頭朝向（往湖） */
export const BEACHED: { x: number; z: number; yaw: number; id: string }[] = [
  { x: 104, z: -1.5, yaw: 0.12, id: 'zebedee' },
  { x: 116, z: -0.5, yaw: -0.08, id: 'b2' },
]
/** 船的尺寸（加利利海之船，Ginosar boat） */
export const BOAT = { L: 8.2, B: 2.3, D: 1.25 }

/* ---------------- 拿撒勒（壓縮距離的小區） ---------------- */
export const NZ = { x: -250, z: -250, r: 38, y: 40 }
/** 北側的石灰岩崖：洞穴式房屋鑿在裡面 */
export const RIDGE = { x0: NZ.x - 34, x1: NZ.x + 30, z0: NZ.z - 40, z1: NZ.z - 26, top: NZ.y + 7 }
/** 南坡的梯田：每階 1 m 高、6 m 深 */
export const TERR = { x0: NZ.x - 22, x1: NZ.x + 22, z0: NZ.z + NZ.r - 2, n: 6, d: 6, rise: 1 }
/** 拿撒勒的小會堂（路 4:16） */
export const NSYN = { x0: NZ.x + 6, x1: NZ.x + 18, z0: NZ.z - 20, z1: NZ.z - 11 }

/** 進場點：碼頭上，面向北看村子 */
export const SPAWN: [number, number, number] = [0, QUAY.top, -3]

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

export const POIS: Poi[] = [
  {
    id: 'peter',
    name: '彼得的家',
    pos: [18, VY, -22],
    radius: 9,
    refs: ['可1:29', '可1:30', '可1:31', '可1:32', '可1:33', '可1:34'],
    confidence: 'arch',
    note: '會堂南邊約 30 公尺，一群圍著院子的玄武岩房屋。其中一間大房間在一世紀後期起被特別使用：地面多次重鋪石灰，牆上有塗寫，四世紀圍起來成為「家庭教會」，五世紀在其上蓋了八角形教堂。是否就是彼得的家，屬早期傳統。黃昏時，合城的人聚在門前。',
    dims: [
      { label: '大房間', value: '約 7 × 6 m' },
      { label: '牆', value: '玄武岩亂石、泥土勾縫' },
    ],
    src: 'Corbo、Loffreda 發掘報告；八角教堂遺址；是否為彼得的家屬傳統',
  },
  {
    id: 'roof',
    name: '拆了房頂',
    pos: [25, ROOF_Y, -23.6],
    radius: 4.5,
    refs: ['可2:1', '可2:2', '可2:3', '可2:4', '可2:5', '可2:11', '可2:12'],
    confidence: 'infer',
    note: '迦百農的屋頂是木梁上鋪蘆葦和樹枝，再抹一層泥土（玄武岩牆撐不起石造拱頂）。四個人從外梯上到房頂，扒開泥土和蘆葦，把癱子連褥子縋下去。屋頂可以走：外梯在院子裡，從院子上來。',
    dims: [{ label: '屋頂', value: '梁＋蘆葦＋泥土，厚約 0.3 m' }],
    src: '可 2:4；路 5:19 稱「從瓦間」；屋頂做法屬考古推論',
  },
  {
    id: 'parapet',
    name: '屋頂的欄杆',
    pos: [-17, ROOF_Y, -44],
    radius: 6,
    refs: ['申22:8'],
    confidence: 'infer',
    note: '平屋頂是家裡的工作與休息空間：曬亞麻、曬魚、晚上乘涼。律法要求房頂四周安欄杆，免得有人掉下去。這裡的外牆頂有一圈矮欄，靠院子那邊沒有。',
    src: '申 22:8；欄杆形式屬推測',
  },
  {
    id: 'synagogue',
    name: '迦百農的會堂',
    pos: [-17, VY + SYN.podium, -98],
    radius: 10,
    refs: ['可1:21', '可1:22', '可1:23', '可1:24', '可1:25', '可1:26', '可1:27', '可1:28', '路7:5'],
    confidence: 'infer',
    note: '今天遊客看到的是四至五世紀用白色石灰岩蓋的會堂；它底下有更早的黑色玄武岩地基與鋪石，多數學者認為就是一世紀的會堂。這裡用玄武岩做牆基，牆身抹白、柱子用石灰岩；內部照抹大拉、迦瑪拉一世紀會堂的做法：沿牆兩層石凳、兩排柱子、中間放經卷的讀經台。路加說這會堂是一位百夫長建的。',
    dims: [
      { label: '大廳', value: '約 24 × 20 m（依後期會堂的範圍）' },
      { label: '石凳', value: '兩層，約 0.42 m 一層' },
    ],
    src: 'Loffreda 1981 會堂下方發掘；抹大拉（2009）、迦瑪拉會堂；上部形制屬推測',
  },
  {
    id: 'magdala',
    name: '讀經台與刻著燈臺的石桌',
    pos: [-17, VY + SYN.podium, -103],
    radius: 3.2,
    refs: ['路4:16', '路4:17', '可1:21'],
    confidence: 'arch',
    note: '抹大拉一世紀會堂中央有一塊石桌，正面刻著七枝燈臺，兩旁是雙耳瓶與柱子，可能是放經卷讀經用的。這裡做的是同類型的石桌（不是複製品）。安息日有人站起來讀經，再坐下講解。',
    src: '抹大拉石（2009 發掘，以色列文物局）；本場景為示意',
  },
  {
    id: 'harbor',
    name: '迦百農的港口',
    pos: [-52, QUAY.top, 6],
    radius: 12,
    refs: ['可2:13', '可4:35', '可4:36'],
    confidence: 'arch',
    note: '迦百農的湖岸發掘出長約 800 公尺的石砌岸，有幾道伸進湖裡的防波堤，可以停船、卸魚。耶穌常在海邊教導，人多的時候就上船坐下，眾人站在岸上。',
    dims: [{ label: '防波堤', value: '寬約 4 m，伸入湖中 20–30 m' }],
    src: 'M. Nun 對加利利海古港的調查；長度與形狀屬簡化',
  },
  {
    id: 'fish',
    name: '魚市',
    pos: [-20, VY - 1, -9],
    radius: 8,
    refs: ['路5:2', '可1:16'],
    confidence: 'infer',
    note: '早上漁夫回到岸邊，把夜裡捕的魚分類：可以吃的（有翅有鱗）和不潔的分開，賣掉或用鹽醃、曬乾。加利利海常見的魚有吳郭魚（「彼得魚」）、鯉魚類、沙丁魚類（Kinneret sardine）。',
    src: '圖集「漁網、船與捕魚」；利 11:9–12；魚市形式屬推測',
  },
  {
    id: 'nets',
    name: '曬網與補網',
    pos: [-74, VY - 1.4, -8],
    radius: 8,
    refs: ['可1:19', '路5:2'],
    confidence: 'infer',
    note: '亞麻做的網浸水後很重，用完要攤開曬乾，否則會爛。破的地方用梭子和麻線補。撒網是圓的，邊上綁著石頭或鉛墜；拖網是長條的。',
    src: '圖集「漁網、船與捕魚」；做法屬推測',
  },
  {
    id: 'call',
    name: '在海邊撒網',
    pos: [130, 0.2, 6],
    radius: 10,
    refs: ['可1:16', '可1:17', '可1:18', '可1:19', '可1:20'],
    confidence: 'text',
    note: '耶穌順著加利利的海邊走，看見西門和他兄弟安得烈在海裡撒網；又往前走，看見西庇太的兒子雅各和約翰在船上補網。他們撇下網、撇下父親和雇工，跟從了他。',
    src: '可 1:16–20；太 4:18–22',
  },
  {
    id: 'boat',
    name: '加利利海之船',
    pos: [BEACHED[0].x, 0.8, BEACHED[0].z],
    radius: 6,
    refs: ['可1:20', '可4:36', '可4:37', '可4:38', '路5:3'],
    confidence: 'arch',
    note: '1986 年乾旱，湖水退去，在革尼撒勒附近的泥裡發現一條木船（主前一世紀到主後一世紀）：長約 8.2 公尺、寬 2.3 公尺、深 1.2 公尺，用雪松木板與橡木肋材，以榫接法造成，修補過很多次。有桅杆與方帆，兩邊各兩支槳，船尾有舵槳；可以坐十幾個人。船尾平台底下正是耶穌「枕著枕頭睡覺」的地方。這艘可以從船尾的跳板走上去。',
    dims: [
      { label: '長 × 寬 × 深', value: '8.2 × 2.3 × 1.25 m' },
      { label: '船員', value: '4 個划槳＋1 個掌舵' },
    ],
    src: 'Wachsmann 1988；Yigal Allon 博物館；與門徒無直接關係',
  },
  {
    id: 'tax',
    name: '稅關',
    pos: [TAX.x, VY - 0.6, TAX.z],
    radius: 6,
    refs: ['可2:13', '可2:14', '可2:15', '太9:9'],
    confidence: 'infer',
    note: '迦百農在希律安提帕的領土邊上，往東過約但河就是腓力的領土，沿湖的大路在這裡收過境稅與漁獲稅。利未（馬太）坐在稅關上，耶穌對他說「你跟從我來」，他就起來跟從了耶穌。',
    src: '可 2:14；稅關位置與形式屬推測',
  },
  {
    id: 'mill',
    name: '玄武岩磨坊',
    pos: [MILL.x, VY, MILL.z],
    radius: 7,
    refs: ['可9:42', '太24:41'],
    confidence: 'arch',
    note: '迦百農出土大量玄武岩磨石：家裡用的手推磨，以及驢子拉的沙漏形大磨（下面是圓錐形的磨底，上面套著兩頭開口的沙漏形磨石）。耶穌說「把大磨石拴在這人的頸項上」，原文就是「驢拉的磨石」。',
    src: '迦百農出土的磨石；可 9:42 原文 mylos onikos',
  },
  {
    id: 'house',
    name: '院落式的房子',
    pos: [-44, VY, -30],
    radius: 8,
    refs: ['可1:29', '可2:1'],
    confidence: 'arch',
    note: '幾家人（多半是親族）的房間圍著一個共用院子，院子裡有爐灶（陶土烤爐）、手推磨、水缸，石梯靠著牆上到平屋頂。房間小而暗，窗戶高而窄；人大半時間在院子和屋頂上工作。',
    src: 'Corbo 發掘的迦百農「聖區」房屋群；陳設屬推測',
  },
  {
    id: 'lake',
    name: '加利利海',
    pos: [0, QUAY.top, 14],
    radius: 9,
    refs: ['可4:35', '可4:37', '可4:39', '可4:41', '路5:1'],
    confidence: 'text',
    note: '加利利海又叫革尼撒勒湖、提比哩亞海，湖面低於海平面約 210 公尺，南北約 21 公里、東西約 13 公里。對岸東邊是戈蘭高地的陡坡；冷空氣從高地衝下來，湖面會突然起暴風。',
    dims: [{ label: '湖面', value: '約 166 平方公里' }],
    src: '可 4:35–41；地理數據',
  },
  {
    id: 'nazareth',
    name: '拿撒勒',
    pos: [NZ.x, NZ.y, NZ.z],
    radius: 16,
    refs: ['路4:16', '太13:55', '可6:3'],
    confidence: 'infer',
    note: '一世紀的拿撒勒是只有幾百人的小農村：房屋靠著石灰岩坡，後半段鑿進岩洞；四周是梯田、葡萄園、橄欖樹，有葡萄酒醡和橄欖油醡。實際位置在迦百農西南約 30 公里的山區，這裡為了可以走到，把距離壓縮了。',
    dims: [{ label: '實際距離', value: '迦百農西南約 30 km（步行一天多）' }],
    src: 'Nazareth Village 農場發掘；2009 天使報喜堂旁一世紀房屋（Y. Alexandre）；位置經壓縮',
  },
  {
    id: 'nsyn',
    name: '拿撒勒的會堂',
    pos: [(NSYN.x0 + NSYN.x1) / 2, NZ.y, (NSYN.z0 + NSYN.z1) / 2],
    radius: 6,
    refs: ['路4:16', '路4:17', '路4:18', '路4:19', '路4:20', '路4:21', '路4:22'],
    confidence: 'infer',
    note: '耶穌照他平常的規矩，在安息日進了會堂，站起來要念聖經；有人把以賽亞書遞給他，他打開找到「主的靈在我身上……」。念完，捲起來交還執事，就坐下。拿撒勒一世紀的會堂沒有找到，這裡做成一間小石屋，沿牆有石凳。',
    src: '路 4:16–22；建築屬推測',
  },
  {
    id: 'cliff',
    name: '山崖',
    pos: [NZ.x - 32, NZ.y, NZ.z + 6],
    radius: 7,
    refs: ['路4:28', '路4:29', '路4:30'],
    confidence: 'text',
    note: '會堂裡的人聽見這話，都怒氣滿胸，推他出城；他們的城造在山上，他們帶他到山崖，要把他推下去，他卻從他們中間直行，過去了。（傳統上指拿撒勒東南的「跳崖山」。）',
    src: '路 4:28–30；地點屬傳統',
  },
  {
    id: 'workshop',
    name: '木匠的作坊',
    pos: [NZ.x - 6, NZ.y, NZ.z - 12],
    radius: 6,
    refs: ['可6:3', '太13:55'],
    confidence: 'infer',
    note: '「木匠」原文 tekton，指用木頭也用石頭的建造工匠：做門框、梁、犁、軛、農具和家具。工具有斧、錛、鋸、弓鑽、鑿子和墨線。兒子跟著父親學手藝。',
    src: '圖集「工匠：來自拿撒勒的木匠」；工具屬推測',
  },
  {
    id: 'cave',
    name: '洞穴式房屋',
    pos: [NZ.x - 18, NZ.y, NZ.z - 24],
    radius: 6,
    refs: ['路2:39', '路2:51'],
    confidence: 'arch',
    note: '拿撒勒的房子常常前面用石頭砌一兩間房，後面鑿進石灰岩坡的岩洞，當儲藏室或冬天的住處（冬暖夏涼）。天使報喜堂、聖若瑟堂底下都有這類洞穴。',
    src: '天使報喜堂下方的洞穴住宅群；Nazareth Village',
  },
  {
    id: 'press',
    name: '酒醡與油醡',
    pos: [NZ.x + 24, NZ.y, NZ.z + 10],
    radius: 7,
    refs: ['可12:1', '賽61:1'],
    confidence: 'arch',
    note: '葡萄酒醡是鑿在岩石上的淺池（踩葡萄）與低處的收集池，中間用溝相連；橄欖油醡先用立起來的石輪把橄欖壓碎，再把碎渣裝進籃子，用長梁和掛著的石頭壓出油。',
    src: 'Nazareth Village 發掘的酒醡；油醡形制屬推測',
  },
  {
    id: 'well',
    name: '村裡的泉源',
    pos: [NZ.x - 12, NZ.y, NZ.z + 22],
    radius: 6,
    refs: ['路2:51', '路4:16'],
    confidence: 'infer',
    note: '拿撒勒唯一的水源是村子邊上的泉（今日「馬利亞井」的傳統位置）。婦女每天早晚帶著陶罐來打水，頂在頭上回家。',
    src: '傳統；形式屬推測',
  },
]

export const PLACES: { id: string; name: string; at: [number, number, number]; look: [number, number, number] }[] = [
  { id: 'quay', name: '湖邊碼頭（起點）', at: SPAWN, look: [0, VY + 2, -40] },
  { id: 'lake', name: '加利利海全景', at: [44, QUAY.top, 20], look: [400, 0, 600] },
  { id: 'street', name: '迦百農街道', at: [0, VY, -60], look: [0, VY + 1.5, -90] },
  { id: 'peter', name: '彼得的家', at: [18, VY - 0.4, -13], look: [22, VY + 1.5, -24] },
  { id: 'roof', name: '彼得家的屋頂', at: [27, ROOF_Y, -26], look: [25, ROOF_Y - 1, -23] },
  { id: 'synagogue', name: '會堂', at: [-17, VY, -86], look: [-17, VY + 3, -100] },
  { id: 'syninside', name: '會堂內部', at: [-17, VY + SYN.podium, -95], look: [-17, VY + 1.5, -104] },
  { id: 'harbor', name: '港口與漁船', at: [-52, QUAY.top, 22], look: [-20, 1, -6] },
  { id: 'fish', name: '魚市', at: [-20, VY - 0.8, -3], look: [-20, VY, -10] },
  { id: 'boat', name: '加利利海之船', at: [BEACHED[0].x - 3, 0.6, BEACHED[0].z - 7], look: [BEACHED[0].x, 0.8, BEACHED[0].z] },
  { id: 'call', name: '海邊撒網', at: [122, 0.3, -4], look: [132, 0, 10] },
  { id: 'tax', name: '稅關', at: [TAX.x - 6, VY - 0.6, TAX.z + 3], look: [TAX.x, VY, TAX.z] },
  { id: 'mill', name: '磨坊', at: [MILL.x - 6, VY, MILL.z + 7], look: [MILL.x, VY + 1, MILL.z] },
  { id: 'nazareth', name: '拿撒勒', at: [NZ.x + 4, NZ.y, NZ.z + 20], look: [NZ.x - 10, NZ.y + 3, NZ.z - 25] },
  { id: 'nsyn', name: '拿撒勒的會堂', at: [(NSYN.x0 + NSYN.x1) / 2, NZ.y, NSYN.z1 + 6], look: [(NSYN.x0 + NSYN.x1) / 2, NZ.y + 1.5, NSYN.z0] },
  { id: 'terraces', name: '拿撒勒的梯田', at: [NZ.x + 28, NZ.y - 3, NZ.z + 46], look: [NZ.x, NZ.y - 3, NZ.z + 50] },
]
