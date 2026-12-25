/**
 * K-2 圖鑑資料：器具、地點、人物（集中在這一個檔案）。
 *
 * 來源：從各場景已有的資料整理而來，不重寫說明：
 *   會幕器具  src/data/tabernacle.ts 的 ITEMS（肘數、出埃及記出處）、ARK_CONTENTS（法櫃內容物）
 *   所羅門聖殿  src/scenes/Solomon/data.ts 的 POIS
 *   希律聖殿  src/scenes/Herod/data.ts 的 POIS
 *   加利利  src/scenes/Galilee/data.ts 的 POIS
 *   耶路撒冷時期  src/scenes/Jerusalem/timeline.ts 的 EVENTS
 * 另外手寫：五祭（第 2 章）、大祭司服裝（第 3 章）、人物。
 *
 * 解鎖（存在存檔的 visited 陣列，與第 1 章「看過的器具」共用）：
 *   - 會幕器具用原本的 id（'altar'…），靠近時 shell.markVisited 已經會記下
 *   - 其他場景靠近重點時由 useCodexNear()（src/game/codex.ts）記下 '<場景>:<重點 id>'，例如 'gal:boat'
 *   - unlock.ids：其中任何一個 id 被記下就算解鎖；unlock.chapters：完成其中任何一章就算解鎖
 *
 * refs 用 getVerses() 的格式（「書 章:節-節」，多段用分號）；refLabel 是畫面上顯示的出處（省略時顯示 refs）。
 */
import { ITEMS, ARK_CONTENTS } from './tabernacle'
import { POIS as SOL } from '../scenes/Solomon/data'
import { POIS as HER } from '../scenes/Herod/data'
import { POIS as GAL } from '../scenes/Galilee/data'
import { EVENTS } from '../scenes/Jerusalem/timeline'

export type Confidence = 'text' | 'arch' | 'infer'
export const CONF_LABEL: Record<Confidence, string> = { text: '經文明載', arch: '傳統文獻', infer: '重建推測' }
export const CONF_DESC: Record<Confidence, string> = {
  text: '和合本經文直接記載',
  arch: '聖經以外的古代文獻、傳統或考古發現',
  infer: '學者依零星證據重建，可能有不同看法',
}

export type CodexKind = 'item' | 'place' | 'person'
export const KIND_LABEL: Record<CodexKind, string> = { item: '器具', place: '地點', person: '人物' }

export type CodexEra = 'tabernacle' | 'solomon' | 'herod' | 'galilee' | 'jerusalem'
export const ERAS: { id: CodexEra; name: string; sub: string }[] = [
  { id: 'tabernacle', name: '曠野的會幕', sub: '出埃及記・利未記' },
  { id: 'solomon', name: '所羅門聖殿', sub: '主前十世紀' },
  { id: 'herod', name: '希律聖殿', sub: '主後一世紀' },
  { id: 'galilee', name: '加利利', sub: '耶穌的足跡' },
  { id: 'jerusalem', name: '耶路撒冷三千年', sub: '時空綜觀' },
]

export interface CodexDim {
  label: string
  /** 肘數（畫面依目前肘的標準換算公尺） */
  cubits?: number | null
  /** 已經寫好的文字（例如「約 64 m」） */
  text?: string
}

export interface CodexEntry {
  id: string
  name: string
  kind: CodexKind
  era: CodexEra
  confidence: Confidence
  dims: CodexDim[]
  refs: string
  refLabel?: string
  note: string
  src?: string
  unlock: { ids?: string[]; chapters?: number[] }
  /** 未解鎖時的提示 */
  hint: string
}

