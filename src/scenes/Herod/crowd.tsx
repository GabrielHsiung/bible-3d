/**
 * H-4 逾越節的人潮。
 *
 * 遠景：InstancedMesh 的簡化人形（袍子、條紋、頭巾、手臂），會走動、成群站著。
 * 近處：玩家身邊 ~20 m 內的人由「替身」接手——同一個位置換成 people/ 的程序人物（臉、手、衣褶、動作），
 *       簡化人形用逐像素抖動（alpha hash）淡出，離開時先淡入再撤下替身，所以不會突然出現或消失。
 *
 * 不會突然消失的其他處理：
 *   - 人數在進場時依畫質決定一次，畫質自動調整時不再重建（以前重建會讓全部人瞬間換位、少掉一半）
 *   - 台階與通道的人流是一條封閉的環路（右邊上、左邊下，米多特 2:2），不再從終點瞬移回起點
 *   - InstancedMesh 不做視錐剔除（frustumCulled = false），包圍球不會過期
 */
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Person, STYLES, type Action, type PersonStyle } from '../../components/Person'
import { useStore } from '../../store'
import { AZ, DG, MOUNT, PRIEST_LINE, SOREG, STAIR_TOP_Z, TUNNEL_N, WC, Y1, Y2, cx, cz, eastX, southZ } from './data'
import { surfaceY } from './terrain'

/* ---------------- 一世紀的衣著顏色 ---------------- */
/** 大多是未染色的羊毛與亞麻（米白、灰褐、淺褐）、黑山羊毛的深褐；靛藍、茜草紅只有少數 */
export const UNDYED = ['#e8e0cd', '#ddd3bc', '#d2c5a8', '#c7b896', '#bcaa88', '#ece6d8', '#b09d7e', '#a38f72', '#8d7a60', '#d8cdb5', '#cabd9f', '#71604c', '#5d5248', '#9b8a74']
const DYED = ['#3d5274', '#7a3b33', '#8f6a3a']
export function robeColor(i: number) {
  const h = ((i * 2654435761) >>> 0) / 4294967296
  return h < 0.07 ? DYED[i % DYED.length] : UNDYED[(i * 7 + (i >> 2)) % UNDYED.length]
}
const SKIN = ['#b07a52', '#a06c48', '#c08a62', '#8e5e3e', '#b98660', '#9c6644']

/** 近處替身的衣著（以未染色為主；條紋外袍、少數染色的頭巾或外袍） */
export const HEROD_STYLES: PersonStyle[] = [
  { kind: 'man', robe: '#ddd3bc', sash: '#6a5040', head: '#e4dccb', mantle: '#8a7558', stripe: '#3a2e24', beard: true },
  { kind: 'man', robe: '#d2c5a8', sash: '#4a3a2c', head: '#cfc2a4', mantle: '#5d5248', stripe: '#d8ccb2', beard: true },
  { kind: 'man', robe: '#e8e0cd', sash: '#8a6a3a', head: '#b09d7e', mantle: '#a38f72', stripe: '#3d5274', beard: true },
  { kind: 'woman', robe: '#c7b896', sash: '#8a6a3a', head: '#e8e0cd' },
  { kind: 'woman', robe: '#8d7a60', sash: '#d2c5a8', head: '#d8cdb5' },
  { kind: 'woman', robe: '#3d5274', sash: '#c7b896', head: '#e4dccb' },
  { kind: 'elder', robe: '#ece6d8', sash: '#5d5248', head: '#f0ebe0', mantle: '#71604c', stripe: '#e8e0cd', beard: true },
  { kind: 'man', robe: '#bcaa88', sash: '#7a3b33', head: '#ddd3bc', mantle: '#ece6d8', stripe: '#3a2e24', beard: true },
  { kind: 'child', robe: '#d8cdb5', sash: '#7a3b33', head: '#000000' },
  { kind: 'woman', robe: '#a38f72', sash: '#3d5274', head: '#7a3b33' },
  { kind: 'girl', robe: '#d2c5a8', sash: '#3d5274', head: '#c7b896' },
  { kind: 'man', robe: '#cabd9f', sash: '#3a3028', head: '#a38f72', mantle: '#4a4038', stripe: '#cabd9f', beard: true },
]

