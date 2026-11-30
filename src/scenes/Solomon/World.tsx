/**
 * 所羅門聖殿的 3D 世界：光線、地形、建築（合併幾何）、碰撞、聖所與至聖所內部、銅器、祭壇的火。
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment, Sky } from '@react-three/drei'
import { ConvexHullCollider, CuboidCollider, CylinderCollider, RigidBody, TrimeshCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { woven } from '../../materials'
import { bronzeMaps, goldMaps, sandMaps, woodMaps } from '../../pbr'
import { input, useStore } from '../../store'
import { sacredMat } from '../../components/sacred/materials'
import { buildLampstand } from '../../components/sacred/Lampstand'
import { buildTable } from '../../components/sacred/Table'
import { buildIncenseAltar } from '../../components/sacred/IncenseAltar'
import { buildArk } from '../../components/sacred/Ark'
import { FireLight, Flames, Smoke } from '../../components/sacred/Flame'
import { ALTAR, BASES_U, BASE_V, C, PILLAR, SEA, T, TY, cx, cz } from './data'
import { buildAll, type Built, type MatKey, type Spot } from './build'
import { altarGeo, baseGeo, chainsGeo, cherubGeo, lampLite, oxGeo, oxSpots, pillarGeo, seaGeo, seaWater } from './objects'
import { farTerrain, groundH, nearTerrain } from './terrain'
import { ashlarMaps, carvedMaps, pavingMaps, plasterMaps } from './tex'
import { useS } from './state'

const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
/** 清晨的太陽：東偏南、仰角約 22°（殿門朝東，早上的光從門口照進聖所） */
export const SUN_DIR = new THREE.Vector3(0.86, 0.4, 0.32).normalize()
const Y = (c: number) => TY + c * C

