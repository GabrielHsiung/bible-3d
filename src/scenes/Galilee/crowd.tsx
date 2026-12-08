/**
 * 迦百農的人群：街上走動的人、彼得家門口聚集的人（可 1:32–33「合城的人都聚集在門前」）、魚市與會堂前的人。
 *
 * 遠景：InstancedMesh 的簡化人形（袍子、條紋、頭巾、手臂）。人只在街道網上走（節點之間），不會穿牆。
 * 近處：玩家身邊約 20 m 內的人由「替身」接手（people/ 的程序人物），簡化人形用逐像素抖動淡出；離開時先淡入再撤下替身，
 * 所以不會突然出現或消失。人數在進場時決定一次，畫質自動調整時不重建；InstancedMesh 不做視錐剔除。
 */
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Person, type Action } from '../../components/Person'
import { useStore } from '../../store'
import { GAL_STYLES } from './life'
import { surfaceY } from './terrain'

const UNDYED = ['#d2c5a8', '#c7b896', '#bcaa88', '#b09d7e', '#a38f72', '#8d7a60', '#cabd9f', '#71604c', '#5d5248', '#9b8a74', '#7e6a54', '#d8cdb5', '#6a5a4a', '#b8a080']
const DYED = ['#3d5274', '#7a3b33', '#8f6a3a', '#5a4a6a']
function robeColor(i: number) {
  const h = ((i * 2654435761) >>> 0) / 4294967296
  return h < 0.14 ? DYED[i % DYED.length] : UNDYED[(i * 7 + (i >> 2)) % UNDYED.length]
}
const SKIN = ['#b07a52', '#a06c48', '#c08a62', '#8e5e3e', '#b98660', '#9c6644']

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
    return stripe ? 0.55 : hem ? 0.72 : belt ? 0.62 : y > 1.5 ? 0.78 : 1
  })
  const skin = merge([head, ...handG], () => 1)
  return { body, skin }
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
  m.customProgramCacheKey = () => 'galilee-fade'
  return m
}


/* ---------------- 街道網 ---------------- */
const XS = [-88, -60, -32, 0, 32.5, 60.5, 90]
const ZS = [-16.5, -48.5, -73]
const NODES: [number, number][] = []
const EDGES: number[][] = []
function node(x: number, z: number) {
  let i = NODES.findIndex(([a, b]) => Math.abs(a - x) < 0.1 && Math.abs(b - z) < 0.1)
  if (i < 0) {
    i = NODES.push([x, z]) - 1
    EDGES.push([])
  }
  return i
}
function link(a: number, b: number) {
  if (!EDGES[a].includes(b)) EDGES[a].push(b)
  if (!EDGES[b].includes(a)) EDGES[b].push(a)
}
for (const z of ZS) for (let i = 0; i < XS.length - 1; i++) link(node(XS[i], z), node(XS[i + 1], z))
for (const x of XS) for (let j = 0; j < ZS.length - 1; j++) link(node(x, ZS[j]), node(x, ZS[j + 1]))
link(node(0, -73), node(0, -84))
link(node(0, -84), node(-17, -86.5))
link(node(32.5, -73), node(46, -82))
link(node(-60, -73), node(-60, -104))
// 湖邊（碼頭、魚市前、沙灘）
for (const [x, z, to] of [[-60, -4, -60], [-20, -4.5, -32], [18, -4, 0], [70, -5, 60.5]] as const) link(node(x, z), node(to, -16.5))
link(node(-60, -4), node(-20, -4.5))
link(node(-20, -4.5), node(18, -4))
link(node(18, -4), node(70, -5))

interface Agent {
  x: number
  y: number
  z: number
  /** 目前要去的節點、上一個節點 */
  to: number
  from: number
  sp: number
  wait: number
  yaw: number
  lane: number
  /** 0 走動 1 站著 */
  kind: 0 | 1
  moving: boolean
  fade: number
  proxy: number
  act: Action
}