/**
 * 近處替身的角色：朝聖者（男、女、老人、孩子，拿杖的旅人）、商人（染色的外袍、腰帶、在談價錢）、
 * 利未人（殿的守門者，拿杖）、祭司（細麻衣、裹頭巾，在外院教導或走過）。依個體所在的區域挑選：
 * 市集附近多商人，矮欄與門前多利未人，其餘多是朝聖者。
 */
type Cat = 'pilgrim' | 'merchant' | 'levite' | 'priest'
interface Cast {
  style: PersonStyle
  cat: Cat
  /** 站著時的動作 */
  acts: Action[]
}
const CAST: Cast[] = [
  { style: HEROD_STYLES[0], cat: 'pilgrim', acts: ['idle', 'talk', 'pray'] },
  { style: HEROD_STYLES[3], cat: 'pilgrim', acts: ['idle', 'talk'] },
  { style: { kind: 'man', robe: '#d2c5a8', sash: '#4a3a2c', head: '#cfc2a4', mantle: '#71604c', stripe: '#d8ccb2', beard: true }, cat: 'pilgrim', acts: ['staff'] },
  { style: { kind: 'man', robe: '#e2d8c2', sash: '#c49a4a', head: '#8b6b45', mantle: '#7a3b33', stripe: '#c49a4a', beard: true }, cat: 'merchant', acts: ['talk', 'receive', 'talk'] },
  { style: STYLES.levite, cat: 'levite', acts: ['staff', 'idle'] },
  { style: HEROD_STYLES[6], cat: 'pilgrim', acts: ['pray', 'idle'] },
  { style: HEROD_STYLES[8], cat: 'pilgrim', acts: ['idle'] },
  { style: { kind: 'woman', robe: '#3d5274', sash: '#c7b896', head: '#e4dccb' }, cat: 'pilgrim', acts: ['jar', 'idle'] },
  { style: { kind: 'man', robe: '#bcaa88', sash: '#2c4a7a', head: '#ddd3bc', mantle: '#3d5274', stripe: '#e8e0cd', beard: true }, cat: 'merchant', acts: ['talk', 'reach'] },
  { style: STYLES.priest, cat: 'priest', acts: ['teach', 'idle'] },
  { style: HEROD_STYLES[11], cat: 'pilgrim', acts: ['talk', 'idle'] },
  { style: { ...STYLES.levite, mantle: '#5d5248', stripe: '#e8e0cd' }, cat: 'levite', acts: ['idle', 'staff'] },
  { style: HEROD_STYLES[9], cat: 'pilgrim', acts: ['idle', 'talk'] },
  { style: HEROD_STYLES[10], cat: 'pilgrim', acts: ['idle'] },
  { style: HEROD_STYLES[7], cat: 'pilgrim', acts: ['staff', 'idle'] },
  { style: HEROD_STYLES[4], cat: 'pilgrim', acts: ['jar', 'talk'] },
]

/** 區域 → 想要的角色 */
function regionCat(x: number, z: number): Cat {
  // 市集（皇家柱廊前的兌換桌、鴿籠、羊圈）
  if (z > 120 && z < 175 && x > 10 && x < 125) return 'merchant'
  // 矮欄、赫爾的台階與門前（利未人看守）
  if (x > cx(SOREG.w) - 12 && x < cx(SOREG.e) + 12 && Math.abs(z) < cz(SOREG.half) + 12) return 'levite'
  return 'pilgrim'
}

