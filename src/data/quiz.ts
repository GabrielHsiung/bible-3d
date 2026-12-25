/**
 * K-3 經文測驗的題庫：
 *   1. 從圖鑑資料（src/data/codex.ts）自動出題：尺寸（肘）、經文出處、時期、可信度
 *   2. 從章節內容整理的固定題（第 1、2、3、5、9、10、11 章與時間軸）
 * 每題都有解說與經文出處（refs 用 getVerses 的格式，作答後顯示經文全文）。
 */
import { CODEX, CONF_DESC, CONF_LABEL, ERAS, isUnlocked, shortNote, type CodexEntry } from './codex'

export interface Question {
  /** 題型（顯示在題目上方） */
  tag: string
  prompt: string
  options: string[]
  answer: number
  explain: string
  refs: string
  refLabel?: string
  /** 相關的圖鑑條目 */
  codex?: string
}

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
function shuffle<T>(a: T[]): T[] {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}
/** 正解＋干擾選項 → 打亂後的選項與正解位置 */
function mc(right: string, wrong: string[]): { options: string[]; answer: number } {
  const w = shuffle([...new Set(wrong.filter((x) => x !== right))]).slice(0, 3)
  const options = shuffle([right, ...w])
  return { options, answer: options.indexOf(right) }
}