/* ---------------- 光線與天空 ---------------- */
export function SolomonLights() {
  const quality = useStore((s) => s.quality)
  const sun = useRef<THREE.DirectionalLight>(null)
  const { scene } = useThree()
  const mapSize = quality === 'high' ? (isTouch ? 2048 : 4096) : quality === 'medium' ? 2048 : 1024
  const ext = quality === 'low' ? 55 : 80
  useEffect(() => {
    const s = sun.current
    if (!s) return
    s.shadow.mapSize.set(mapSize, mapSize)
    s.shadow.map?.dispose()
    ;(s.shadow as { map: THREE.WebGLRenderTarget | null }).map = null
    scene.add(s.target)
    return () => void scene.remove(s.target)
  }, [mapSize, scene])
  useFrame(() => {
    const s = sun.current
    if (!s) return
    const texel = (ext * 2) / mapSize
    const x = Math.round(input.player.x / texel) * texel
    const z = Math.round(input.player.z / texel) * texel
    s.target.position.set(x, input.player.y, z)
    s.position.set(x + SUN_DIR.x * 250, input.player.y + SUN_DIR.y * 250, z + SUN_DIR.z * 250)
    s.target.updateMatrixWorld()
  })
  const sky = { distance: 4000, sunPosition: SUN_DIR.clone().multiplyScalar(100).toArray(), turbidity: 4, rayleigh: 2.4, mieCoefficient: 0.005, mieDirectionalG: 0.86 }
  return (
    <>
      <Sky {...sky} />
      <Environment resolution={64} frames={1} environmentIntensity={0.36}>
        <Sky {...sky} />
        <mesh position={[0, -30, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[3000, 16]} />
          <meshBasicMaterial color="#b89c78" />
        </mesh>
      </Environment>
      <hemisphereLight args={['#c4d4ea', '#a8865c', 0.3]} />
      <directionalLight
        ref={sun}
        intensity={3.4}
        color="#ffdcb4"
        castShadow
        shadow-mapSize={[mapSize, mapSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.05}
        shadow-camera-left={-ext}
        shadow-camera-right={ext}
        shadow-camera-top={ext}
        shadow-camera-bottom={-ext}
        shadow-camera-near={20}
        shadow-camera-far={520}
      />
      {/* 空氣透視：清晨的暖霧，橄欖山與遠處的城偏淡 */}
      <fogExp2 attach="fog" args={['#d9d2c6', 0.0017]} />
    </>
  )
}

/* ---------------- 材質 ---------------- */
type Mats = ReturnType<typeof makeMaterials>
let cache: Mats | null = null
/** 每次掛上場景時重設（index.tsx 呼叫），讓材質與貼圖只產生一次、各元件共用 */
export function resetMaterials() {
  cache = null
}
function useMaterials() {
  return useMemo(() => (cache ??= makeMaterials()), [])
}
function makeMaterials() {
  {
    const ash = ashlarMaps()
    const pave = pavingMaps()
    const pl = plasterMaps()
    const wd = woodMaps([1, 1])
    const bz = bronzeMaps([1, 1])
    const gd = goldMaps([1, 1])
    const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...p })
    const m: Record<MatKey, THREE.Material> = {
      stone: std({ map: ash.map, normalMap: ash.normalMap, roughnessMap: ash.roughnessMap, roughness: 0.92, normalScale: new THREE.Vector2(1.2, 1.2) }),
      pave: std({ map: pave.map, normalMap: pave.normalMap, roughness: 0.88 }),
      plaster: std({ map: pl.map, normalMap: pl.normalMap, roughness: 0.95 }),
      roof: std({ map: pl.map, normalMap: pl.normalMap, roughness: 1, color: '#d8ccb4' }),
      cedar: std({ map: wd.map, normalMap: wd.normalMap, roughnessMap: wd.roughnessMap, color: '#d79c70', roughness: 0.8 }),
      bronze: std({ ...bz, metalness: 1, roughness: 0.6, color: '#e9c8a2', normalScale: new THREE.Vector2(0.25, 0.25) }),
      gold: std({ map: gd.map, normalMap: gd.normalMap, roughnessMap: gd.roughnessMap, metalness: 1, roughness: 0.45 }),
      dark: std({ color: '#2a2018', roughness: 1 }),
    }
    // 聖所：香柏木板上雕刻、雕刻處貼金；至聖所：全貼精金
    const cv = carvedMaps('cedar')
    const cg = carvedMaps('gold')
    const carvedCedar = new THREE.MeshStandardMaterial({ ...cv, metalness: 1, roughness: 1, normalScale: new THREE.Vector2(1.4, 1.4), envMapIntensity: 1.3 })
    const carvedGold = new THREE.MeshStandardMaterial({ ...cg, metalness: 1, roughness: 1, normalScale: new THREE.Vector2(1.6, 1.6), envMapIntensity: 1.2 })
    const fw = woodMaps([1, 1])
    // 地板：松木板貼金（王上 6:15、30）
    const floor = new THREE.MeshStandardMaterial({ map: fw.map, normalMap: fw.normalMap, roughnessMap: fw.roughnessMap, color: '#ffe0a0', metalness: 0.9, roughness: 0.42, envMapIntensity: 1.5, normalScale: new THREE.Vector2(0.4, 0.4) })
    // 光亮的銅（王上 7:45）
    const bb = bronzeMaps([3, 3])
    const bronzeBright = new THREE.MeshStandardMaterial({ roughnessMap: bb.roughnessMap, normalMap: bb.normalMap, normalScale: new THREE.Vector2(0.12, 0.12), color: '#d2a272', metalness: 1, roughness: 0.48 })
    return { m, carvedCedar, carvedGold, floor, bronzeBright }
  }
}

/* ---------------- 地形與樹 ---------------- */
function Terrain() {
  const quality = useStore((s) => s.quality)
  const { near, far, mat, verts, idx } = useMemo(() => {
    const near = nearTerrain()
    const far = farTerrain(2400, quality === 'low' ? 90 : 140)
    const sm = sandMaps([1, 1])
    const mat = new THREE.MeshStandardMaterial({ map: sm.map, normalMap: sm.normalMap, roughnessMap: sm.roughnessMap, vertexColors: true })
    for (const g of [near, far]) {
      const p = g.attributes.position
      const uv = g.attributes.uv as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 3.5, p.getZ(i) / 3.5)
    }
    return { near, far, mat, verts: near.attributes.position.array as Float32Array, idx: near.index!.array as Uint32Array | Uint16Array }
  }, [quality])
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={[verts, idx]} />
      </RigidBody>
      <mesh geometry={near} material={mat} receiveShadow />
      <mesh geometry={far} material={mat} receiveShadow />
    </>
  )
}