/* ---------------- 遠景人形 ---------------- */
function figureGeo(lod: 0 | 1 = 0) {
  // 袍子（車旋 10 段），顏色帶條紋（肩上垂下的兩道深色條紋、下襬的邊）
  const prof: [number, number][] = [
    [0.001, 0],
    [0.27, 0.02],
    [0.255, 0.35],
    [0.23, 0.75],
    [0.205, 1.05],
    [0.225, 1.3],
    [0.17, 1.42],
    [0.06, 1.47],
    [0.001, 1.47],
  ]
  const far = lod === 1
  const pr = far ? prof.filter((_, i) => i !== 2 && i !== 5) : prof
  const robe = new THREE.LatheGeometry(pr.map(([x, y]) => new THREE.Vector2(x, y)), far ? 6 : 10).toNonIndexed()
  robe.scale(1, 1, 0.74)
  const hood = new THREE.SphereGeometry(0.128, far ? 6 : 8, far ? 2 : 4, 0, Math.PI * 2, 0, Math.PI * 0.6).translate(0, 1.565, -0.014).toNonIndexed()
  const arms = far ? [] : [-1, 1].map((s) => new THREE.CylinderGeometry(0.06, 0.07, 0.62, 5).rotateZ(s * 0.12).translate(s * 0.235, 1.07, 0.02).toNonIndexed())
  const parts = [robe, hood, ...arms]
  const head = new THREE.SphereGeometry(0.1, far ? 5 : 7, far ? 3 : 5).scale(0.95, 1.12, 1).translate(0, 1.555, 0.012).toNonIndexed()
  const handG = far ? [] : [-1, 1].map((s) => new THREE.SphereGeometry(0.045, 5, 3).translate(s * 0.27, 0.76, 0.03).toNonIndexed())
  const merge = (gs: THREE.BufferGeometry[], colorOf: (x: number, y: number, z: number) => number) => {
    let n = 0
    for (const g of gs) n += g.attributes.position.count
    const pos = new Float32Array(n * 3)
    const col = new Float32Array(n * 3)
    let o = 0
    for (const g of gs) {
      pos.set(g.attributes.position.array as Float32Array, o * 3)
      o += g.attributes.position.count
    }
    for (let i = 0; i < n; i++) {
      const v = colorOf(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.computeVertexNormals()
    return g
  }
  const body = merge(parts, (x, y, z) => {
    const a = Math.atan2(x, z)
    // 兩道條紋（clavi）、下襬邊、腰帶
    const stripe = y > 0.2 && y < 1.4 && (Math.abs(Math.abs(a) - 0.42) < 0.12 || Math.abs(Math.abs(a) - 2.7) < 0.12)
    const hem = y < 0.12
    const belt = y > 0.86 && y < 0.95
    return stripe ? 0.55 : hem ? 0.72 : belt ? 0.62 : y > 1.5 ? 1.08 : 1
  })
  const skin = merge([head, ...handG], () => 1)
  // 外袍（himation）：披在肩上、從背後包到一側，前面敞開；近的一層才有，顏色另外指定（與內袍不同）
  let mantle: THREE.BufferGeometry | null = null
  if (!far) {
    const mp: [number, number][] = [
      [0.285, 0.42],
      [0.27, 0.7],
      [0.245, 1.0],
      [0.25, 1.28],
      [0.2, 1.4],
      [0.13, 1.47],
    ]
    const m = new THREE.LatheGeometry(mp.map(([x, y]) => new THREE.Vector2(x + 0.018, y)), 12, Math.PI * 0.62, Math.PI * 1.55).toNonIndexed()
    m.scale(1, 1, 0.78)
    // 下緣斜斜的（一側長一側短），並往外翻一點
    const pa = m.attributes.position
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i)
      const y = pa.getY(i)
      if (y < 0.5) pa.setY(i, y + Math.max(0, x) * 0.5)
    }
    mantle = merge([m], (x, y) => {
      // 外袍邊的條紋與流蘇的位置（民 15:38 的繸子；深色）
      const edge = y < 0.47 + Math.max(0, x) * 0.5 + 0.05
      return edge ? 0.62 : 1
    })
  }
  return { body, skin, mantle }
}

/** 逐像素抖動淡出（alpha hash）：每個個體一個 aFade（0 看不見、1 完整） */
function fadeMaterial(p: THREE.MeshStandardMaterialParameters) {
  const m = new THREE.MeshStandardMaterial(p)
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFade = aFade;')
    s.fragmentShader =
      'varying float vFade;\n' +
      s.fragmentShader.replace(
        'void main() {',
        'void main() {\n  if (vFade < 0.999 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) > vFade) discard;',
      )
  }
  m.customProgramCacheKey = () => 'herod-fade'
  return m
}

const inMount = (x: number, z: number, m = 4) => {
  const [nw, ne, , sw] = MOUNT
  return z > Math.max(nw[1], ne[1]) + m && z < southZ(x) - m && x > nw[0] + ((sw[0] - nw[0]) * (z - nw[1])) / (sw[1] - nw[1]) + m && x < eastX(z) - m
}
// 內院（矮欄以內）與通道露天段不能走
const blocked = (x: number, z: number) =>
  (x > cx(SOREG.w) - 2 && x < cx(SOREG.e) + 2 && Math.abs(z) < cz(SOREG.half) + 2) || (Math.abs(x - DG.x) < DG.half + 1.5 && z > TUNNEL_N - 1)