/* ---------------- 固定題（章節內容） ---------------- */
type Fixed = { tag: string; q: string; a: string; w: string[]; ex: string; refs: string; codex?: string }
const FIXED: Fixed[] = [
  { tag: '第一章', q: '祭司每天早晨在燔祭壇上要做什麼，才能讓壇上的火「常常燒著，不可熄滅」？', a: '加柴', w: ['澆水', '撒鹽', '蓋上銅網'], ex: '利未記 6 章吩咐祭司每早晨在壇上燒柴，把燔祭擺在上面；壇上的火要常常燒著。第一章的早晨就從收灰、加柴開始。', refs: '利 6:12-13', codex: 'altar' },
  { tag: '第一章', q: '金燈臺上一共有幾個燈盞？', a: '七個', w: ['五個', '十個', '十二個'], ex: '燈臺要做七個燈盞，祭司要點這燈，使燈光對照燈臺前面。', refs: '出 25:37', codex: 'lampstand' },
  { tag: '第一章', q: '洗濯盆是用什麼做成的？', a: '會幕門前伺候的婦人的銅鏡', w: ['擄來的埃及金器', '黎巴嫩的香柏木', '從曠野撿來的石頭'], ex: '比撒列用會幕門前伺候的婦人之鏡子，造了洗濯盆和盆座。祭司進會幕或到壇前供職，都要洗手洗腳。', refs: '出 38:8; 出 30:19-21', codex: 'laver' },
  { tag: '第一章', q: '陳設餅的桌子上每安息日要擺幾個餅？', a: '十二個', w: ['七個', '十個', '四十個'], ex: '用細麵烤十二個餅，擺成兩行，每行六個，擺在精金的桌子上；每安息日要常擺在耶和華面前。', refs: '利 24:5-8', codex: 'table' },
  { tag: '第二章', q: '五種祭當中，哪一種要全部燒在壇上？', a: '燔祭', w: ['平安祭', '素祭', '贖愆祭'], ex: '燔祭除了皮以外全部燒在壇上，作為馨香的火祭；其他祭多半只燒脂油或一把細麵作紀念。', refs: '利 1:9; 利 7:8', codex: 'off-burnt' },
  { tag: '第二章', q: '哪一種祭的肉，可以由獻祭的人和家人一起吃？', a: '平安祭', w: ['燔祭', '贖罪祭', '素祭'], ex: '平安祭的脂油燒在壇上，胸和右腿歸祭司，其餘的肉獻祭的人要在獻祭的日子吃。第二章結尾一家人同吃平安祭。', refs: '利 7:15; 利 7:31-34', codex: 'off-peace' },
  { tag: '第二章', q: '獻贖愆祭的人，除了公綿羊，還要照原物賠償再加上多少？', a: '五分之一', w: ['十分之一', '一倍', '不必賠償'], ex: '他要如數歸還，另外加上五分之一，在查出他有罪的日子要交還本主。', refs: '利 6:4-5', codex: 'off-guilt' },
  { tag: '第二章', q: '素祭裡「不可」放什麼？', a: '酵和蜜', w: ['油', '乳香', '鹽'], ex: '凡獻給耶和華的素祭都不可有酵，也不可燒一點蜜；素祭要用鹽調和。', refs: '利 2:11-13', codex: 'off-grain' },
  { tag: '第二章', q: '民數記 6 章的祝福，是誰奉耶和華的名為以色列人祝福？', a: '亞倫和他的子孫', w: ['摩西', '利未人', '各支派的長老'], ex: '「你告訴亞倫和他兒子說：你們要這樣為以色列人祝福……」第二章結尾就是亞倫的祝福。', refs: '民 6:23-27', codex: 'p-aaron' },
  { tag: '第三章', q: '會幕立起的那日，什麼遮蓋了會幕、使摩西不能進去？', a: '雲彩', w: ['火焰', '大風', '幔子'], ex: '當時，雲彩遮蓋會幕，耶和華的榮光就充滿了帳幕。摩西不能進會幕。', refs: '出 40:34-35', codex: 'hp-cloud' },
  { tag: '第三章', q: '贖罪日，大祭司用指頭把血彈在施恩座前幾次？', a: '七次', w: ['三次', '十次', '十二次'], ex: '他要取些公牛的血，用指頭彈在施恩座的東面，又在施恩座的前面彈血七次。第三章用七個光點表示。', refs: '利 16:14', codex: 'ark' },
  { tag: '第三章', q: '贖罪日進入幔子內時，大祭司穿的是什麼？', a: '細麻的聖衣', w: ['金線織的以弗得', '藍色的外袍與金鈴鐺', '紫色的王袍'], ex: '要穿上細麻布聖內袍，把細麻布褲子穿在身上，腰束細麻布帶子，頭戴細麻布冠冕；這都是聖服。', refs: '利 16:4', codex: 'hp-linen' },
  { tag: '第三章', q: '拈鬮之後，活著送到曠野去的那隻山羊是歸給誰的？', a: '阿撒瀉勒', w: ['耶和華', '大祭司', '利未人'], ex: '拈鬮歸與阿撒瀉勒的羊要活著安置在耶和華面前，用以贖罪，打發人送到曠野去。', refs: '利 16:8-10', codex: 'hp-scapegoat' },
  { tag: '第三章', q: '大祭司外袍的底邊，石榴中間掛的是什麼？', a: '金鈴鐺', w: ['銀號', '寶石', '藍細帶子'], ex: '袍子周圍底邊上有石榴，石榴中間有金鈴鐺；亞倫進出聖所的時候，響聲必被聽見。', refs: '出 28:33-35', codex: 'hp-robe' },
  { tag: '第三章', q: '決斷的胸牌上鑲了幾顆寶石？', a: '十二顆', w: ['七顆', '十顆', '四顆'], ex: '要在上面鑲寶石四行，每行三顆；這些寶石都要按著以色列十二個兒子的名字。', refs: '出 28:17-21', codex: 'hp-breast' },
  { tag: '法櫃', q: '所羅門把約櫃抬進聖殿時，經文說櫃裡有什麼？', a: '只有兩塊石版', w: ['金罐、杖和石版', '嗎哪與亞倫的杖', '是空的'], ex: '列王紀上說「櫃裡惟有兩塊石版」；希伯來書則列出金罐、杖和約版。可能是不同時期的情形。', refs: '王上 8:9; 來 9:4', codex: 'ark-tablets' },
  { tag: '法櫃', q: '亞倫的杖在會幕裡發了芽，結出了什麼？', a: '熟杏', w: ['石榴', '橄欖', '無花果'], ex: '亞倫的杖已經發了芽，生了花苞，開了花，結了熟杏。', refs: '民 17:8', codex: 'ark-rod' },
  { tag: '第五章', q: '所羅門聖殿前廊的兩根銅柱，右邊（南邊）那根叫什麼？', a: '雅斤', w: ['波阿斯', '基路伯', '以便以謝'], ex: '他將兩根柱子立在殿廊前頭，右邊立一根，起名叫雅斤；左邊立一根，起名叫波阿斯。', refs: '王上 7:21', codex: 'sol:pillars' },
  { tag: '第五章', q: '所羅門的銅海放在幾隻銅牛上？', a: '十二隻', w: ['四隻', '七隻', '十隻'], ex: '有十二隻銅牛馱海：三隻向北，三隻向西，三隻向南，三隻向東。', refs: '王上 7:25', codex: 'sol:sea' },
  { tag: '第五章', q: '所羅門建殿一共用了多少年？', a: '七年', w: ['三年', '十三年', '四十六年'], ex: '殿和一切屬殿的都按著樣式造成；他建殿的工夫共有七年。（他建自己的宮殿用了十三年，王上 7:1）', refs: '王上 6:38', codex: 'p-solomon' },
  { tag: '第九章', q: '十二歲的耶穌，父母在哪裡找到他？', a: '在殿裡，坐在教師中間', w: ['在拿撒勒的會堂', '在橄欖山上', '在加利利海邊'], ex: '過了三天，就遇見他在殿裡，坐在教師中間，一面聽，一面問。', refs: '路 2:46-49', codex: 'p-boyjesus' },
  { tag: '第十一章', q: '窮寡婦往銀庫裡投了什麼？', a: '兩個小錢', w: ['一舍客勒銀子', '一對斑鳩', '一個金幣'], ex: '有一個窮寡婦來，往裡投了兩個小錢，就是一個大錢。耶穌說她投的比眾人所投的更多。', refs: '可 12:41-44', codex: 'p-widow' },
  { tag: '第十一章', q: '猶太人說這殿（希律重建的聖殿）造了多少年？', a: '四十六年', w: ['七年', '二十年', '七十年'], ex: '猶太人便說：「這殿是四十六年才造成的，你三日內就再建立起來嗎？」', refs: '約 2:20', codex: 'p-herod' },
  { tag: '第十章', q: '四個人怎樣把癱子帶到耶穌面前？', a: '拆了房頂，把他縋下來', w: ['從窗戶遞進去', '等到人群散去', '請彼得出來接'], ex: '因為人多，不得近前，就把耶穌所在的房子拆了房頂，既拆通了，就把癱子連所躺臥的褥子都縋下來。', refs: '可 2:3-4', codex: 'gal:roof' },
  { tag: '第十章', q: '耶穌呼召西門和安得烈的時候，他們正在做什麼？', a: '在海裡撒網', w: ['在船上補網', '在稅關上收稅', '在會堂裡讀經'], ex: '耶穌順著加利利的海邊走，看見西門和西門的兄弟安得烈在海裡撒網；他們本是打魚的。（補網的是雅各和約翰）', refs: '可 1:16-18', codex: 'p-peter' },
  { tag: '第十章', q: '利未被耶穌呼召時，坐在哪裡？', a: '稅關上', w: ['船上', '井旁', '會堂裡'], ex: '耶穌經過的時候，看見亞勒腓的兒子利未坐在稅關上，就對他說：「你跟從我來。」', refs: '可 2:14', codex: 'p-levi' },
  { tag: '第十章', q: '耶穌在拿撒勒的會堂裡，被遞給哪一位先知的書？', a: '以賽亞', w: ['耶利米', '以西結', '但以理'], ex: '有人把先知以賽亞的書交給他，他就打開，找到一處寫着說：「主的靈在我身上……」', refs: '路 4:16-18', codex: 'gal:nsyn' },
  { tag: '時空綜觀', q: '尼希米帶領百姓重修耶路撒冷城牆，用了多少天？', a: '五十二天', w: ['四十天', '七十天', '三年'], ex: '以祿月二十五日，城牆修完了，共修了五十二天。', refs: '尼 6:15', codex: 'p-nehemiah' },
  { tag: '時空綜觀', q: '希西家的水道把哪一個泉源的水引進城的西邊？', a: '基訓泉', w: ['西羅亞池', '隱羅結', '伯賽大池'], ex: '希西家塞住基訓的上源，引水直下，流在大衛城的西邊。', refs: '代下 32:30', codex: 'p-hezekiah' },
  { tag: '時空綜觀', q: '大衛攻取了錫安的保障，那裡後來稱為什麼？', a: '大衛的城', w: ['伯利恆', '撒馬利亞', '示羅'], ex: '然而大衛攻取錫安的保障，就是大衛的城。', refs: '撒下 5:7', codex: 'p-david' },
]

