/**
 * 民數記 2–3 章的安營次序、支派人數、旗號顏色，與這個場景的經文卡片。
 * 經文一律用 getVerses() 取和合本；卡片標可信度：經文明載／傳統文獻／重建推測。
 */
export type Confidence = 'text' | 'arch' | 'infer'
export const CONFIDENCE_LABEL: Record<Confidence, string> = { text: '經文明載', arch: '傳統文獻', infer: '重建推測' }

export type Side = 'E' | 'S' | 'W' | 'N'
export interface Tribe {
  id: string
  name: string
  /** 民 1、2 章的人數（二十歲以外能出去打仗的） */
  pop: number
  side: Side
  /** 在同一方的位置：0 中間（領頭）、-1／1 兩側 */
  lane: -1 | 0 | 1
  /** 旗號的顏色（猶太傳統：《民數記拉巴》2:7，對應大祭司胸牌上的寶石；屬傳統文獻，非經文明載） */
  color: string
  /** 起行的次序（民 10:14–28）：0 猶大營、1 革順與米拉利抬帳幕、2 流便營、3 哥轄抬聖物、4 以法蓮營、5 但營 */
  order: number
}

export const TRIBES: Tribe[] = [
  { id: 'judah', name: '猶大', pop: 74600, side: 'E', lane: 0, color: '#3d6db4', order: 0 },
  { id: 'issachar', name: '以薩迦', pop: 54400, side: 'E', lane: -1, color: '#272c46', order: 0 },
  { id: 'zebulun', name: '西布倫', pop: 57400, side: 'E', lane: 1, color: '#ece6d4', order: 0 },
  { id: 'reuben', name: '流便', pop: 46500, side: 'S', lane: 0, color: '#b0322a', order: 2 },
  { id: 'simeon', name: '西緬', pop: 59300, side: 'S', lane: -1, color: '#3c7a3c', order: 2 },
  { id: 'gad', name: '迦得', pop: 45650, side: 'S', lane: 1, color: '#8a8a86', order: 2 },
  { id: 'ephraim', name: '以法蓮', pop: 40500, side: 'W', lane: 0, color: '#1c1c20', order: 4 },
  { id: 'manasseh', name: '瑪拿西', pop: 32200, side: 'W', lane: -1, color: '#4a4440', order: 4 },
  { id: 'benjamin', name: '便雅憫', pop: 35400, side: 'W', lane: 1, color: '#7a4e98', order: 4 },
  { id: 'dan', name: '但', pop: 62700, side: 'N', lane: 0, color: '#4f7392', order: 5 },
  { id: 'asher', name: '亞設', pop: 41500, side: 'N', lane: -1, color: '#a8984e', order: 5 },
  { id: 'naphtali', name: '拿弗他利', pop: 53400, side: 'N', lane: 1, color: '#b4566a', order: 5 },
]

/** 利未人在會幕四圍（民 3:23–38）：革順在西、哥轄在南、米拉利在北、摩西亞倫和祭司在東（會幕門前） */
export const LEVITES: { id: string; name: string; side: Side; pop: number; order: number }[] = [
  { id: 'gershon', name: '革順', side: 'W', pop: 7500, order: 1 },
  { id: 'kohath', name: '哥轄', side: 'S', pop: 8600, order: 3 },
  { id: 'merari', name: '米拉利', side: 'N', pop: 6200, order: 1 },
  { id: 'priests', name: '摩西、亞倫與祭司', side: 'E', pop: 2400, order: 1 },
]

export const CAMP_NAME: Record<Side, string> = { E: '猶大營（東方，向日出之地）', S: '流便營（南方）', W: '以法蓮營（西方）', N: '但營（北方）' }

export interface Card {
  id: string
  title: string
  refs: string[]
  confidence: Confidence
  note: string
  src: string
}

