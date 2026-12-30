/**
 * 所羅門聖殿的器物幾何（公尺）：雅斤與波阿斯、銅海與十二隻銅牛、十個銅盆座、銅祭壇、兩個大基路伯、金鍊子。
 * 尺寸照經文；細部造型（柱頂的網子與石榴排法、牛與基路伯的樣子）屬重建推測。
 */
import * as THREE from 'three'
import { lathe, merge, place, rbox, smoothProfile, type V2 } from '../../components/sacred/geom'
import { C, PILLAR, SEA } from './data'

const cz = (n: number) => n * C

/** 一圈一圈的小球（石榴、野瓜）：低面數，合併 */
function ring(n: number, R: number, y: number, r: number, stretch = 1, crown = false) {
  const out: THREE.BufferGeometry[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const g = new THREE.IcosahedronGeometry(r, 0).scale(1, stretch, 1)
    if (crown) g.translate(0, 0, 0)
    out.push(g.translate(Math.cos(a) * R, y, Math.sin(a) * R))
    if (crown) out.push(new THREE.ConeGeometry(r * 0.45, r * 0.7, 5, 1, true).translate(Math.cos(a) * R, y - r * stretch - r * 0.25, Math.sin(a) * R).rotateX(0))
  }
  return out
}

/* ---------------- 雅斤與波阿斯（王上 7:15–22） ---------------- */
export function pillarGeo() {
  const R = cz(PILLAR.circ) / (2 * Math.PI) // 周圍 12 肘 → 半徑約 1.0 m
  const H = cz(PILLAR.h)
  const parts: THREE.BufferGeometry[] = []
  // 柱礎與柱身（中空鑄造，厚四指，耶 52:21；外面看不出來）
  parts.push(lathe(smoothProfile([[R * 1.32, 0], [R * 1.3, 0.25], [R * 1.12, 0.42], [R * 1.05, 0.62], [R, 0.8], [R, H - 0.3], [R * 1.04, H - 0.12], [R * 1.08, H]], 20), 40))
  // 柱身下段的細線腳
  for (const y of [1.1, H - 0.6]) parts.push(new THREE.TorusGeometry(R * 1.01, 0.045, 6, 40).rotateX(Math.PI / 2).translate(0, y, 0))
  // 柱頂（5 肘）：碗形（7:41「柱頂上兩個如球的頂」）＋網子＋兩行石榴＋頂上的百合花
  const cap = cz(PILLAR.cap)
  const bowl: V2[] = [
    [R * 1.05, H],
    [R * 1.32, H + cap * 0.12],
    [R * 1.48, H + cap * 0.35],
    [R * 1.42, H + cap * 0.55],
    [R * 1.18, H + cap * 0.66],
  ]
  parts.push(lathe(smoothProfile(bowl, 16), 40))
  // 百合花：花瓣向外翻（4 肘的百合花樣式，7:19；這裡收在柱頂上段）
  const lily = lathe(smoothProfile([[R * 1.18, H + cap * 0.64], [R * 1.0, H + cap * 0.72], [R * 1.2, H + cap * 0.86], [R * 1.55, H + cap * 0.97], [R * 1.62, H + cap], [R * 0.9, H + cap * 0.99], [0, H + cap * 0.99]], 16), 48)
  {
    const p = lily.attributes.position
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i)
      if (y < H + cap * 0.74) continue
      const x = p.getX(i)
      const z = p.getZ(i)
      const a = Math.atan2(z, x)
      const t = (y - H - cap * 0.74) / (cap * 0.26)
      const k = 1 + 0.12 * Math.pow(Math.abs(Math.cos(a * 6)), 3) * t
      p.setX(i, x * k)
      p.setZ(i, z * k)
      p.setY(i, y + 0.12 * Math.pow(Math.abs(Math.cos(a * 6)), 4) * t)
    }
    lily.computeVertexNormals()
  }
  parts.push(lily)
  // 網子（七條鍊索交織，7:17）：斜向交叉的細管
  const net = (sign: number) => {
    for (let k = 0; k < 18; k++) {
      const pts: THREE.Vector3[] = []
      for (let j = 0; j <= 10; j++) {
        const t = j / 10
        const y = H + cap * (0.12 + t * 0.42)
        const rr = R * (1.32 + 0.16 * Math.sin(t * Math.PI)) + 0.03
        const a = (k / 18) * Math.PI * 2 + sign * t * 0.9
        pts.push(new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr))
      }
      parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.028, 4))
    }
  }
  net(1)
  net(-1)
  // 兩行石榴，每行一百個（7:20、42）
  parts.push(...ring(100, R * 1.36 + 0.07, H + cap * 0.1, 0.075, 1.2, true))
  parts.push(...ring(100, R * 1.43 + 0.07, H + cap * 0.58, 0.075, 1.2, true))
  return merge(parts)
}