/* ---------------- 從圖鑑出題 ---------------- */
const fmtC = (n: number) => `${n} 肘`
function dimQ(e: CodexEntry): Question | null {
  const ds = e.dims.filter((d) => typeof d.cubits === 'number')
  if (!ds.length) return null
  const d = pick(ds)
  const n = d.cubits as number
  const pool = CODEX.flatMap((x) => x.dims.filter((y) => typeof y.cubits === 'number').map((y) => y.cubits as number))
  const wrong = shuffle([...new Set([...pool, n + 1, n * 2, Math.max(1, n - 2), n + 5].filter((v) => v !== n && v > 0))]).map(fmtC)
  return {
    tag: '尺寸',
    prompt: `「${e.name}」的${d.label}是多少？`,
    ...mc(fmtC(n), wrong),
    explain: `${e.name}：${e.dims.map((x) => (typeof x.cubits === 'number' ? `${x.label} ${x.cubits} 肘` : null)).filter(Boolean).join('、')}。${shortNote(e)}`,
    refs: e.refs,
    refLabel: e.refLabel,
    codex: e.id,
  }
}

/** 出處：「書 章」 */
const bookCh = (refs: string) => {
  const m = refs.match(/^(\S+?)\s*(\d+)/)
  return m ? `${m[1]} ${m[2]} 章` : null
}
function refQ(e: CodexEntry): Question | null {
  const right = bookCh(e.refs)
  if (!right) return null
  const wrong = CODEX.map((x) => bookCh(x.refs)).filter((x): x is string => !!x && x !== right)
  if (new Set(wrong).size < 3) return null
  return {
    tag: '經文出處',
    prompt: `哪一章經文記載了「${e.name}」？`,
    ...mc(right, wrong),
    explain: shortNote(e),
    refs: e.refs,
    refLabel: e.refLabel,
    codex: e.id,
  }
}
function eraQ(e: CodexEntry): Question {
  const era = ERAS.find((x) => x.id === e.era)!
  return {
    tag: '時期',
    prompt: `「${e.name}」屬於哪一個時期或場景？`,
    ...mc(era.name, ERAS.map((x) => x.name)),
    explain: `${era.name}（${era.sub}）。${shortNote(e)}`,
    refs: e.refs,
    refLabel: e.refLabel,
    codex: e.id,
  }
}
function confQ(e: CodexEntry): Question {
  const right = CONF_LABEL[e.confidence]
  return {
    tag: '可信度',
    prompt: `本作把「${e.name}」的重建標為哪一級可信度？`,
    ...mc(right, Object.values(CONF_LABEL)),
    explain: `${right}：${CONF_DESC[e.confidence]}。${shortNote(e)}`,
    refs: e.refs,
    refLabel: e.refLabel,
    codex: e.id,
  }
}