/** 橄欖樹（山坡、汲淪谷、王宮的園子） */
function Trees() {
  const crowns = useRef<THREE.InstancedMesh>(null)
  const trunks = useRef<THREE.InstancedMesh>(null)
  const pts = useMemo(() => {
    const out: [number, number, number, number][] = []
    let s = 19
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
    while (out.length < 520) {
      const x = -260 + r() * 560
      const z = -160 + r() * 700
      if (x > -82 && x < 134) continue // 山脊上是院子、王宮與城區
      out.push([x, groundH(x, z), z, 0.6 + r() * 0.6])
    }
    // 王宮的園子
    for (let i = 0; i < 26; i++) out.push([-40 + r() * 70, -6, 186 + r() * 40, 0.55 + r() * 0.3])
    return out.filter(([x, , z]) => !(x > -50 && x < 40 && z > 188 && z < 228 && x < -12 && z > 190))
  }, [])
  const geo = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(2.4, 1)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const k = 1 + 0.18 * Math.sin(p.getX(i) * 3.1) * Math.cos(p.getZ(i) * 2.7 + p.getY(i))
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.72 * k, p.getZ(i) * k)
    }
    g.computeVertexNormals()
    return g
  }, [])
  const tgeo = useMemo(() => new THREE.CylinderGeometry(0.22, 0.42, 2.4, 6).translate(0, 1.2, 0), [])
  useEffect(() => {
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    pts.forEach(([x, y, z, s], i) => {
      o.position.set(x, y + 2.5 * s, z)
      o.scale.setScalar(s)
      o.rotation.set(0, i, 0)
      o.updateMatrix()
      crowns.current!.setMatrixAt(i, o.matrix)
      crowns.current!.setColorAt(i, c.setHSL(0.2 + (i % 7) * 0.005, 0.18, 0.33 + (i % 5) * 0.02))
      o.position.set(x, y, z)
      o.rotation.set((i % 3) * 0.06, i, 0)
      o.updateMatrix()
      trunks.current!.setMatrixAt(i, o.matrix)
    })
    crowns.current!.instanceMatrix.needsUpdate = true
    trunks.current!.instanceMatrix.needsUpdate = true
    if (crowns.current!.instanceColor) crowns.current!.instanceColor.needsUpdate = true
  }, [pts])
  return (
    <>
      <instancedMesh ref={crowns} args={[geo, undefined, pts.length]} castShadow receiveShadow frustumCulled={false}>
        <meshStandardMaterial roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={trunks} args={[tgeo, undefined, pts.length]} frustumCulled={false}>
        <meshStandardMaterial color="#5a4a3a" roughness={1} />
      </instancedMesh>
    </>
  )
}

/** 香柏木柱（InstancedMesh） */
function CedarPillars({ spots, material }: { spots: Spot[]; material: THREE.Material }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geo = useMemo(() => {
    const g = new THREE.CylinderGeometry(1, 1.08, 1, 12, 1).translate(0, 0.5, 0)
    // 柱頭的托木
    const cap = new THREE.BoxGeometry(2.6, 0.06, 2.6).translate(0, 0.97, 0)
    const pos = [g, cap].map((x) => x.toNonIndexed())
    const out = new THREE.BufferGeometry()
    const n = pos.reduce((a, b) => a + b.attributes.position.count, 0)
    for (const k of ['position', 'normal', 'uv'] as const) {
      const size = k === 'uv' ? 2 : 3
      const arr = new Float32Array(n * size)
      let o = 0
      for (const p of pos) {
        arr.set(p.attributes[k].array as Float32Array, o)
        o += p.attributes[k].array.length
      }
      out.setAttribute(k, new THREE.BufferAttribute(arr, size))
    }
    out.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3))
    return out
  }, [])
  useEffect(() => {
    const o = new THREE.Object3D()
    spots.forEach((s, i) => {
      o.position.set(s.x, s.y, s.z)
      o.scale.set(s.r, s.h, s.r)
      o.rotation.y = i
      o.updateMatrix()
      ref.current!.setMatrixAt(i, o.matrix)
    })
    ref.current!.instanceMatrix.needsUpdate = true
  }, [spots])
  return <instancedMesh ref={ref} args={[geo, material, spots.length]} castShadow receiveShadow frustumCulled={false} />
}

/* ---------------- 建築 ---------------- */
export function useBuilt(): Built {
  return useMemo(() => buildAll(), [])
}