export const CARDS: Card[] = [
  {
    id: 'cover',
    title: '雲彩遮蓋帳幕',
    refs: ['民 9:15-16'],
    confidence: 'text',
    note: '立起帳幕的那日，雲彩遮蓋帳幕，就是法櫃的帳幕；從晚上到早晨，雲彩在其上，形狀如火。雲停在帳幕正上方、整個蓋住它——這裡把遮蓋的那團雲做成約 50 公尺寬，從它升起雲柱。',
    src: '雲的位置與「遮蓋」是經文明載；大小、高度（約 640 公尺）、翻滾的樣子是重建推測。',
  },
  {
    id: 'pillar',
    title: '日間雲柱、夜間火柱',
    refs: ['出 13:21-22', '詩 105:39'],
    confidence: 'text',
    note: '日間耶和華在雲柱中領他們的路；夜間在火柱中光照他們，使他們日夜都可以行走。日間雲柱，夜間火柱，總不離開百姓的面前。詩篇說：他鋪張雲彩當遮蓋，夜間使火光照。',
    src: '經文明載雲柱與火柱；黃昏時火光從柱底往上透出、黎明時轉回雲，是重建推測（經文只說「從晚上到早晨」）。',
  },
  {
    id: 'night',
    title: '夜間形狀如火',
    refs: ['民 9:16', '出 40:38'],
    confidence: 'text',
    note: '常是這樣，雲彩遮蓋帳幕，夜間形狀如火。夜間雲中有火，在以色列全家的眼前——這裡火柱是整個營地的主光源，照亮帳幕、帳棚與仰望的百姓。',
    src: '「在以色列全家的眼前」是經文；火光照亮營地、影子隨火晃動，是重建推測。',
  },
  {
    id: 'follow',
    title: '雲彩收上去，就起行',
    refs: ['民 9:17-23'],
    confidence: 'text',
    note: '雲彩幾時從帳幕收上去，以色列人就幾時起行；雲彩在哪裏停住，以色列人就在那裏安營。或是兩天，或是一月，或是一年，雲彩停留在帳幕上，以色列人就住營不起行。',
    src: '經文明載。',
  },
  {
    id: 'trumpet',
    title: '兩枝銀號',
    refs: ['民 10:1-7'],
    confidence: 'text',
    note: '用銀子錘出兩枝號來，用以招聚會眾、並叫眾營起行。吹出大聲的時候，東邊安的營都要起行；第二次吹出大聲的時候，南邊安的營都要起行。這裡的號聲是程序合成：長音之後是一串短促的「大聲」。',
    src: '用途與「大聲」是經文；號的形狀（直管、喇叭口，參提多凱旋門浮雕）與音色是傳統文獻與推測。',
  },
  {
    id: 'depart',
    title: '第二年二月二十日',
    refs: ['民 10:11-13'],
    confidence: 'text',
    note: '第二年二月二十日，雲彩從法櫃的帳幕收上去。以色列人就按站往前行，離開西奈的曠野，雲彩停在巴蘭的曠野。這是他們第一次照耶和華藉摩西所吩咐的往前行。',
    src: '經文明載。走的距離在這裡壓縮成約 230 公尺。',
  },
  {
    id: 'order',
    title: '起行的次序',
    refs: ['民 10:14-28'],
    confidence: 'text',
    note: '猶大營的纛按著軍隊首先往前行；帳幕拆卸，革順和米拉利的子孫抬著帳幕起行；流便營的纛按著軍隊往前行；哥轄人抬著聖物前行，他們未到以先，抬帳幕的已經把帳幕立好；以法蓮營；但營在後收聚諸營。',
    src: '次序是經文明載；這裡用快轉，每一營依序延遲出發。',
  },
  {
    id: 'ark',
    title: '約櫃在前頭',
    refs: ['民 10:33-36', '民 4:5-6'],
    confidence: 'text',
    note: '耶和華的約櫃在前頭行，為他們尋找安歇的地方。他們拔營往前行，日間有耶和華的雲彩在他們以上。起行時用遮掩櫃的幔子蒙上，再蒙上海狗皮，又蒙上一塊純藍色的毯子，穿上槓——所以路上看不見金子，只看見一塊藍布。',
    src: '經文明載；民 2:17 也說會幕在諸營中間，兩處都照經文做（約櫃在雲下、其餘聖物在中間）。',
  },
  {
    id: 'glory',
    title: '在他們所行的路上',
    refs: ['出 40:36-38'],
    confidence: 'text',
    note: '每逢雲彩從帳幕收上去，以色列人就起程前往；雲彩若不收上去，他們就不起程，直等到雲彩收上去。日間，耶和華的雲彩是在帳幕以上；夜間，雲中有火，在以色列全家的眼前。在他們所行的路上都是這樣。',
    src: '經文明載。',
  },
  {
    id: 'camp',
    title: '四方安營',
    refs: ['民 2:1-3', '民 2:10', '民 2:18', '民 2:25', '民 2:34'],
    confidence: 'text',
    note: '以色列人要各歸自己的纛下，在本族的旗號那裏，對著會幕的四圍安營。東邊猶大營、南邊流便營、西邊以法蓮營、北邊但營，每方三個支派。帳棚的數目依民 2 章的人數比例；利未人在近處，四方的營與會幕之間隔一段空地；整體距離被壓縮。',
    src: '四方與支派是經文明載；營的形狀、距離、帳棚的排法是重建推測。',
  },
  {
    id: 'banner',
    title: '纛與旗號',
    refs: ['民 2:2', '民 1:52'],
    confidence: 'arch',
    note: '經文只說各歸自己的「纛」與「旗號」。各支派旗號的顏色依猶太傳統（《民數記拉巴》2:7）：顏色對應大祭司胸牌上各支派的寶石——流便紅、西緬綠、猶大天藍、以薩迦藍黑、西布倫白、以法蓮與瑪拿西黑、便雅憫雜色……',
    src: '旗號存在是經文；顏色是拉比傳統（傳統文獻），圖案省略。',
  },
  {
    id: 'levites',
    title: '利未人在近處',
    refs: ['民 1:50-53', '民 3:23', '民 3:29', '民 3:35', '民 3:38'],
    confidence: 'text',
    note: '利未人要在法櫃的帳幕四圍安營，免得忿怒臨到以色列會眾。革順在帳幕後頭西邊、哥轄在南邊、米拉利在北邊；在帳幕前東邊向日出之地，是摩西、亞倫和亞倫的兒子。',
    src: '經文明載。',
  },
  {
    id: 'tents',
    title: '黑山羊毛的帳棚',
    refs: ['歌 1:5', '出 26:7'],
    confidence: 'infer',
    note: '曠野的百姓住的帳棚經文沒有描述。這裡照古代近東與後來貝都因人的做法：黑山羊毛織成的布、木柱撐起、前面開口。雅歌說「好像基達的帳棚」，會幕的罩棚也是山羊毛。',
    src: '重建推測。',
  },
  {
    id: 'fires',
    title: '營火與仰望的人',
    refs: ['出 33:10', '出 16:10'],
    confidence: 'infer',
    note: '眾百姓看見雲柱立在會幕門前，就都起來，各人在自己帳棚的門口下拜。帳棚前的營火、望著火柱的人，是依這節經文推想的夜間景象。',
    src: '下拜是經文；營火與人的姿勢是重建推測。',
  },
]

export const cardById = (id: string) => CARDS.find((c) => c.id === id) ?? null