/* ---------------- 銅牛 ---------------- */
/** 一隻站著的公牛（頭向 +z），肩高約 1.55 m；鑄銅，造型簡化 */
export function oxGeo() {
  const g: THREE.BufferGeometry[] = []
  // 軀幹：前胸厚、後臀窄（用壓扁的膠囊）
  g.push(new THREE.CapsuleGeometry(0.42, 1.15, 6, 14).rotateX(Math.PI / 2).scale(0.92, 1.0, 1).translate(0, 1.12, 0))
  g.push(new THREE.SphereGeometry(0.5, 14, 10).scale(0.95, 1.0, 0.85).translate(0, 1.2, 0.55)) // 胸
  g.push(new THREE.SphereGeometry(0.36, 12, 8).scale(1, 0.7, 1.2).translate(0, 1.55, 0.45)) // 肩峰
  g.push(new THREE.SphereGeometry(0.44, 12, 8).scale(1, 0.95, 0.9).translate(0, 1.15, -0.62)) // 臀
  // 頸、頭、口鼻、垂皮
  g.push(new THREE.CylinderGeometry(0.26, 0.36, 0.6, 12).rotateX(-1.0).translate(0, 1.38, 0.98))
  g.push(rbox(0.38, 0.44, 0.58, 0.14, 3).rotateX(0.55).translate(0, 1.38, 1.32))
  g.push(new THREE.SphereGeometry(0.17, 10, 8).scale(1.15, 0.85, 1).translate(0, 1.15, 1.55))
  g.push(new THREE.SphereGeometry(0.22, 10, 8).scale(0.45, 1.2, 1.3).translate(0, 0.98, 0.95))
  // 角與耳
  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.16, 1.58, 1.2), new THREE.Vector3(s * 0.38, 1.64, 1.18), new THREE.Vector3(s * 0.52, 1.82, 1.28), new THREE.Vector3(s * 0.5, 1.95, 1.4)])
    g.push(new THREE.TubeGeometry(curve, 8, 0.05, 6))
    g.push(new THREE.SphereGeometry(0.1, 8, 6).scale(1.6, 0.6, 0.9).translate(s * 0.27, 1.5, 1.12))
  }
  // 腿（上粗下細）與蹄
  for (const [x, z] of [[-0.25, 0.55], [0.25, 0.55], [-0.24, -0.62], [0.24, -0.62]] as [number, number][]) {
    g.push(lathe([[0.0, 0], [0.09, 0], [0.085, 0.1], [0.065, 0.16], [0.07, 0.38], [0.1, 0.6], [0.15, 0.85], [0.17, 0.95], [0, 0.97]], 10).translate(x, 0, z))
  }
  // 尾巴（牛尾都向內，7:25）
  g.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.38, -1.0), new THREE.Vector3(0, 1.1, -1.08), new THREE.Vector3(0.03, 0.6, -1.05)]), 8, 0.035, 5))
  g.push(new THREE.SphereGeometry(0.07, 6, 5).scale(1, 2, 1).translate(0.03, 0.52, -1.05))
  return merge(g)
}