export function Architecture({ built }: { built: Built }) {
  const { m } = useMaterials()
  const cutaway = useS((s) => s.cutaway)
  const geos = useMemo(() => [...built.parts.g.entries()].map(([k, b]) => [k, b.geometry()] as const), [built])
  const cutGeos = useMemo(() => [...built.parts.cut.entries()].map(([k, b]) => [k, b.geometry()] as const), [built])
  const q = useMemo(() => new THREE.Quaternion(), [])
  return (
    <>
      {geos.map(([k, g]) => (
        <mesh key={k} geometry={g} material={m[k]} castShadow={k !== 'pave' && k !== 'dark'} receiveShadow />
      ))}
      {cutGeos.map(([k, g]) => (
        <mesh key={'c' + k} geometry={g} material={m[k]} castShadow receiveShadow visible={!cutaway} />
      ))}
      <CedarPillars spots={built.parts.cedarPillars} material={m.cedar} />
      <Trees />
      <Terrain />
      <RigidBody type="fixed" colliders={false}>
        {built.parts.cols.map((c, i) => {
          if (c.k === 'box') {
            q.setFromEuler(new THREE.Euler(0, c.ry ?? 0, 0))
            return <CuboidCollider key={i} args={c.h} position={c.p} quaternion={[q.x, q.y, q.z, q.w]} />
          }
          if (c.k === 'cyl') return <CylinderCollider key={i} args={[c.hh, c.r]} position={c.p} />
          return <ConvexHullCollider key={i} args={[new Float32Array(c.pts)]} />
        })}
      </RigidBody>
    </>
  )
}

/* ---------------- G-1 聖所與至聖所內部 ---------------- */
/** 一面鑲板牆（本地 x 向右、y 向上），可開矩形洞；UV：一片鑲板 4 × 6 肘 */
function panelWall(len: number, h: number, holes: { a0: number; a1: number; y0: number; y1: number }[] = []) {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.lineTo(len, 0)
  s.lineTo(len, h)
  s.lineTo(0, h)
  s.closePath()
  for (const o of holes) {
    const p = new THREE.Path()
    p.moveTo(o.a0, o.y0)
    p.lineTo(o.a0, o.y1)
    p.lineTo(o.a1, o.y1)
    p.lineTo(o.a1, o.y0)
    p.closePath()
    s.holes.push(p)
  }
  const g = new THREE.ShapeGeometry(s)
  const pos = g.attributes.position
  const uv = g.attributes.uv as THREE.BufferAttribute
  // 鑲板對齊門口的邊：從 0 開始，每 4 肘一片
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / cz(4), pos.getY(i) / cz(6))
  return g
}

function curtainGeo(w: number, h: number, folds: number) {
  const g = new THREE.PlaneGeometry(w, h, folds * 6, 8)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / w) * folds * Math.PI * 2) * 0.08)
  g.computeVertexNormals()
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3))
  return g
}

const LAMP_U = [6, 13, 20, 27, 34]
const TABLE_U = [9.5, 16.5, 23.5, 30.5, 37.5]
const LAMP_V = 8.3
const TABLE_V = 7.6