const IDLE_ACTS: Action[] = ['idle', 'talk', 'idle', 'talk', 'idle', 'pray']
const PROXY_N: Record<string, number> = { high: 12, medium: 9, low: 5 }
const R_IN = 19
const R_OUT = 25

export function Crowd() {
  const [quality] = useState(() => useStore.getState().quality)
  const n = quality === 'high' ? 1.0 : quality === 'medium' ? 0.65 : 0.4
  const nProxy = PROXY_N[quality] ?? 9
  const { agents, lods } = useMemo(() => {
    let sd = 777
    const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296)
    const agents: Agent[] = []
    const add = (a: Partial<Agent> & { x: number; z: number; kind: 0 | 1 }) =>
      agents.push({ y: surfaceY(a.x, a.z), to: 0, from: 0, sp: 0.9 + r() * 0.45, wait: r() * 4, yaw: r() * 6.28, lane: (r() - 0.5) * 2.2, moving: false, fade: 1, proxy: -1, act: IDLE_ACTS[agents.length % IDLE_ACTS.length], ...a })
    // 街上走動的人：從隨機節點出發
    for (let i = 0; i < Math.round(110 * n); i++) {
      const a = Math.floor(r() * NODES.length)
      const b = EDGES[a][Math.floor(r() * EDGES[a].length)]
      const t = r()
      const x = NODES[a][0] + (NODES[b][0] - NODES[a][0]) * t
      const z = NODES[a][1] + (NODES[b][1] - NODES[a][1]) * t
      add({ x, z, kind: 0, from: a, to: b })
    }
    // 彼得家門口聚集的人（黃昏時合城的人都聚集在門前；這裡是早上聽道的人群，可 2:2）
    const nDoor = Math.round(46 * Math.max(0.7, n))
    for (let i = 0; i < nDoor; i++) {
      const x = 12 + r() * 19
      const z = -18.6 + r() * 5.2 - (Math.abs(x - 26.4) < 1.2 ? 0 : 0)
      if (Math.abs(x - 26.4) < 0.8 && z < -17.6) continue // 大房間門口留一點空
      const tx = x < 22 ? 14.9 : 26.4
      add({ x, z, kind: 1, yaw: Math.atan2(tx - x, -20 - z) + (r() - 0.5) * 0.5, act: r() < 0.2 ? 'talk' : r() < 0.3 ? 'pray' : 'idle' })
    }
    // 魚市前的買客、會堂前的人、磨坊旁
    const groups: [number, number, number][] = [
      [-26, -6.5, 6],
      [-14, -6.5, 5],
      [-12, -84, 7],
      [40, -80, 4],
      [-55, -72, 4],
      [75, -73, 5],
    ]
    for (const [gx, gz, k] of groups) {
      const kk = Math.max(2, Math.round(k * n))
      for (let j = 0; j < kk; j++) {
        const a = (j / kk) * Math.PI * 2 + r() * 0.4
        const rr = 0.7 + r() * 0.6
        const px = gx + Math.cos(a) * rr
        const pz = gz + Math.sin(a) * rr
        add({ x: px, z: pz, kind: 1, yaw: Math.atan2(gx - px, gz - pz) })
      }
    }
    return { agents, lods: [figureGeo(0), figureGeo(1)] }
  }, [n])

  const N = agents.length
  const layers = useMemo(
    () =>
      lods.map((fg) => {
        const fade = new THREE.InstancedBufferAttribute(new Float32Array(N).fill(1), 1)
        fade.setUsage(THREE.DynamicDrawUsage)
        fg.body.setAttribute('aFade', fade)
        fg.skin.setAttribute('aFade', fade)
        return { ...fg, fade }
      }),
    [lods, N],
  )
  const robeCol = useMemo(() => {
    const a = new Float32Array(N * 3)
    const b = new Float32Array(N * 3)
    const c = new THREE.Color()
    for (let i = 0; i < N; i++) {
      c.set(robeColor(i)).toArray(a, i * 3)
      c.set(SKIN[i % SKIN.length]).toArray(b, i * 3)
    }
    return { robe: a, skin: b }
  }, [N])
  const refs = [useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null)]
  const bodyMat = useMemo(() => fadeMaterial({ roughness: 0.95, vertexColors: true }), [])
  const headMat = useMemo(() => fadeMaterial({ roughness: 0.7, vertexColors: true }), [])
  useEffect(() => {
    const c = new THREE.Color(1, 1, 1)
    for (const r of refs) if (r.current) for (let i = 0; i < N; i++) r.current.setColorAt(i, c)
  }, [N]) // eslint-disable-line react-hooks/exhaustive-deps

  const proxies = useMemo(
    () =>
      Array.from({ length: nProxy }, (_, i) => ({
        agent: -1,
        leaving: false,
        style: GAL_STYLES[(i * 5) % GAL_STYLES.length],
        seed: 600 + i * 7,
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
    const cam = state.camera.position
    const slot = [0, 0]
    const r = () => ((rnd.current = (rnd.current * 1664525 + 1013904223) >>> 0) / 4294967296)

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
          const p = free[k]
          const i = cand[k][1]
          p.agent = i
          p.leaving = false
          agents[i].proxy = proxies.indexOf(p)
        }
      }
    }

    for (let i = 0; i < N; i++) {
      const a = agents[i]
      a.moving = false
      if (a.kind === 0) {
        if (a.wait > 0) a.wait -= dt
        else {
          const [nx0, nz0] = NODES[a.from]
          const [nx1, nz1] = NODES[a.to]
          const L = Math.hypot(nx1 - nx0, nz1 - nz0) || 1
          const fx = (nx1 - nx0) / L
          const fz = (nz1 - nz0) / L
          // 靠右走：目標點往右偏 lane
          const tx = nx1 - fz * a.lane
          const tz = nz1 + fx * a.lane
          const dx = tx - a.x
          const dz = tz - a.z
          const d = Math.hypot(dx, dz)
          if (d < 0.5) {
            const nb = EDGES[a.to]
            let next = nb[Math.floor(r() * nb.length)]
            if (next === a.from && nb.length > 1) next = nb[Math.floor(r() * nb.length)]
            a.from = a.to
            a.to = next
            if (r() < 0.25) a.wait = 2 + r() * 6
          } else {
            const step = Math.min(d, a.sp * dt)
            a.x += (dx / d) * step
            a.z += (dz / d) * step
            a.y = surfaceY(a.x, a.z)
            const want = Math.atan2(dx, dz)
            let da = want - a.yaw
            while (da > Math.PI) da -= Math.PI * 2
            while (da < -Math.PI) da += Math.PI * 2
            a.yaw += da * Math.min(1, dt * 4)
            a.moving = true
          }
        }
      }
      const want = a.proxy >= 0 && !proxies[a.proxy].leaving ? 0 : 1
      a.fade += Math.sign(want - a.fade) * Math.min(Math.abs(want - a.fade), dt * 2.5)
      if (a.fade <= 0.001) continue
      const Ly = (a.x - cam.x) ** 2 + (a.z - cam.z) ** 2 < 36 * 36 ? 0 : 1
      const si = slot[Ly]++
      const Bm = Ly ? B1 : B0
      const Hm = Ly ? H1 : H0
      const ba = Bm.instanceMatrix.array as Float32Array
      const ha = Hm.instanceMatrix.array as Float32Array
      ;(layers[Ly].fade.array as Float32Array)[si] = a.fade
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
    }
    B0.count = H0.count = slot[0]
    B1.count = H1.count = slot[1]
    for (const m of meshes as THREE.InstancedMesh[]) {
      m.instanceMatrix.needsUpdate = true
      m.instanceColor!.needsUpdate = true
    }
    for (const l of layers) l.fade.needsUpdate = true

    for (const p of proxies) {
      const g = p.group
      if (!g) continue
      if (p.agent < 0) {
        g.visible = false
        continue
      }
      const a = agents[p.agent]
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