/* ---------------- 銅海（王上 7:23–26） ---------------- */
export function seaGeo() {
  const R = cz(SEA.r)
  const H = cz(SEA.h)
  const y0 = 1.62 // 立在牛背上
  const th = 0.09 // 厚一掌
  const parts: THREE.BufferGeometry[] = []
  // 外壁：底部收圓，口緣外翻像百合花（7:26）
  const outer: V2[] = [
    [0.01, y0],
    [R * 0.62, y0 + 0.04],
    [R * 0.88, y0 + H * 0.22],
    [R * 0.97, y0 + H * 0.55],
    [R * 0.99, y0 + H * 0.84],
    [R * 1.04, y0 + H * 0.96],
    [R * 1.1, y0 + H],
  ]
  const prof = smoothProfile(outer, 24)
  const inner = prof.map(([r, y]) => [Math.max(0.01, r - th), y + (y < y0 + 0.2 ? th : 0)] as V2).reverse()
  parts.push(lathe([...prof, [R * 1.1 - 0.02, y0 + H + 0.03], ...inner], 64))
  // 口緣的百合花瓣
  const lip = lathe([[R * 1.1, y0 + H - 0.02], [R * 1.16, y0 + H + 0.05], [R * 1.12, y0 + H + 0.09], [R * 1.04, y0 + H + 0.06]], 96)
  {
    const p = lip.attributes.position
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i))
      const k = 1 + 0.025 * Math.pow(Math.abs(Math.cos(a * 24)), 2)
      p.setX(i, p.getX(i) * k)
      p.setZ(i, p.getZ(i) * k)
    }
    lip.computeVertexNormals()
  }
  parts.push(lip)
  // 邊以下兩行野瓜，是鑄海時一同鑄的（7:24）
  parts.push(...ring(120, R * 1.0 + 0.05, y0 + H * 0.8, 0.06, 0.8))
  parts.push(...ring(120, R * 0.985 + 0.05, y0 + H * 0.69, 0.06, 0.8))
  // 帶狀線腳
  for (const y of [0.75, 0.86]) parts.push(new THREE.TorusGeometry(R * (y > 0.8 ? 1.0 : 0.99) + 0.02, 0.03, 5, 64).rotateX(Math.PI / 2).translate(0, y0 + H * y, 0))
  return merge(parts)
}
/** 銅海的水面（另一種材質） */
export function seaWater() {
  const R = cz(SEA.r) * 1.03 - 0.09
  return new THREE.CircleGeometry(R, 48).rotateX(-Math.PI / 2).translate(0, 1.62 + cz(SEA.h) - 0.22, 0)
}
/** 十二隻牛的位置：三隻一組朝北、西、南、東（7:25），牛尾向內 */
export function oxSpots() {
  const out: { x: number; z: number; yaw: number }[] = []
  for (let d = 0; d < 4; d++) {
    const yaw = (d * Math.PI) / 2 // 0 朝南(+z)、π/2 朝東、π 朝北、3π/2 朝西
    for (let k = -1; k <= 1; k++) {
      const fx = Math.sin(yaw)
      const fz = Math.cos(yaw)
      const sx = Math.cos(yaw)
      const sz = -Math.sin(yaw)
      const back = 0.5
      out.push({ x: fx * back + sx * k * 0.95, z: fz * back + sz * k * 0.95, yaw })
    }
  }
  return out
}