export function Sanctuary() {
  const { carvedCedar, carvedGold, floor } = useMaterials()
  const cutaway = useS((s) => s.cutaway)
  const ark = useS((s) => s.ark)
  const cloud = useS((s) => s.cloud)
  const walls = useMemo(() => {
    const hekL = cx(40) - cx(1)
    const hekH = Y(T.H) - TY
    const win = [4, 9, 14, 19, 24, 29, 34]
    const north = panelWall(hekL, hekH, win.map((w) => ({ a0: cx(w - 0.7) - cx(1), a1: cx(w + 0.7) - cx(1), y0: Y(21) - TY, y1: Y(27) - TY })))
    const south = panelWall(hekL, hekH, win.map((w) => ({ a0: cx(40) - cx(w + 0.7), a1: cx(40) - cx(w - 0.7), y0: Y(21) - TY, y1: Y(27) - TY })))
    const W = cz(T.half * 2)
    const east = panelWall(W, hekH, [{ a0: cz(T.half - T.doorHalf), a1: cz(T.half + T.doorHalf), y0: 0, y1: Y(T.doorH) - TY }])
    const part = panelWall(W, hekH, [{ a0: cz(T.half - T.devirDoorHalf), a1: cz(T.half + T.devirDoorHalf), y0: 0, y1: Y(T.devirDoorH) - TY }])
    const dH = Y(T.devirH) - TY
    const dN = panelWall(cz(20), dH)
    const dS = panelWall(cz(20), dH)
    const dW = panelWall(W, dH)
    const dE = panelWall(W, dH, [{ a0: cz(T.half - T.devirDoorHalf), a1: cz(T.half + T.devirDoorHalf), y0: 0, y1: Y(T.devirDoorH) - TY }])
    const fl = new THREE.PlaneGeometry(cx(40) - cx(-20), W).rotateX(-Math.PI / 2)
    const fuv = fl.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * 8, fuv.getY(i) * 3)
    return { north, south, east, part, dN, dS, dW, dE, fl }
  }, [])
  // 器具（以肘建模，共用會幕的模型）
  const quality = useStore((s) => s.quality)
  const lamp = useMemo(buildLampstand, [])
  const lite = useMemo(() => lampLite(lamp.flames), [lamp])
  const lampGold = quality === 'high' && !isTouch ? lamp.gold : lite
  const table = useMemo(buildTable, [])
  const inc = useMemo(buildIncenseAltar, [])
  const arkGeo = useMemo(buildArk, [])
  const cherub = useMemo(cherubGeo, [])
  const chains = useMemo(() => chainsGeo(cx(1.35), Y(T.devirDoorH + 0.4), cz(T.devirDoorHalf) + 0.3), [])
  const veilMat = useMemo(() => woven('veil', [cz(6), cz(12)]), [])
  const veil = useMemo(() => curtainGeo(cz(T.devirDoorHalf * 2) + 0.3, cz(T.devirDoorH), 4), [])
  const lamps = useMemo(() => {
    const out: { x: number; z: number; rot: number }[] = []
    for (const u of LAMP_U) for (const s of [-1, 1]) out.push({ x: cx(u), z: s * cz(LAMP_V), rot: s > 0 ? Math.PI : 0 })
    return out
  }, [])
  const tables = useMemo(() => {
    const out: { x: number; z: number }[] = []
    for (const u of TABLE_U) for (const s of [-1, 1]) out.push({ x: cx(u), z: s * cz(TABLE_V) })
    return out
  }, [])
  const flames = useMemo(() => {
    const out: { p: [number, number, number]; w: number; h: number }[] = []
    for (const L of lamps)
      for (const f of lamp.flames) {
        const [px, py, pz] = f.p
        const c = Math.cos(L.rot)
        out.push({ p: [L.x + (px * c) * C, TY + py * C, L.z + (pz * c) * C], w: f.w * C, h: f.h * C })
      }
    return out
  }, [lamps, lamp])
  // 聖所的門：兩扇松木門，每扇兩片可摺（王上 6:34），開著、貼金
  const leaves = useMemo(() => {
    const out: { p: [number, number, number]; ry: number }[] = []
    const w = cz(2.5)
    for (const s of [-1, 1]) {
      const hx = cx(40) - 0.05
      const hz = s * cz(T.doorHalf)
      const a1 = 0.55
      const d1: [number, number] = [-Math.cos(a1), s * Math.sin(a1)]
      out.push({ p: [hx + (d1[0] * w) / 2, Y(T.doorH / 2), hz + (d1[1] * w) / 2], ry: Math.atan2(-d1[1], d1[0]) })
      const e: [number, number] = [hx + d1[0] * w, hz + d1[1] * w]
      const d2: [number, number] = [-Math.cos(a1), -s * Math.sin(a1)]
      out.push({ p: [e[0] + (d2[0] * w) / 2, Y(T.doorH / 2), e[1] + (d2[1] * w) / 2], ry: Math.atan2(-d2[1], d2[0]) })
    }
    return out
  }, [])
  const leafGeo = useMemo(() => {
    const g = new THREE.BoxGeometry(cz(2.5), cz(T.doorH), 0.1)
    const uv = g.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.62, uv.getY(i) * 3.33)
    return g
  }, [])
  const dH = Y(T.devirH)
  // 殿內器具很細（金燈臺一座約五萬個三角形）：鏡頭離殿遠、又不是剖面時就不畫（從外面被牆擋住，看不到）
  const furn = useRef<THREE.Group>(null)
  useFrame(({ camera }) => {
    const g = furn.current
    if (!g) return
    const d = Math.hypot(camera.position.x - cx(20), camera.position.z)
    g.visible = useS.getState().cutaway || d < 42
  })
  return (
    <group>
      {/* 地板：松木貼金 */}
      <mesh geometry={walls.fl} material={floor} position={[(cx(40) + cx(-20)) / 2, TY + 0.012, 0]} receiveShadow />
      {/* 聖所的牆：香柏木雕刻貼金 */}
      <mesh geometry={walls.north} material={carvedCedar} position={[cx(1), TY, -cz(T.half) + 0.02]} receiveShadow />
      <mesh geometry={walls.south} material={carvedCedar} position={[cx(40), TY, cz(T.half) - 0.02]} rotation={[0, Math.PI, 0]} receiveShadow visible={!cutaway} />
      <mesh geometry={walls.east} material={carvedCedar} position={[cx(40) - 0.02, TY, -cz(T.half)]} rotation={[0, -Math.PI / 2, 0]} receiveShadow />
      <mesh geometry={walls.part} material={carvedCedar} position={[cx(1) + 0.02, TY, cz(T.half)]} rotation={[0, Math.PI / 2, 0]} receiveShadow />
      {/* 至聖所：全貼精金 */}
      <mesh geometry={walls.dN} material={carvedGold} position={[cx(-20), TY, -cz(T.half) + 0.02]} receiveShadow />
      <mesh geometry={walls.dS} material={carvedGold} position={[cx(0), TY, cz(T.half) - 0.02]} rotation={[0, Math.PI, 0]} receiveShadow visible={!cutaway} />
      <mesh geometry={walls.dW} material={carvedGold} position={[cx(-20) + 0.02, TY, cz(T.half)]} rotation={[0, Math.PI / 2, 0]} receiveShadow />
      <mesh geometry={walls.dE} material={carvedGold} position={[cx(0) - 0.02, TY, -cz(T.half)]} rotation={[0, -Math.PI / 2, 0]} receiveShadow />
      {/* 門扇 */}
      {leaves.map((l, i) => (
        <mesh key={i} geometry={leafGeo} material={carvedGold} position={l.p} rotation={[0, l.ry, 0]} castShadow receiveShadow />
      ))}
      <group ref={furn}>
      {/* 十個金燈臺（右邊五個、左邊五個，王上 7:49）與十張桌子（代下 4:8） */}
      {lamps.map((L, i) => (
        <group key={i} position={[L.x, TY, L.z]} rotation={[0, L.rot, 0]} scale={C}>
          <mesh geometry={lampGold} material={sacredMat.goldFine} />
          <mesh geometry={lamp.oil} material={sacredMat.oil} />
        </group>
      ))}
      <Flames items={flames} blue={1} turbulence={0.45} intensity={1.5} seed={5} />
      {tables.map((t, i) => (
        <group key={i} position={[t.x, TY, t.z]} scale={C}>
          <mesh geometry={table.gold} material={sacredMat.gold} />
          <mesh geometry={table.bread} material={sacredMat.bread} />
        </group>
      ))}
      {/* 金香壇：在內殿前（王上 6:22；7:48） */}
      <group position={[cx(4), TY, 0]} scale={C}>
        <mesh geometry={inc.gold} material={sacredMat.gold} />
        <mesh geometry={inc.coal} material={sacredMat.incenseCoals} />
      </group>
      </group>
      <Smoke count={40} spread={0.15} height={5} size={0.7} speed={0.12} swirl={0.6} opacity={0.12} position={[cx(4), TY + 2 * C + 0.1, 0]} />
      <FireLight position={[cx(20), TY + 2.2, -cz(6)]} color="#ffb56a" intensity={26} distance={24} decay={1.5} speed={0.6} />
      <FireLight position={[cx(20), TY + 2.2, cz(6)]} color="#ffb56a" intensity={26} distance={24} decay={1.5} speed={0.7} />
      {/* 至聖所前的金鍊子（王上 6:21）與幔子（代下 3:14） */}
      <mesh geometry={chains} material={sacredMat.gold} />
      <mesh geometry={veil} material={veilMat} position={[cx(1.25), TY + cz(T.devirDoorH) / 2, 0]} rotation={[0, Math.PI / 2, 0]} />
      {/* 兩個基路伯（王上 6:23–28）：臉朝東，翅膀從北牆伸到南牆 */}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={cherub} material={sacredMat.gold} position={[cx(-12), TY, s * cz(5)]} receiveShadow />
      ))}
      {/* 約櫃的位置：在基路伯的翅膀底下，槓頭向東（王上 8:6–8）。故事過場可用 useS.setArk 控制 */}
      <group position={[cx(-10), TY, 0]} scale={C} visible={ark}>
        <mesh geometry={arkGeo.chest} material={sacredMat.gold} />
        <mesh geometry={arkGeo.cherubs} material={sacredMat.gold} />
      </group>
      {/* 至聖所沒有窗（王上 8:12「住在幽暗之處」）：剖面時用一盞微光看得到金與基路伯 */}
      <pointLight position={[cx(-6), dH - 2, 0]} color="#ffd9a0" intensity={cutaway ? 60 : 8} distance={22} decay={1.6} />
      {cloud && <Smoke count={160} spread={6} height={14} size={7} speed={0.05} swirl={0.3} opacity={0.35} position={[cx(15), TY, 0]} />}
    </group>
  )
}