/* ---------------- 工具 ---------------- */
/** ['王上7:2', '王上7:3', '代下3:15'] → '王上 7:2-3; 代下 3:15'（連續的節合併成範圍） */
function packRefs(list: string[]): string {
  const parsed = list
    .map((r) => r.match(/^(\D+?)\s*(\d+):(\d+)$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => ({ b: m[1], c: Number(m[2]), v: Number(m[3]) }))
  const out: string[] = []
  for (let i = 0; i < parsed.length; ) {
    const s = parsed[i]
    let j = i
    while (j + 1 < parsed.length && parsed[j + 1].b === s.b && parsed[j + 1].c === s.c && parsed[j + 1].v === parsed[j].v + 1) j++
    out.push(`${s.b} ${s.c}:${s.v}${j > i ? `-${parsed[j].v}` : ''}`)
    i = j + 1
  }
  return out.join('; ')
}

/** 時間軸的出處（「王上 7:1–12、15–22；代下 3:1」）→ getVerses 格式；整章或跨章的不取全文 */
function timelineRefs(s: string): string {
  const out: string[] = []
  for (const part of s.split(/[；;]/).map((x) => x.trim())) {
    const m = part.replace(/–/g, '-').match(/^(\S+?)\s*(\d+):([\d\-、,]+)$/)
    if (!m) continue
    const [, b, c, vs] = m
    for (const v of vs.split(/[、,]/)) if (/^\d+(-\d+)?$/.test(v)) out.push(`${b} ${c}:${v}`)
  }
  return out.join('; ')
}

/** 「100 肘（52.5 m）」→ { cubits: 100 }；其他文字照原樣 */
function dimOf(d: { label: string; value: string }): CodexDim {
  const m = d.value.match(/^(\d+(?:\.\d+)?)\s*肘（[\d.]+\s*m）$/)
  return m ? { label: d.label, cubits: Number(m[1]) } : { label: d.label, text: d.value }
}

const firstSentence = (s: string, max = 90) => {
  const k = s.indexOf('。')
  const t = k > 0 && k < max ? s.slice(0, k + 1) : s
  return t.length > max ? t.slice(0, max) + '…' : t
}

/* ---------------- 會幕器具（ITEMS） ---------------- */
const TAB_KIND: Record<string, CodexKind> = { gate: 'place', court: 'place', door: 'place', tent: 'place', veil: 'item' }
const tabernacle: CodexEntry[] = ITEMS.map((it) => ({
  id: it.id,
  name: it.name,
  kind: TAB_KIND[it.id] ?? 'item',
  era: 'tabernacle',
  confidence: it.confidence,
  dims: it.dims.map((d) => ({ label: d.label, cubits: d.cubits })),
  refs: it.refs.map((r) => `出 ${r}`).join('; '),
  note: it.note,
  unlock: { ids: [it.id] },
  hint: '在會幕中靠近它，或完成第一章',
}))
// 第一章完成時本來就會收錄（chapter1.ts 的 codex），這裡讓舊存檔也算數
for (const e of tabernacle) e.unlock.chapters = e.id === 'ark' ? [3] : [1]

/* ---------------- 法櫃內容物 ---------------- */
const ARK_IDS = ['ark-tablets', 'ark-manna', 'ark-rod']
const ARK_DIMS: CodexDim[][] = [
  [{ label: '石版大小', cubits: null }, { label: '放在', text: '法櫃裡（櫃長 2.5 肘）' }],
  [{ label: '容量', text: '一俄梅珥嗎哪（約 2.2 公升）' }],
  [{ label: '長度', cubits: null }, { label: '花果', text: '發芽、開花、結熟杏（民 17:8）' }],
]
const arkThings: CodexEntry[] = ARK_CONTENTS.map((a, i) => ({
  id: ARK_IDS[i] ?? `ark-${i}`,
  name: a.name,
  kind: 'item',
  era: 'tabernacle',
  confidence: a.confidence,
  dims: ARK_DIMS[i] ?? [],
  refs: a.refs,
  note: a.note,
  unlock: { ids: ['ark'], chapters: [3] },
  hint: '在幔子前開剖面看法櫃，或完成第三章',
}))

/* ---------------- 五祭（第 2 章） ---------------- */
const OFFER = (id: string, name: string, refs: string, dims: CodexDim[], note: string): CodexEntry => ({
  id,
  name,
  kind: 'item',
  era: 'tabernacle',
  confidence: 'text',
  dims,
  refs,
  note,
  unlock: { chapters: [2] },
  hint: '完成第二章「五種祭」',
})
const offerings: CodexEntry[] = [
  OFFER('off-burnt', '燔祭', '利 1:3-9', [{ label: '祭物', text: '無殘疾的公牛、公綿羊或公山羊；窮人可獻斑鳩、雛鴿' }, { label: '燒在壇上', text: '全部（皮歸祭司）' }], '獻祭的人按手在燔祭牲的頭上，祭司把血灑在壇的周圍，全部燒在壇上，作為馨香的火祭。表示全然的奉獻。'),
  OFFER('off-grain', '素祭', '利 2:1-3', [{ label: '祭物', text: '細麵、油、乳香（不可有酵、要有鹽）' }, { label: '燒在壇上', text: '一把作為紀念' }], '祭司從中取一把細麵和油，連同所有的乳香燒在壇上作紀念；其餘的歸亞倫和他的子孫，是至聖的。'),
  OFFER('off-peace', '平安祭', '利 3:1-5', [{ label: '祭物', text: '無殘疾的牛、羊（公母皆可）' }, { label: '燒在壇上', text: '脂油與腰子' }], '脂油燒在壇上；胸作搖祭、右腿作舉祭歸祭司，其餘的肉由獻祭的人和家人同吃（利 7:15、31–34）。'),
  OFFER('off-sin', '贖罪祭', '利 4:27-31', [{ label: '祭物', text: '依身分：公牛、公山羊、母山羊或母羊羔' }, { label: '血', text: '抹在燔祭壇的四角上' }], '百姓中有人誤犯了罪，獻母山羊為贖罪祭。祭司用指頭蘸血抹在燔祭壇的四角上，其餘的血倒在壇腳，脂油燒在壇上。'),
  OFFER('off-guilt', '贖愆祭', '利 5:14-16; 利 6:4-7', [{ label: '祭物', text: '無殘疾的公綿羊' }, { label: '賠償', text: '原物加上五分之一' }], '在聖物上或對鄰舍有虧欠，除了獻公綿羊，還要照所估的價值歸還，另加五分之一。'),
]

/* ---------------- 大祭司服裝（第 3 章，出 28；利 16） ---------------- */
const GARB = (id: string, name: string, refs: string, dims: CodexDim[], note: string, confidence: Confidence = 'text'): CodexEntry => ({
  id,
  name,
  kind: 'item',
  era: 'tabernacle',
  confidence,
  dims,
  refs,
  note,
  unlock: { chapters: [3] },
  hint: '完成第三章「榮光與贖罪日」',
})
const garments: CodexEntry[] = [
  GARB('hp-ephod', '以弗得與巧工帶子', '出 28:6-8', [{ label: '材料', text: '金線與藍色、紫色、朱紅色線、撚的細麻' }, { label: '長度', cubits: null }], '大祭司華美的衣服最外一件。兩條肩帶接在兩頭，巧工織的帶子和以弗得一樣的做法。樣式（長短、剪裁）經文沒有細說，本作為推測重建。'),
  GARB('hp-onyx', '肩帶上的兩塊紅瑪瑙', '出 28:9-12', [{ label: '刻名', text: '每塊六個支派的名字，照生來的次序' }], '兩塊紅瑪瑙鑲在金槽上，放在以弗得的兩條肩帶上，作以色列人紀念石：亞倫要擔他們的名字在耶和華面前。'),
  GARB('hp-breast', '決斷的胸牌', '出 28:15-21; 出 28:29-30', [{ label: '長寬', text: '各一虎口（約半肘），雙層' }, { label: '寶石', text: '四行，每行三顆，共十二顆' }], '胸牌上鑲十二顆寶石，刻著以色列十二個兒子的名字。胸牌裡放烏陵和土明，亞倫進聖所時帶在胸前。'),
  GARB('hp-robe', '藍色的外袍與金鈴鐺', '出 28:31-35', [{ label: '顏色', text: '全是藍色' }, { label: '下襬', text: '金鈴鐺與石榴相間' }], '外袍底邊的周圍有藍色、紫色、朱紅色線做的石榴，石榴中間有金鈴鐺。亞倫進出聖所的時候，鈴鐺的響聲要聽得見。'),
  GARB('hp-crown', '冠冕上的金牌', '出 28:36-38', [{ label: '刻字', text: '「歸耶和華為聖」' }], '用精金做一面牌，用藍細帶子繫在冠冕的前面，在亞倫的額上，使他擔當聖物的罪孽。'),
  GARB('hp-linen', '細麻聖衣（贖罪日）', '利 16:4; 利 16:23-24', [{ label: '件數', text: '細麻內袍、褲子、腰帶、冠冕' }], '贖罪日大祭司不穿華美的衣服，只穿細麻的聖衣，先用水洗身再穿上；出了聖所才換回華美的衣服獻燔祭。'),
  GARB('hp-scapegoat', '兩隻公山羊與拈鬮', '利 16:7-10; 利 16:21-22', [{ label: '鬮', text: '一鬮歸耶和華、一鬮歸阿撒瀉勒' }], '拈鬮歸耶和華的那隻獻為贖罪祭；另一隻活著，大祭司兩手按在牠頭上承認以色列人的一切罪孽，由人送到曠野去。'),
  GARB('hp-cloud', '雲柱與火柱', '出 40:34-38; 民 9:15-17', [{ label: '時間', text: '白日在雲中，夜間在火中' }], '會幕立起的那日，雲彩遮蓋會幕，耶和華的榮光充滿了帳幕，摩西不能進去。雲彩從帳幕收上去，以色列人就起程。'),
]
for (const g of garments) if (g.id === 'hp-cloud') g.kind = 'place'

/* ---------------- 場景重點（POIS） ---------------- */
const ITEM_POIS = new Set(['sol:pillars', 'sol:sea', 'sol:bases', 'sol:altar', 'her:changers', 'her:treasury', 'her:altar', 'her:veil', 'her:soreg', 'gal:magdala', 'gal:boat', 'gal:mill', 'gal:press', 'gal:nets'])
const PERSON_POIS = new Set(['sol:choir', 'her:teachers', 'gal:call'])
type Poi = { id: string; name: string; refs: string[]; confidence: Confidence; note: string; dims?: { label: string; value: string }[]; src: string }
const SCENE_INFO: Record<'sol' | 'her' | 'gal', { era: CodexEra; hint: string; chapters: number[] }> = {
  sol: { era: 'solomon', hint: '在所羅門聖殿靠近這裡', chapters: [] },
  her: { era: 'herod', hint: '在希律聖殿靠近這裡', chapters: [] },
  gal: { era: 'galilee', hint: '在加利利靠近這裡', chapters: [] },
}
function fromPois(prefix: 'sol' | 'her' | 'gal', list: Poi[]): CodexEntry[] {
  const info = SCENE_INFO[prefix]
  return list.map((p) => {
    const id = `${prefix}:${p.id}`
    return {
      id,
      name: p.name,
      kind: ITEM_POIS.has(id) ? 'item' : PERSON_POIS.has(id) ? 'person' : 'place',
      era: info.era,
      confidence: p.confidence,
      dims: (p.dims ?? []).map(dimOf),
      refs: packRefs(p.refs),
      note: p.note,
      src: p.src,
      unlock: { ids: [id] },
      hint: info.hint,
    }
  })
}

/* ---------------- 耶路撒冷時間軸（EVENTS） ---------------- */
const jerusalem: CodexEntry[] = EVENTS.map((e) => ({
  id: `jer:${e.id}`,
  name: e.title,
  kind: 'place',
  era: 'jerusalem',
  confidence: e.confidence,
  dims: [
    { label: '年代', text: e.date },
    { label: '時期', text: e.era },
  ],
  refs: timelineRefs(e.refs),
  refLabel: e.refs,
  note: e.text,
  src: `建築外觀：${e.model}`,
  unlock: { ids: [`jer:${e.id}`] },
  hint: '在時空綜觀的時間軸上看這個時期',
}))

/* ---------------- 人物 ---------------- */
const P = (id: string, name: string, era: CodexEra, refs: string, note: string, unlock: CodexEntry['unlock'], hint: string, dims: CodexDim[] = [], confidence: Confidence = 'text'): CodexEntry => ({
  id,
  name,
  kind: 'person',
  era,
  confidence,
  dims,
  refs,
  note,
  unlock,
  hint,
})
const persons: CodexEntry[] = [
  P('p-moses', '摩西', 'tabernacle', '出 40:33-35', '照耶和華所吩咐的立起帳幕、安放器具。工都完了，雲彩遮蓋會幕，榮光充滿帳幕，連摩西也不能進去。', { chapters: [3] }, '完成第三章', [{ label: '身分', text: '領以色列人出埃及的先知' }]),
  P('p-aaron', '大祭司亞倫', 'tabernacle', '利 16:2-4; 民 6:22-27', '摩西的哥哥，以色列第一位大祭司。平日穿華美的衣服，贖罪日穿細麻聖衣，一年一次進入幔子內；他和他的子孫奉耶和華的名為百姓祝福。', { chapters: [2, 3] }, '完成第二章或第三章', [{ label: '身分', text: '利未支派、哥轄族' }]),
  P('p-priest', '祭司（亞倫的子孫）', 'tabernacle', '出 28:40-43; 利 6:12-13', '穿細麻的內袍、腰帶、裹頭巾和褲子。每天早晨加柴、收灰，看守壇上的火不可熄滅；收拾燈臺、燒香。第一章裡你就是其中一位。', { chapters: [1] }, '完成第一章', [{ label: '服裝', text: '內袍、腰帶、裹頭巾、褲子（四件）' }]),
  P('p-levite', '利未人', 'tabernacle', '民 3:5-9; 申 33:10', '歸給亞倫和他的子孫，辦理會幕的事：看守、搬運帳幕、教導律法。他們不可摸至聖的物。', { chapters: [1, 2] }, '完成第一章或第二章', [{ label: '族', text: '革順、哥轄、米拉利' }]),
  P('p-david', '大衛王', 'jerusalem', '撒下 5:6-9; 撒下 6:12-15', '攻取錫安的保障，住在那裡，稱為大衛的城；又把耶和華的約櫃歡歡喜喜地接上來，在約櫃前極力跳舞。', { ids: ['jer:david'] }, '在時空綜觀看「大衛的城」', [{ label: '年代', text: '約主前 1000 年' }]),
  P('p-solomon', '所羅門王', 'solomon', '王上 6:1; 王上 8:22-23', '在位第四年開始建殿，七年建成。獻殿之日站在耶和華的壇前，向天舉手禱告。', { ids: ['sol:choir', 'sol:altar', 'jer:solomon'], chapters: [5] }, '在所羅門聖殿的銅祭壇附近，或完成第五章', [{ label: '建殿', text: '七年（王上 6:38）' }]),
  P('p-hiram', '巧匠戶蘭', 'solomon', '王上 7:13-14', '拿弗他利支派寡婦的兒子，父親是推羅的銅匠。他滿有智慧、聰明、技能，為所羅門鑄造雅斤與波阿斯、銅海和一切銅器。', { ids: ['sol:pillars', 'sol:sea', 'sol:bases'] }, '在所羅門聖殿看銅柱或銅海', [{ label: '手藝', text: '各樣銅工' }]),
  P('p-hezekiah', '希西家王', 'jerusalem', '王下 20:20; 代下 32:30', '塞住基訓的上源，引水直下，流在大衛城的西邊——就是今日還能走的希西家水道。', { ids: ['jer:hezekiah'] }, '在時空綜觀看「希西家的水道」', [{ label: '水道長', text: '約 533 m（考古）' }]),
  P('p-nehemiah', '尼希米', 'jerusalem', '尼 2:17-18; 尼 6:15', '波斯王的酒政，回到耶路撒冷帶領百姓重修城牆，五十二天完工。', { ids: ['jer:nehemiah'] }, '在時空綜觀看「尼希米重修城牆」', [{ label: '修城', text: '五十二天' }]),
  P('p-herod', '大希律王', 'herod', '約 2:20; 太 2:1', '羅馬任命的猶太王，主前 20／19 年起大規模重建聖殿與聖殿山。猶太人說這殿「造了四十六年」。', { ids: ['jer:herod', 'her:royalstoa'] }, '在時空綜觀看「希律重建聖殿」或到皇家柱廊', [{ label: '在位', text: '主前 37–4 年（約瑟夫）' }], 'arch'),
  P('p-boyjesus', '十二歲的耶穌', 'herod', '路 2:46-49', '逾越節後，父母在殿裡找到他，他坐在教師中間，一面聽、一面問。「豈不知我應當以我父的事為念嗎？」', { ids: ['her:teachers'], chapters: [9] }, '在希律聖殿找到教師中間的孩子', [{ label: '年紀', text: '十二歲' }]),
  P('p-widow', '窮寡婦', 'herod', '可 12:41-44', '耶穌對銀庫坐著，看見一個窮寡婦往裡投了兩個小錢，就是一個大錢。「她投的比眾人所投的更多。」', { ids: ['her:treasury'], chapters: [11] }, '在希律聖殿婦女院的奉獻箱旁', [{ label: '奉獻', text: '兩個小錢（利普塔）' }]),
  P('p-changers', '兌換銀錢的人', 'herod', '約 2:14-16', '殿裡有賣牛羊鴿子的，並兌換銀子的人坐在那裡。耶穌拿繩子做成鞭子，推翻他們的桌子。', { ids: ['her:changers', 'her:doves'] }, '在希律聖殿外邦人院的市集', [{ label: '用錢', text: '推羅舍客勒（殿稅，考古）' }]),
  P('p-peter', '西門彼得與安得烈', 'galilee', '可 1:16-18; 可 1:29-31', '耶穌順著加利利的海邊走，看見這兄弟二人在海裡撒網。「來跟從我，我要叫你們得人如得魚一樣。」他們就立刻捨了網。', { ids: ['gal:call', 'gal:peter'], chapters: [10] }, '在加利利的海邊或彼得的家', [{ label: '職業', text: '漁夫' }]),
  P('p-zebedee', '雅各和約翰', 'galilee', '可 1:19-20', '西庇太的兒子，在船上補網。耶穌一呼召，他們把父親西庇太和雇工留在船上，就跟從了耶穌。', { ids: ['gal:nets', 'gal:boat'] }, '在加利利看曬網或漁船', [{ label: '職業', text: '漁夫（家裡有雇工）' }]),
  P('p-levi', '稅吏利未', 'galilee', '可 2:14-15', '亞勒腓的兒子，坐在稅關上。耶穌對他說：「你跟從我來。」他就起來跟從了耶穌；後來在他家裡坐席，有許多稅吏和罪人同席。', { ids: ['gal:tax'] }, '在迦百農的稅關', [{ label: '職業', text: '稅吏' }]),
  P('p-paralytic', '癱子與四個朋友', 'galilee', '可 2:3-5; 可 2:11-12', '因為人多，不得近前，四個人就把耶穌所在的房子拆了房頂，把癱子連所躺臥的褥子都縋下來。', { ids: ['gal:roof', 'gal:peter'] }, '在迦百農看「拆了房頂」', [{ label: '人數', text: '四個人抬' }]),
]

/** 全部圖鑑條目（顯示順序） */
export const CODEX: CodexEntry[] = [
  ...tabernacle,
  ...arkThings,
  ...offerings,
  ...garments,
  ...fromPois('sol', SOL as Poi[]),
  ...fromPois('her', HER as Poi[]),
  ...fromPois('gal', GAL as Poi[]),
  ...jerusalem,
  ...persons,
]

export const CODEX_BY_ID = new Map(CODEX.map((e) => [e.id, e]))

/** 是否已解鎖 */
export function isUnlocked(e: CodexEntry, visited: readonly string[], completed: readonly number[]) {
  if (visited.includes(e.id)) return true
  if (e.unlock.ids?.some((id) => visited.includes(id))) return true
  if (e.unlock.chapters?.some((n) => completed.includes(n))) return true
  return false
}

export function unlockedCount(visited: readonly string[], completed: readonly number[]) {
  let n = 0
  for (const e of CODEX) if (isUnlocked(e, visited, completed)) n++
  return n
}

/** 完成某一章時會一起解鎖的條目（完成畫面顯示用） */
export const codexForChapter = (n: number) => CODEX.filter((e) => e.unlock.chapters?.includes(n))

/** 簡短說明（測驗解說、卡片摘要） */
export const shortNote = (e: CodexEntry) => firstSentence(e.note)