/* ---------------- 銅盆座（王上 7:27–39） ---------------- */
export function baseGeo() {
  const W = cz(4)
  const Hb = cz(3)
  const wr = cz(1.5) / 2 // 輪高一肘半
  const lift = wr * 1.35
  const g: THREE.BufferGeometry[] = []
  // 四角的立柱
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.push(new THREE.BoxGeometry(0.14, Hb - lift, 0.14).translate((sx * (W - 0.14)) / 2, lift + (Hb - lift) / 2, (sz * (W - 0.14)) / 2))
  // 四面的鑲板（7:28–29：鑲板在橫撐之間，上面有獅子、牛、基路伯）
  for (let s = 0; s < 4; s++) {
    const rot = (s * Math.PI) / 2
    const face: THREE.BufferGeometry[] = []
    face.push(new THREE.BoxGeometry(W - 0.2, Hb - lift - 0.1, 0.05).translate(0, lift + (Hb - lift) / 2, W / 2 - 0.06))
    for (const y of [lift + 0.06, Hb - 0.06, lift + (Hb - lift) / 2]) face.push(new THREE.BoxGeometry(W - 0.1, 0.09, 0.08).translate(0, y, W / 2 - 0.02))
    // 浮雕：兩個獅子形、一個牛形、基路伯的翅膀（簡化成凸塊）
    for (const [x, kind] of [[-0.62, 0], [0, 1], [0.62, 0]] as [number, number][]) {
      const yb = kind ? lift + (Hb - lift) * 0.26 : lift + (Hb - lift) * 0.74
      face.push(new THREE.SphereGeometry(0.17, 6, 4).scale(1.5, 0.75, 0.25).translate(x, yb, W / 2 - 0.02))
      face.push(new THREE.SphereGeometry(0.09, 5, 3).scale(1, 1, 0.3).translate(x + 0.24, yb + 0.08, W / 2 - 0.02))
      face.push(new THREE.SphereGeometry(0.15, 6, 4).scale(1.6, 0.6, 0.2).translate(x, yb + (kind ? 0.4 : -0.38), W / 2 - 0.02))
    }
    // 花環（7:29 垂下來的花樣）
    face.push(new THREE.TorusGeometry(0.45, 0.025, 4, 12, Math.PI).rotateZ(Math.PI).translate(0, Hb - 0.12, W / 2 + 0.01))
    g.push(...face.map((f) => f.rotateY(rot)))
  }
  // 頂上的圓座與盆（盆徑 4 肘、容 40 罷特，7:38）
  g.push(new THREE.CylinderGeometry(W * 0.32, W * 0.4, 0.28, 24).translate(0, Hb + 0.14, 0))
  g.push(lathe(smoothProfile([[0.05, Hb + 0.28], [W * 0.3, Hb + 0.32], [W * 0.46, Hb + 0.55], [W * 0.5, Hb + 0.86], [W * 0.52, Hb + 0.9], [W * 0.48, Hb + 0.9], [W * 0.44, Hb + 0.6], [W * 0.26, Hb + 0.38], [0.05, Hb + 0.34]], 16), 36))
  // 輪子與軸（7:30–33，像車輪：有輞、輻、轂）
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const wheel: THREE.BufferGeometry[] = []
      wheel.push(new THREE.TorusGeometry(wr - 0.04, 0.045, 6, 20))
      for (let k = 0; k < 6; k++) wheel.push(new THREE.CylinderGeometry(0.022, 0.022, wr * 2 - 0.1, 5).rotateZ((k * Math.PI) / 6))
      wheel.push(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 10).rotateX(Math.PI / 2))
      g.push(...wheel.map((w) => w.rotateY(Math.PI / 2).translate((sx * W) / 2 + sx * 0.1, wr, (sz * W) / 2 - sz * wr * 0.9)))
    }
    g.push(new THREE.CylinderGeometry(0.035, 0.035, W + 0.25, 6).rotateZ(Math.PI / 2).translate(0, wr, (sx * W) / 2 - sx * wr * 0.9))
  }
  return merge(g)
}

/* ---------------- 銅祭壇（代下 4:1） ---------------- */
export function altarGeo() {
  const S = cz(20)
  const H = cz(10)
  const g: THREE.BufferGeometry[] = []
  const t = 0.35
  // 四面的壁（中空，裡面是柴與火）
  for (let s = 0; s < 4; s++) g.push(rbox(S, H, t, 0.06).translate(0, H / 2, S / 2 - t / 2).rotateY((s * Math.PI) / 2))
  // 下段的台階狀基座（結 43:13–17 的層次，推測）與中腰的突出邊
  g.push(rbox(S + 0.8, 0.9, S + 0.8, 0.08).translate(0, 0.45, 0))
  g.push(rbox(S + 0.4, 0.35, S + 0.4, 0.06).translate(0, H * 0.48, 0))
  // 網狀的銅格（出 27:4 的樣式，推測）
  for (let s = 0; s < 4; s++) {
    for (let k = -14; k <= 14; k++) g.push(new THREE.BoxGeometry(0.05, H * 0.32, 0.05).translate((k * S) / 30, H * 0.65, S / 2 + 0.02).rotateY((s * Math.PI) / 2))
    g.push(new THREE.BoxGeometry(S, 0.06, 0.06).translate(0, H * 0.8, S / 2 + 0.03).rotateY((s * Math.PI) / 2))
  }
  // 頂緣與四角的角（王上 1:50；2:28）
  g.push(rbox(S + 0.2, 0.22, S + 0.2, 0.05).translate(0, H - 0.11, 0).scale(1, 1, 1))
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const horn = lathe(smoothProfile([[0.32, 0], [0.3, 0.3], [0.22, 0.55], [0.1, 0.72], [0, 0.78]], 10), 10)
    g.push(horn.translate((sx * (S - 0.6)) / 2, H, (sz * (S - 0.6)) / 2))
  }
  return merge(g)
}