/* ---------------- G-2 銅器 ---------------- */
export function Bronzes() {
  const { bronzeBright } = useMaterials()
  const pillar = useMemo(pillarGeo, [])
  const sea = useMemo(seaGeo, [])
  const water = useMemo(seaWater, [])
  const ox = useMemo(oxGeo, [])
  const base = useMemo(baseGeo, [])
  const altar = useMemo(altarGeo, [])
  const waterMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3d5c5a', roughness: 0.06, metalness: 0.1, envMapIntensity: 1.4 }), [])
  const oxRef = useRef<THREE.InstancedMesh>(null)
  const baseRef = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const o = new THREE.Object3D()
    oxSpots().forEach((s, i) => {
      o.position.set(cx(SEA.u) + s.x, 0, cz(SEA.v) + s.z)
      o.rotation.set(0, s.yaw, 0)
      o.updateMatrix()
      oxRef.current!.setMatrixAt(i, o.matrix)
    })
    oxRef.current!.instanceMatrix.needsUpdate = true
    let i = 0
    for (const u of BASES_U)
      for (const sg of [-1, 1]) {
        o.position.set(cx(u), 0, sg * cz(BASE_V))
        o.rotation.set(0, 0, 0)
        o.updateMatrix()
        baseRef.current!.setMatrixAt(i++, o.matrix)
      }
    baseRef.current!.instanceMatrix.needsUpdate = true
  }, [])
  const top = cz(ALTAR.h) - 0.9
  const ax = cx(ALTAR.u)
  const fires = useMemo(
    () => [
      { p: [ax - 1.6, top + 0.4, -1.2] as [number, number, number], w: 2.8, h: 3 },
      { p: [ax + 1.8, top + 0.4, 1.4] as [number, number, number], w: 2.2, h: 2.4 },
      { p: [ax + 0.2, top + 0.4, -2.6] as [number, number, number], w: 1.6, h: 1.8 },
    ],
    [ax, top],
  )
  return (
    <group>
      {/* 雅斤（南）與波阿斯（北） */}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={pillar} material={bronzeBright} position={[cx(PILLAR.u), TY, s * cz(PILLAR.v)]} rotation={[0, s, 0]} castShadow receiveShadow />
      ))}
      {/* 銅海與十二隻牛 */}
      <mesh geometry={sea} material={bronzeBright} position={[cx(SEA.u), 0, cz(SEA.v)]} castShadow receiveShadow />
      <mesh geometry={water} material={waterMat} position={[cx(SEA.u), 0, cz(SEA.v)]} />
      <instancedMesh ref={oxRef} args={[ox, bronzeBright, 12]} castShadow receiveShadow frustumCulled={false} />
      {/* 十個銅盆座 */}
      <instancedMesh ref={baseRef} args={[base, bronzeBright, 10]} castShadow receiveShadow frustumCulled={false} />
      {/* 銅祭壇、柴與火 */}
      <mesh geometry={altar} material={sacredMat.bronze} position={[ax, 0, 0]} castShadow receiveShadow />
      <mesh position={[ax, top - 0.3, 0]} material={sacredMat.coals}>
        <boxGeometry args={[cz(20) - 0.7, 0.6, cz(20) - 0.7]} />
      </mesh>
      {fires.map((f, i) => (
        <mesh key={i} position={[f.p[0], top + 0.25, f.p[2]]} rotation={[0, i * 1.3, 0]} material={sacredMat.log} castShadow>
          <boxGeometry args={[f.w * 1.1, 0.5, f.w * 0.6]} />
        </mesh>
      ))}
      <Flames items={fires} turbulence={1.2} intensity={1.2} seed={11} />
      <FireLight position={[ax, top + 2, 0]} intensity={40} distance={30} decay={1.5} />
      <Smoke count={100} spread={2} height={42} size={4.5} speed={0.09} swirl={0.5} opacity={0.2} position={[ax, top + 1, 0]} />
    </group>
  )
}