/**
 * 出一輪題目。已解鎖的條目優先（複習看過的東西）；不夠就用全部。
 */
export function makeRound(visited: readonly string[], completed: readonly number[], n = 10): Question[] {
  const seen = CODEX.filter((e) => isUnlocked(e, visited, completed))
  const base = seen.length >= 8 ? seen : CODEX
  const fixedSeen = FIXED.filter((f) => !f.codex || seen.some((e) => e.id === f.codex))
  const fixedPool = shuffle(fixedSeen.length >= 5 ? fixedSeen : FIXED)

  const out: Question[] = []
  const used = new Set<string>()
  const add = (q: Question | null) => {
    if (!q || out.length >= n) return false
    // 同一題、或同一個圖鑑條目不重複出現
    const key = q.prompt
    if (used.has(key) || (q.codex && used.has(q.codex))) return false
    used.add(key)
    if (q.codex) used.add(q.codex)
    out.push(q)
    return true
  }
  // 5 題章節內容、5 題圖鑑（尺寸 2、出處 1、時期 1、可信度 1）
  for (const f of fixedPool.slice(0, 5)) add({ tag: f.tag, prompt: f.q, ...mc(f.a, f.w), explain: f.ex, refs: f.refs, codex: f.codex })
  const ents = shuffle(base)
  const plan: ((e: CodexEntry) => Question | null)[] = [dimQ, dimQ, refQ, eraQ, confQ]
  for (const gen of plan) {
    for (const e of ents) if (add(gen(e))) break
  }
  // 補滿（例如尺寸題不夠）
  for (const f of fixedPool.slice(5)) add({ tag: f.tag, prompt: f.q, ...mc(f.a, f.w), explain: f.ex, refs: f.refs, codex: f.codex })
  return shuffle(out).slice(0, n)
}

export const QUIZ_FIXED_COUNT = FIXED.length