/* ---------------- 兩個基路伯（王上 6:23–28） ---------------- */
/**
 * 一個基路伯：橄欖木雕刻、包金（6:23、28）。高 10 肘，站立、臉向殿（代下 3:10–13，向東 +x），頭微微低向約櫃；
 * 兩個翅膀各 5 肘（從身體中線量到翅尖），水平張開：外翅碰牆、內翅在殿中與另一個基路伯的翅膀相接（6:27）。
 * 造型參考同時期近東的有翼人形（腓尼基象牙雕、艾因達拉神廟）：長袍、寬肩、層層的羽毛——屬重建推測。
 * 頭頂約 9.3 肘、翅膀上緣最高 10 肘。z 方向是翼展；以 side = ±1 表示外翅朝 +z 或 -z（由呼叫端翻轉）。
 */
export function cherubGeo() {
  const g: THREE.BufferGeometry[] = []
  const H = cz(10)
  const k = H / 5.25 // 模型以 10 肘 = 5.25 m 為準
  // ---- 長袍：寬肩、收腰、下擺微張；直條的衣褶（餘弦起伏），正面平、側面窄 ----
  const robe = lathe(
    smoothProfile(
      [
        [0.0, 0],
        [0.66, 0.0],
        [0.66, 0.1],
        [0.6, 0.6],
        [0.52, 1.5],
        [0.48, 2.2],
        [0.52, 2.75],
        [0.6, 3.2],
        [0.66, 3.55],
        [0.58, 3.78],
        [0.3, 3.92],
        [0.16, 3.98],
        [0, 4.0],
      ],
      40,
    ),
    48,
  )
  {
    const p = robe.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const y = p.getY(i)
      const z = p.getZ(i)
      const a = Math.atan2(z, x)
      // 衣褶：腰以下才有，越往下越深
      const fold = y < 2.4 ? (1 + 0.035 * Math.cos(a * 18) * Math.min(1, (2.4 - y) / 1.2)) : 1
      // 前後扁、左右寬（肩膀），正面（+x）稍平
      p.setX(i, x * 0.72 * fold * (x > 0 ? 0.92 : 1))
      p.setZ(i, z * 1.08 * fold)
    }
    robe.computeVertexNormals()
  }
  g.push(robe)
  // 腰帶與垂下的帶子、領口、下擺的滾邊
  g.push(new THREE.TorusGeometry(0.5, 0.05, 8, 40).rotateX(Math.PI / 2).scale(0.72, 1, 1.08).translate(0, 2.25, 0))
  for (const dz of [-0.08, 0.08]) g.push(rbox(0.04, 1.3, 0.12, 0.015).translate(0.36, 1.55, dz))
  g.push(new THREE.TorusGeometry(0.62, 0.04, 6, 48).rotateX(Math.PI / 2).scale(0.72, 1, 1.08).translate(0, 0.14, 0))
  g.push(new THREE.TorusGeometry(0.2, 0.04, 6, 24).rotateX(Math.PI / 2).translate(0, 3.93, 0))
  // 腳：從袍下露出腳尖（代下 3:13「是站立的」）
  for (const sz of [-1, 1]) g.push(rbox(0.36, 0.14, 0.2, 0.06).translate(0.42, 0.07, sz * 0.2))
  // ---- 頭：脖子、蛋形的頭、額與眉骨、鼻、下巴；頭髮在後面分層披到肩上 ----
  const bow = 0.14 // 低頭
  const head: THREE.BufferGeometry[] = []
  head.push(new THREE.CylinderGeometry(0.15, 0.19, 0.4, 16).translate(0, 4.12, 0))
  head.push(new THREE.SphereGeometry(0.3, 24, 18).scale(1.05, 1.22, 0.9).translate(0.02, 4.52, 0))
  head.push(new THREE.CapsuleGeometry(0.035, 0.26, 3, 8).rotateX(Math.PI / 2).translate(0.27, 4.62, 0)) // 眉骨
  head.push(new THREE.ConeGeometry(0.06, 0.2, 8).rotateZ(-Math.PI / 2 - 0.25).translate(0.34, 4.5, 0)) // 鼻
  head.push(new THREE.SphereGeometry(0.07, 10, 8).scale(0.9, 0.8, 1.3).translate(0.25, 4.25, 0)) // 下巴
  head.push(new THREE.CapsuleGeometry(0.018, 0.08, 3, 6).rotateX(Math.PI / 2).translate(0.32, 4.37, 0)) // 唇
  for (const sz of [-1, 1]) head.push(new THREE.SphereGeometry(0.045, 8, 6).scale(0.6, 0.7, 1.3).translate(0.3, 4.56, sz * 0.11)) // 眼
  // 頭髮：後面四層捲髮（近東浮雕的樣式），額前一條髮帶
  for (let r = 0; r < 4; r++)
    for (let c = -3; c <= 3; c++) head.push(new THREE.SphereGeometry(0.075, 8, 6).translate(-0.22 - r * 0.03, 4.6 - r * 0.16, c * 0.07))
  head.push(new THREE.TorusGeometry(0.31, 0.03, 6, 32).rotateX(Math.PI / 2).scale(1.06, 1, 0.92).translate(0.01, 4.72, 0))
  const hm = merge(head)
  hm.translate(0, -4.1, 0).rotateZ(-bow).translate(0, 4.1, 0)
  g.push(hm)
  // ---- 手臂：上臂垂在身旁，前臂向前、手掌向上，像在敬拜中侍立 ----
  for (const sz of [-1, 1]) {
    g.push(new THREE.CapsuleGeometry(0.11, 0.85, 4, 10).rotateX(sz * 0.12).translate(0.02, 3.15, sz * 0.62))
    g.push(new THREE.CapsuleGeometry(0.095, 0.55, 4, 10).rotateZ(-Math.PI / 2 + 0.25).translate(0.36, 2.72, sz * 0.6))
    g.push(new THREE.SphereGeometry(0.1, 12, 8).scale(1.3, 0.45, 0.9).translate(0.72, 2.83, sz * 0.58))
    // 袖口
    g.push(new THREE.TorusGeometry(0.11, 0.025, 6, 16).rotateY(Math.PI / 2).rotateZ(0.25).translate(0.58, 2.79, sz * 0.6))
  }
  // ---- 翅膀 ----
  const L = cz(5) // 從身體中線到翅尖
  const root = 0.34 // 翅根在肩後的 |z|
  const wing = (side: number) => {
    const feathers: THREE.BufferGeometry[] = []
    // 上緣：從肩後（y 3.85）往外略升、到翅尖前收；往前（+x）微彎成篷
    const top = (s: number) => new THREE.Vector3(-0.12 + 0.32 * Math.pow(s, 1.4), 3.85 + 1.4 * Math.sin(s * Math.PI * 0.62) - 0.25 * s * s, side * (root + (L - root) * s))
    // 羽毛的方向：翅根往下垂，翅尖往外斜
    const dir = (s: number) => new THREE.Vector3(0, -Math.cos(s * 1.15), side * Math.sin(s * 1.15)).normalize()
    const rows = [
      { o: 0.0, len: () => 0.42, n: 18, w: 0.2, dx: 0.06 },
      { o: 0.3, len: () => 0.62, n: 15, w: 0.24, dx: 0.04 },
      { o: 0.72, len: (s: number) => 1.05 + 0.75 * s, n: 12, w: 0.27, dx: 0.02 },
    ]
    const nrm = new THREE.Vector3(1, 0, 0)
    for (const row of rows) {
      for (let i = 0; i < row.n; i++) {
        const sp = (i + 0.5) / row.n
        const s = row === rows[2] ? 0.04 + sp * 0.96 : sp * 0.97
        const T = top(s)
        const d = dir(s)
        const len = row.len(s) * (row === rows[0] ? 1 : 1 - 0.15 * Math.abs(sp - 0.5))
        const c = T.clone().addScaledVector(d, row.o + len / 2)
        c.x += row.dx + 0.01 * (i % 2)
        // 本地：x = 寬、y = 長（沿 d）、z = 厚（朝 +x）
        const u = d.clone()
        const wv = new THREE.Vector3().crossVectors(u, nrm).normalize()
        const n2 = new THREE.Vector3().crossVectors(wv, u).normalize()
        const f = new THREE.SphereGeometry(1, 10, 6)
        // 羽毛：尖端較窄（上寬下尖的卵形）
        const pp = f.attributes.position
        for (let j = 0; j < pp.count; j++) {
          const yy = pp.getY(j)
          const taper = 1 - 0.35 * Math.max(0, -yy)
          pp.setX(j, pp.getX(j) * taper)
        }
        f.scale(row.w / 2, len / 2, 0.035)
        // 羽軸：一條淺淺的脊
        f.applyMatrix4(new THREE.Matrix4().makeBasis(wv, u.clone().negate(), n2.clone().negate()).setPosition(c)) // 行列式 +1（不鏡射，正面朝外）
        feathers.push(f)
      }
    }
    // 翅膀的底板（從上緣到飛羽的末端），兩面都畫，避免羽毛之間透光
    const pos: number[] = []
    const N = 16
    const strip: [THREE.Vector3, THREE.Vector3][] = []
    for (let i = 0; i <= N; i++) {
      const s = i / N
      const T = top(s)
      const B = T.clone().addScaledVector(dir(s), 0.72 + (1.05 + 0.75 * s) * 0.82)
      T.x -= 0.03
      B.x -= 0.03
      strip.push([T, B])
    }
    for (let i = 0; i < N; i++) {
      const [a, b2] = strip[i]
      const [c, d] = strip[i + 1]
      for (const t of [
        [a, b2, c],
        [c, b2, d],
        [a, c, b2],
        [c, d, b2],
      ])
        for (const v of t) pos.push(v.x, v.y, v.z)
    }
    const plate = new THREE.BufferGeometry()
    plate.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    plate.computeVertexNormals()
    // 翅膀前緣的「肩」：一條圓潤的骨（覆羽之上）
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 8 }, (_, i) => top(i / 7).add(new THREE.Vector3(0.04, 0.02, 0))))
    const bone = new THREE.TubeGeometry(curve, 24, 0.07, 8, false)
    return [...feathers, plate, bone]
  }
  g.push(...wing(1), ...wing(-1))
  const m = merge(g)
  m.scale(k, k, 1) // 高度依 10 肘縮放；翼展維持 5 肘（翅尖碰牆）
  m.computeBoundingSphere()
  return m
}

