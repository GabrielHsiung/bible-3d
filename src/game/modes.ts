import type { ModeId, SceneId } from './scenes'

export interface ModeDef {
  id: ModeId
  name: string
  desc: string
  scene?: SceneId
  soon?: boolean
}

/** 模式選單（E-3／工作書「遊戲模式」） */
export const MODES: ModeDef[] = [
  { id: 'explore', name: '自由探索', desc: '在會幕與營地自由走動，靠近器具就看經文與尺寸。', scene: 'tabernacle' },
  { id: 'explore', name: '自由探索・希律聖殿', desc: '主後一世紀的逾越節：從南側台階走上聖殿山，看皇家柱廊、婦女院的奉獻箱與聖所正面。', scene: 'herod' },
  { id: 'explore', name: '自由探索・所羅門聖殿', desc: '主前十世紀的獻殿之日：從俄斐勒穿過王宮走上聖殿，看雅斤與波阿斯、銅海，走進十個金燈臺的聖所。', scene: 'solomon' },
  { id: 'explore', name: '自由探索・加利利', desc: '主後一世紀的春天：迦百農的玄武岩房屋、會堂與彼得的家，湖上的漁船與撒網的漁夫，再上山去拿撒勒。', scene: 'galilee' },
  { id: 'explore', name: '自由探索・最後的一週', desc: '逾越節的夜：從上房走古台階路下到汲淪溪與客西馬尼；出了西城門，是清晨的各各他與園中的空墳墓。', scene: 'passion' },
  { id: 'explore', name: '雲柱火柱（民 9）', desc: '十二支派圍著會幕安營。看日落時雲柱底部透出火光、夜裡整根成為火柱照亮營地；雲彩收上去時吹銀號、拆帳棚，跟著雲柱起行。', scene: 'pillar' },
  { id: 'overview', name: '時空綜觀', desc: '從橄欖山俯瞰耶路撒冷，拖動時間軸看三千年的變化。', scene: 'jerusalem' },
  { id: 'tour', name: '導覽', desc: '跟著祭司的路線慢慢走，字幕逐段講解。', scene: 'tabernacle' },
  { id: 'photo', name: '攝影', desc: '凍結畫面，用路徑追蹤算出寫實照片。', scene: 'tabernacle' },
  { id: 'quiz', name: '經文測驗', desc: '每輪 10 題選擇題：從圖鑑與章節內容出題，附解說與經文出處，記錄最高分。' },
]

export const MODE_NAME: Record<ModeId, string> = {
  chapter: '故事章節',
  explore: '自由探索',
  overview: '時空綜觀',
  tour: '導覽',
  photo: '攝影',
  quiz: '測驗',
}