const segBlocked = (ax: number, az: number, bx: number, bz: number) => {
  for (let t = 0.05; t < 1; t += 0.05) if (blocked(ax + (bx - ax) * t, az + (bz - az) * t)) return true
  return false
}

interface Agent {
  x: number
  y: number
  z: number
  tx: number
  tz: number
  sp: number
  ph: number
  yaw: number
  /** 0 外院走動 1 站著 2 沿環路（台階、通道） */
  kind: 0 | 1 | 2
  s: number
  lane: number
  moving: boolean
  /** 簡化人形的可見度（被替身接手時淡出） */
  fade: number
  proxy: number
  act: Action
}

/**
 * 朝聖環路：右邊（東側）從下城往上，經南側台階、雙門東道、通道上到外院，在外院轉一圈，
 * 再從左邊（西側）通道與台階下去，在下城遠處繞回來。封閉環路，沒有瞬移。
 */
const LOOP: [number, number][] = (() => {
  const up = DG.x + 3.2
  const dn = DG.x - 3.2
  return [
    [up + 1, 440],
    [up + 1, 300],
    [up, 262],
    [up, STAIR_TOP_Z],
    [up, southZ(DG.x) + 1],
    [up, TUNNEL_N],
    [up + 4, 140],
    [DG.x + 6, 128],
    [DG.x - 6, 128],
    [dn - 4, 140],
    [dn, TUNNEL_N],
    [dn, southZ(DG.x) + 1],
    [dn, STAIR_TOP_Z],
    [dn, 262],
    [dn - 1, 300],
    [dn - 1, 440],
    [DG.x, 452],
  ]
})()
const segLen = LOOP.map((p, i) => {
  const q = LOOP[(i + 1) % LOOP.length]
  return Math.hypot(q[0] - p[0], q[1] - p[1])
})
const loopLen = segLen.reduce((a, b) => a + b, 0)
function loopAt(s: number): [number, number, number, number] {
  let d = ((s % loopLen) + loopLen) % loopLen
  for (let i = 0; i < LOOP.length; i++) {
    if (d <= segLen[i]) {
      const p = LOOP[i]
      const q = LOOP[(i + 1) % LOOP.length]
      const t = d / segLen[i]
      return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, (q[0] - p[0]) / segLen[i], (q[1] - p[1]) / segLen[i]]
    }
    d -= segLen[i]
  }
  return [LOOP[0][0], LOOP[0][1], 0, -1]
}

const IDLE_ACTS: Action[] = ['idle', 'talk', 'idle', 'pray', 'talk', 'idle']
const PROXY_N: Record<string, number> = { high: 12, medium: 9, low: 4 }
const R_IN = 19
const R_OUT = 25