/** 至聖所前的金鍊子（王上 6:21）：幾條下垂的鍊子 */
export function chainsGeo(x: number, y: number, half: number) {
  const g: THREE.BufferGeometry[] = []
  for (let c = 0; c < 3; c++) {
    const n = 40
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1)
      const z = -half + t * half * 2
      const sag = Math.sin(t * Math.PI) * (0.6 + c * 0.35)
      const link = new THREE.TorusGeometry(0.04, 0.012, 4, 8)
      if (i % 2) link.rotateY(Math.PI / 2)
      g.push(place(link, [x + 0.05 + c * 0.04, y - c * 0.22 - sag, z]))
    }
  }
  return merge(g)
}

/**
 * 簡化的金燈臺（肘為單位，和 components/sacred 的 buildLampstand 同尺寸、同燈位）：手機與中低畫質用。
 * 完整版一座約五萬個三角形，十座就超過手機預算；這個版本約三千個。
 */
export function lampLite(flames: { p: [number, number, number] }[]) {
  const Y_TOP = 2.95
  const g: THREE.BufferGeometry[] = []
  g.push(lathe([[0, 0.07], [0.5, 0.07], [0.53, 0.1], [0.42, 0.14], [0.36, 0.19], [0.2, 0.25], [0.12, 0.34], [0.1, 0.4], [0.06, 0.46]], 20))
  g.push(lathe([[0.05, 0.44], [0.046, 1.6], [0.042, Y_TOP]], 8))
  for (const y of [0.78, 1.28, 1.6, Y_TOP - 0.26]) g.push(lathe([[0.04, -0.06], [0.085, -0.02], [0.09, 0.02], [0.07, 0.05], [0.04, 0.07]], 10).translate(0, y, 0))
  for (const R of [0.42, 0.78, 1.14]) {
    for (const side of [-1, 1]) {
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= 10; i++) {
        const t = i / 10
        pts.push(new THREE.Vector3(side * R * Math.sin((t * Math.PI) / 2), Y_TOP - R * 0.95 * Math.cos((t * Math.PI) / 2), 0))
      }
      const c = new THREE.CatmullRomCurve3(pts)
      g.push(new THREE.TubeGeometry(c, 14, 0.034, 6))
      for (const t of [0.34, 0.6, 0.84]) {
        const p = c.getPointAt(t)
        g.push(new THREE.SphereGeometry(0.06, 8, 5).scale(1, 1.3, 1).translate(p.x, p.y, p.z))
      }
    }
    g.push(new THREE.SphereGeometry(0.085, 10, 6).translate(0, Y_TOP - R * 0.95, 0))
  }
  // 七盞燈
  for (const f of flames) g.push(lathe([[0.0, -0.06], [0.07, -0.05], [0.1, -0.01], [0.09, 0.01]], 10).translate(f.p[0], f.p[1] - 0.012, f.p[2]))
  return merge(g)
}