export function Crowd() {
  // 進場時決定一次（畫質自動調整時不重建，人不會瞬間換位或消失）
  const [quality] = useState(() => useStore.getState().quality)
  const n = quality === 'high' ? 1.0 : quality === 'medium' ? 0.65 : 0.35
  const nProxy = PROXY_N[quality] ?? 10
  const { agents, lods } = useMemo(() => {
    let sd = 4242
    const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296)
    const agents: Agent[] = []
    const pick = (): [number, number] => {
      for (let k = 0; k < 60; k++) {
        const x = -140 + r() * 310
        const z = r() < 0.55 ? 60 + r() * 150 : -250 + r() * 460
        if (inMount(x, z) && !blocked(x, z)) return [x, z]
      }
      return [0, 150]
    }
    const add = (a: Partial<Agent> & { x: number; z: number; y: number; kind: 0 | 1 | 2 }) =>
      agents.push({ tx: a.x, tz: a.z, sp: 0.95 + r() * 0.45, ph: r() * 10, yaw: r() * 6.28, s: 0, lane: 0, moving: false, fade: 1, proxy: -1, act: IDLE_ACTS[agents.length % IDLE_ACTS.length], ...a })
    for (let i = 0; i < Math.round(760 * n); i++) {
      const [x, z] = pick()
      add({ x, z, y: 0, kind: 0 })
    }
    // 成群站著的人：家族（大人圍著、孩子在中間）、聽講的、排隊換錢的
    for (let gI = 0; gI < Math.round(80 * n); gI++) {
      const [x, z] = pick()
      const k = 3 + Math.floor(r() * 6)
      for (let j = 0; j < k; j++) {
        const a = (j / k) * Math.PI * 2 + r() * 0.4
        const rr = 0.8 + r() * 0.6
        const px = x + Math.cos(a) * rr
        const pz = z + Math.sin(a) * rr
        if (!inMount(px, pz) || blocked(px, pz)) continue
        add({ x: px, z: pz, y: 0, kind: 1, yaw: Math.atan2(x - px, z - pz) })
      }
    }
    // 婦女院、以色列人院
    const wx0 = cx(WC.w) + 8
    const wx1 = cx(WC.e) - 9
    const wz = cz(WC.half) - 9
    for (let i = 0; i < Math.round(240 * n); i++) {
      const x = wx0 + r() * (wx1 - wx0)
      const z = -wz + r() * wz * 2
      if (x < cx(WC.w) + 18 && Math.abs(z) < 15) continue // 十五級台階前留空
      if ((x < wx0 + 13 || x > wx1 - 13) && Math.abs(z) > wz - 13) continue
      if (Math.abs(z) < 3 || Math.abs(z - (wz + 9) + 6) < 3 || Math.abs(z + (wz + 9) - 6) < 3) continue // 通道
      add({ x, z, y: Y1, kind: 1, yaw: -Math.PI / 2 + (r() - 0.5) * 1.2 })
    }
    for (let i = 0; i < Math.round(70 * n); i++) {
      const x = cx(PRIEST_LINE) + 1.4 + r() * (cx(AZ.e) - cx(PRIEST_LINE) - 3.5)
      const z = -cz(AZ.half) + 4 + r() * (cz(AZ.half) * 2 - 8)
      if (Math.abs(z) < 4) continue
      add({ x, z, y: Y2, kind: 1, yaw: -Math.PI / 2 + (r() - 0.5) * 0.4, act: 'pray' })
    }
    for (let i = 0; i < Math.round(240 * n); i++) add({ x: 0, z: 0, y: 0, kind: 2, s: r() * loopLen, lane: (r() - 0.5) * 3.2, sp: 0.85 + r() * 0.4 })
    return { agents, lods: [figureGeo(0), figureGeo(1)] }
  }, [n])

  const N = agents.length
  // 兩層細節：近（< 36 m，有手臂、會投影）與遠（簡化、不投影）。每一層的身體與頭共用一個淡出屬性
  const layers = useMemo(
    () =>
      lods.map((fg) => {
        const fade = new THREE.InstancedBufferAttribute(new Float32Array(N).fill(1), 1)
        fade.setUsage(THREE.DynamicDrawUsage)
        fg.body.setAttribute('aFade', fade)
        fg.skin.setAttribute('aFade', fade)
        fg.mantle?.setAttribute('aFade', fade)
        return { ...fg, fade }
      }),
    [lods, N],
  )
  const robeCol = useMemo(() => {
    const a = new Float32Array(N * 3)
    const b = new Float32Array(N * 3)
    const c = new THREE.Color()
    const m = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) {
      c.set(robeColor(i)).toArray(a, i * 3)
      c.set(SKIN[i % SKIN.length]).toArray(b, i * 3)
      // 外袍：多是較深的未染羊毛、黑山羊毛；少數有條紋或染色；約四分之一的人沒穿外袍（縮成 0）
      c.set(robeColor(i * 5 + 3)).multiplyScalar(0.78).toArray(m, i * 3)
    }
    return { robe: a, skin: b, mantle: m }
  }, [N])
  const refs = [useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null)]
  const mantleRef = useRef<THREE.InstancedMesh>(null)
  const bodyMat = useMemo(() => fadeMaterial({ roughness: 0.95, vertexColors: true }), [])
  const headMat = useMemo(() => fadeMaterial({ roughness: 0.7, vertexColors: true }), [])
  const mantleMat = useMemo(() => fadeMaterial({ roughness: 1, vertexColors: true, side: THREE.DoubleSide }), [])
  useEffect(() => {
    // 先建好 instanceColor
    const c = new THREE.Color(1, 1, 1)
    for (const r of [...refs, mantleRef]) if (r.current) for (let i = 0; i < N; i++) r.current.setColorAt(i, c)
  }, [N]) // eslint-disable-line react-hooks/exhaustive-deps

  // 替身（近處的程序人物）
  const proxies = useMemo(
    () =>
      Array.from({ length: nProxy }, (_, i) => ({
        agent: -1,
        leaving: false,
        style: CAST[i % CAST.length].style,
        cat: CAST[i % CAST.length].cat,
        acts: CAST[i % CAST.length].acts,
        seed: 300 + i * 7,
        speed: { current: 0 } as MutableRefObject<number>,
        action: { current: 'idle' } as MutableRefObject<Action>,
        group: null as THREE.Group | null,
      })),
    [nProxy],
  )
  const lastAssign = useRef(0)
  const rnd = useRef(99)
  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = state.clock.elapsedTime
    const meshes = refs.map((r) => r.current)
    if (meshes.some((m) => !m || !m.instanceColor)) return
    const [B0, H0, B1, H1] = meshes as THREE.InstancedMesh[]
    const M = mantleRef.current && mantleRef.current.instanceColor ? mantleRef.current : null
    const cam = state.camera.position
    const slot = [0, 0]
    const r = () => ((rnd.current = (rnd.current * 1664525 + 1013904223) >>> 0) / 4294967296)

    // ---- 指派替身（每 0.3 秒）----
    if (t - lastAssign.current > 0.3) {
      lastAssign.current = t
      for (const p of proxies) {
        if (p.agent < 0 || p.leaving) continue
        const a = agents[p.agent]
        if (Math.hypot(a.x - cam.x, a.z - cam.z) > R_OUT || Math.abs(a.y - cam.y) > 12) p.leaving = true
      }
      const free = proxies.filter((p) => p.agent < 0)
      if (free.length) {
        const cand: [number, number][] = []
        for (let i = 0; i < N; i++) {
          const a = agents[i]
          if (a.proxy >= 0) continue
          const d = Math.hypot(a.x - cam.x, a.z - cam.z)
          if (d < R_IN && Math.abs(a.y - cam.y) < 10) cand.push([d, i])
        }
        cand.sort((p, q) => p[0] - q[0])
        for (let k = 0; k < Math.min(free.length, cand.length); k++) {
          const i = cand[k][1]
          const want = regionCat(agents[i].x, agents[i].z)
          // 先找同區域角色的空替身，沒有就用任何一個
          let fi = free.findIndex((p) => p.cat === want)
          if (fi < 0) fi = 0
          const p = free.splice(fi, 1)[0]
          p.agent = i
          p.leaving = false
          agents[i].proxy = proxies.indexOf(p)
          agents[i].act = p.acts[(i * 7) % p.acts.length]
        }
      }
    }

    for (let i = 0; i < N; i++) {
      const a = agents[i]
      a.moving = false
      if (a.kind === 0) {
        const dx = a.tx - a.x
        const dz = a.tz - a.z
        const d = Math.hypot(dx, dz)
        if (d < 0.6) {
          for (let k = 0; k < 6; k++) {
            const nx = a.x + (r() - 0.5) * 90
            const nz = a.z + (r() - 0.5) * 90
            if (inMount(nx, nz) && !blocked(nx, nz) && !segBlocked(a.x, a.z, nx, nz)) {
              a.tx = nx
              a.tz = nz
              break
            }
          }
          a.ph = t + r() * 5
        } else if (t > a.ph) {
          const step = Math.min(d, a.sp * dt)
          a.x += (dx / d) * step
          a.z += (dz / d) * step
          // 轉身要時間（不瞬間轉向）
          const want = Math.atan2(dx, dz)
          let da = want - a.yaw
          while (da > Math.PI) da -= Math.PI * 2
          while (da < -Math.PI) da += Math.PI * 2
          a.yaw += da * Math.min(1, dt * 4)
          a.moving = true
        }
      } else if (a.kind === 2) {
        a.s += a.sp * dt
        const [px, pz, fx, fz] = loopAt(a.s)
        a.x = px - fz * a.lane
        a.z = pz + fx * a.lane
        a.y = surfaceY(a.x, a.z)
        const want = Math.atan2(fx, fz)
        let da = want - a.yaw
        while (da > Math.PI) da -= Math.PI * 2
        while (da < -Math.PI) da += Math.PI * 2
        a.yaw += da * Math.min(1, dt * 3)
        a.moving = true
      }
      // 淡入淡出
      const want = a.proxy >= 0 && !proxies[a.proxy].leaving ? 0 : 1
      a.fade += Math.sign(want - a.fade) * Math.min(Math.abs(want - a.fade), dt * 2.5)
      if (a.fade <= 0.001) continue // 完全由替身接手
      const L = (a.x - cam.x) ** 2 + (a.z - cam.z) ** 2 < 36 * 36 ? 0 : 1
      const si = slot[L]++
      const Bm = L ? B1 : B0
      const Hm = L ? H1 : H0
      const ba = Bm.instanceMatrix.array as Float32Array
      const ha = Hm.instanceMatrix.array as Float32Array
      ;(layers[L].fade.array as Float32Array)[si] = a.fade
      const bc = Bm.instanceColor!.array as Float32Array
      const hc = Hm.instanceColor!.array as Float32Array
      for (let j = 0; j < 3; j++) {
        bc[si * 3 + j] = robeCol.robe[i * 3 + j]
        hc[si * 3 + j] = robeCol.skin[i * 3 + j]
      }
      const o = si * 16
      const bob = a.moving ? Math.abs(Math.sin(t * 6 * a.sp + i)) * 0.03 : 0
      const sway = a.moving ? Math.sin(t * 3 * a.sp + i) * 0.03 : Math.sin(t * 0.6 + i) * 0.015
      const cs = Math.cos(a.yaw)
      const sn = Math.sin(a.yaw)
      const k = 0.92 + ((i * 37) % 17) / 100
      ba[o] = cs * k
      ba[o + 1] = sway * k
      ba[o + 2] = -sn * k
      ba[o + 3] = 0
      ba[o + 4] = -sway * cs * k
      ba[o + 5] = k
      ba[o + 6] = sway * sn * k
      ba[o + 7] = 0
      ba[o + 8] = sn * k
      ba[o + 9] = 0
      ba[o + 10] = cs * k
      ba[o + 11] = 0
      ba[o + 12] = a.x
      ba[o + 13] = a.y + bob
      ba[o + 14] = a.z
      ba[o + 15] = 1
      for (let j = 0; j < 16; j++) ha[o + j] = ba[o + j]
      if (L === 0 && M) {
        const ma = M.instanceMatrix.array as Float32Array
        const mc = M.instanceColor!.array as Float32Array
        // 約四分之一的人沒穿外袍：縮成 0
        const has = (i * 2654435761) % 4 !== 0 ? 1 : 0
        for (let j = 0; j < 16; j++) ma[o + j] = ba[o + j] * (j < 12 ? has : 1)
        for (let j = 0; j < 3; j++) mc[si * 3 + j] = robeCol.mantle[i * 3 + j]
      }
    }
    if (M) {
      M.count = slot[0]
      M.instanceMatrix.needsUpdate = true
      M.instanceColor!.needsUpdate = true
    }
    B0.count = H0.count = slot[0]
    B1.count = H1.count = slot[1]
    for (const m of meshes as THREE.InstancedMesh[]) {
      m.instanceMatrix.needsUpdate = true
      m.instanceColor!.needsUpdate = true
    }
    for (const l of layers) l.fade.needsUpdate = true

    // ---- 替身跟著個體走 ----
    for (const p of proxies) {
      const g = p.group
      if (!g) continue
      if (p.agent < 0) {
        g.visible = false
        continue
      }
      const a = agents[p.agent]
      // 離開：簡化人形完全淡入後才撤下替身
      if (p.leaving && a.fade >= 0.999) {
        a.proxy = -1
        p.agent = -1
        p.leaving = false
        g.visible = false
        continue
      }
      g.visible = true
      g.position.set(a.x, a.y, a.z)
      g.rotation.y = a.yaw
      p.speed.current = a.moving ? a.sp : 0
      p.action.current = a.moving ? 'walk' : a.act
    }
  })
  return (
    <>
      <instancedMesh ref={refs[0]} args={[layers[0].body, bodyMat, N]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={refs[1]} args={[layers[0].skin, headMat, N]} frustumCulled={false} />
      {layers[0].mantle && <instancedMesh ref={mantleRef} args={[layers[0].mantle, mantleMat, N]} castShadow receiveShadow frustumCulled={false} />}
      <instancedMesh ref={refs[2]} args={[layers[1].body, bodyMat, N]} receiveShadow frustumCulled={false} />
      <instancedMesh ref={refs[3]} args={[layers[1].skin, headMat, N]} frustumCulled={false} />
      {proxies.map((p, i) => (
        <group key={i} ref={(g) => void (p.group = g)} visible={false}>
          <Person style={p.style} speedRef={p.speed} actionRef={p.action} seed={p.seed} detail="high" />
        </group>
      ))}
    </>
  )
}
