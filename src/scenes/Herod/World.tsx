/**
 * 希律聖殿的 3D 世界：光線、地形、建築（合併幾何）、柱子（InstancedMesh）、碰撞、聖所內部、祭壇的火。
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment, Sky } from '@react-three/drei'
import { ConvexHullCollider, CuboidCollider, CylinderCollider, RigidBody, TrimeshCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { mat as baseMat } from '../../materials'
import { woven } from '../../materials'
import { sandMaps, woodMaps } from '../../pbr'
import { input, useStore } from '../../store'
import { sacredMat } from '../../components/sacred/materials'
import { buildLampstand } from '../../components/sacred/Lampstand'
import { buildTable } from '../../components/sacred/Table'
import { buildIncenseAltar } from '../../components/sacred/IncenseAltar'
import { buildLaver } from '../../components/sacred/Laver'
import { FireLight, Flames, Smoke } from '../../components/sacred/Flame'
import { ALTAR, C, SOREG, Y3, Y4, cx, cz } from './data'
import { buildAll, type Built, type ColumnSpot, type MatKey } from './build'
import { farTerrain, groundH, nearTerrain } from './terrain'
import { ashlarMaps, fieldstoneMaps, inscriptionTex, pavingMaps, plasterMaps } from './tex'
import { useH } from './state'

const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
/** 清晨的太陽：東南東、仰角約 27°（殿正面朝東，早上正面被照亮） */
export const SUN_DIR = new THREE.Vector3(0.84, 0.46, 0.28).normalize()

/* ---------------- 光線與天空 ---------------- */
export function HerodLights() {
  const quality = useStore((s) => s.quality)
  const sun = useRef<THREE.DirectionalLight>(null)
  const { scene } = useThree()
  const mapSize = quality === 'high' ? (isTouch ? 2048 : 4096) : quality === 'medium' ? 2048 : 1024
  const ext = quality === 'low' ? 60 : 85
  useEffect(() => {
    const s = sun.current
    if (!s) return
    s.shadow.mapSize.set(mapSize, mapSize)
    s.shadow.map?.dispose()
    ;(s.shadow as { map: THREE.WebGLRenderTarget | null }).map = null
    scene.add(s.target)
    return () => void scene.remove(s.target)
  }, [mapSize, scene])
  // 陰影跟著玩家（對齊陰影貼圖的像素，避免走路時陰影閃爍）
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
  return (
    <>
      <Sky distance={4000} sunPosition={SUN_DIR.clone().multiplyScalar(100).toArray()} turbidity={3.2} rayleigh={2.2} mieCoefficient={0.004} mieDirectionalG={0.85} />
      {/* 環境反射（金、銅器才有光澤）：由程序天空＋地面即時算出，不載入外部檔案 */}
      <Environment resolution={64} frames={1} environmentIntensity={0.32}>
        <Sky distance={4000} sunPosition={SUN_DIR.clone().multiplyScalar(100).toArray()} turbidity={3.2} rayleigh={2.2} mieCoefficient={0.004} mieDirectionalG={0.85} />
        <mesh position={[0, -30, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[3000, 16]} />
          <meshBasicMaterial color="#b49a78" />
        </mesh>
      </Environment>
      <hemisphereLight args={['#c2d4ee', '#a4825a', 0.42]} />
      <directionalLight
        ref={sun}
        intensity={3.3}
        color="#ffe4c2"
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
      {/* 空氣透視：橄欖山、上城遠處偏藍偏淡 */}
      <fogExp2 attach="fog" args={['#cdd3d6', 0.00105]} />
    </>
  )
}

/* ---------------- 材質 ---------------- */
function useMaterials() {
  return useMemo(() => {
    const ash = ashlarMaps('wall')
    const fine0 = ashlarMaps('fine')
    // 殿與內院用較大的石塊（每層約 1 m）
    const big = (t: THREE.Texture) => {
      const c = t.clone()
      c.repeat.set(0.5, 0.5)
      c.needsUpdate = true
      return c
    }
    const fine = { map: big(fine0.map), normalMap: big(fine0.normalMap), roughnessMap: big(fine0.roughnessMap) }
    const pave = pavingMaps()
    const pl = plasterMaps()
    const wd = woodMaps([1, 1])
    const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...p })
    const m: Record<MatKey, THREE.Material> = {
      wall: std({ color: '#d6cab3', map: ash.map, normalMap: ash.normalMap, roughnessMap: ash.roughnessMap, normalScale: new THREE.Vector2(1.1, 1.1) }),
      fine: std({ color: '#d8cfbd', map: fine.map, normalMap: fine.normalMap, roughnessMap: fine.roughnessMap, roughness: 0.85, normalScale: new THREE.Vector2(0.45, 0.45) }),
      pave: std({ color: '#d2c7b2', map: pave.map, normalMap: pave.normalMap, roughnessMap: pave.roughnessMap }),
      plaster: std({ color: '#d6cab4', map: pl.map, normalMap: pl.normalMap, roughness: 0.95 }),
      white: std({ color: '#ddd6ca', map: pl.map, normalMap: pl.normalMap, roughness: 0.9 }),
      wood: std({ map: wd.map, normalMap: wd.normalMap, roughnessMap: wd.roughnessMap }),
      tile: std({ roughness: 0.8, map: pl.map }),
      gold: baseMat.gold,
      goldIn: baseMat.goldIn,
      bronze: sacredMat.bronze,
      dark: std({ roughness: 1 }),
      altar: (() => {
        const fs = fieldstoneMaps()
        return std({ map: fs.map, normalMap: fs.normalMap, roughnessMap: fs.roughnessMap, color: '#f4ecdc', normalScale: new THREE.Vector2(0.9, 0.9) })
      })(),
      silver: std({ color: '#e6e8ec', metalness: 1, roughness: 0.28 }),
      ash: std({ roughness: 1 }),
    }
    const marble = new THREE.MeshStandardMaterial({ color: '#e2dacb', roughness: 0.42, map: fine.map, normalMap: fine.normalMap, normalScale: new THREE.Vector2(0.25, 0.25) })
    return { m, marble }
  }, [])
}

/** 沒有 UV、顏色的幾何（擠出形狀）補上世界座標 UV 與白色頂點色 */
function worldUV(g: THREE.BufferGeometry) {
  const geo = g.index ? g.toNonIndexed() : g
  geo.computeVertexNormals()
  const p = geo.attributes.position
  const n = geo.attributes.normal
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i))
    const ay = Math.abs(n.getY(i))
    const az = Math.abs(n.getZ(i))
    const [a, b] = ay > ax && ay > az ? [p.getX(i), p.getZ(i)] : ax > az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)]
    uv[i * 2] = a / 4
    uv[i * 2 + 1] = b / 4
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(0.93), 3))
  return geo
}

/* ---------------- 柱子 ---------------- */
/** 車旋的柱子：柱礎、帶收分的柱身、柱頭（royal：哥林多式，葉片起伏） */
function columnGeo(r: number, H: number, corinthian: boolean, seg: number) {
  const prof: [number, number][] = []
  const b = r * 1.35
  prof.push([0, 0], [b * 1.08, 0], [b * 1.08, 0.18 * r], [b, 0.3 * r], [b * 0.92, 0.42 * r], [r * 1.05, 0.55 * r], [r * 1.02, 0.7 * r])
  const capH = corinthian ? r * 1.9 : r * 0.9
  const shaftTop = H - capH
  for (let i = 1; i <= 6; i++) {
    const t = i / 6
    prof.push([r * (1.02 - 0.16 * t * t), 0.7 * r + (shaftTop - 0.7 * r) * t])
  }
  if (corinthian) {
    prof.push([r * 0.92, shaftTop + 0.08 * r], [r * 0.95, shaftTop + 0.5 * capH], [r * 1.18, shaftTop + 0.85 * capH], [r * 1.42, shaftTop + capH * 0.98], [0, shaftTop + capH * 0.98])
  } else {
    prof.push([r * 0.98, shaftTop + 0.1 * r], [r * 1.28, shaftTop + capH * 0.8], [0, shaftTop + capH * 0.8])
  }
  const lathe = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), seg)
  // 哥林多柱頭的莨苕葉：沿圓周起伏
  if (corinthian) {
    const p = lathe.attributes.position
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i)
      if (y < shaftTop + 0.05) continue
      const x = p.getX(i)
      const z = p.getZ(i)
      const a = Math.atan2(z, x)
      const t = (y - shaftTop) / capH
      const k = 1 + 0.13 * Math.max(0, Math.cos(a * 8)) * Math.sin(t * Math.PI) + 0.08 * Math.max(0, Math.cos(a * 8 + Math.PI)) * Math.sin(Math.min(1, t * 1.6) * Math.PI)
      p.setX(i, x * k)
      p.setZ(i, z * k)
    }
    lathe.computeVertexNormals()
  }
  // 頂板（方形）
  const ab = new THREE.BoxGeometry(r * 3.1, capH * 0.12, r * 3.1)
  ab.translate(0, shaftTop + capH * (corinthian ? 1.04 : 0.86), 0)
  const plinth = new THREE.BoxGeometry(b * 2.3, 0.12 * r, b * 2.3).translate(0, 0.06 * r, 0)
  const parts = [lathe.toNonIndexed(), ab.toNonIndexed(), plinth.toNonIndexed()]
  for (const g of parts) g.deleteAttribute('uv')
  const merged = mergeSimple(parts)
  return merged
}

function mergeSimple(gs: THREE.BufferGeometry[]) {
  let n = 0
  for (const g of gs) n += g.attributes.position.count
  const pos = new Float32Array(n * 3)
  const nor = new Float32Array(n * 3)
  let o = 0
  for (const g of gs) {
    pos.set(g.attributes.position.array as Float32Array, o * 3)
    nor.set(g.attributes.normal.array as Float32Array, o * 3)
    o += g.attributes.position.count
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  // 圓柱 UV：沿高度 4 m 一個循環
  const uv = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    uv[i * 2] = Math.atan2(pos[i * 3 + 2], pos[i * 3]) / Math.PI
    uv[i * 2 + 1] = pos[i * 3 + 1] / 4
  }
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  out.computeBoundingSphere()
  return out
}

/**
 * 柱子：每 24 根一組一個 InstancedMesh（有正確的包圍球、會做視錐剔除），
 * 看不到的那幾面柱廊不畫、也不進陰影圖（以前整排 450 根柱子每一格都畫兩次）。
 */
function Columns({ spots, geo, H, material, shadow = true }: { spots: ColumnSpot[]; geo: THREE.BufferGeometry; H: number; material: THREE.Material; shadow?: boolean }) {
  const chunks = useMemo(() => {
    const out: ColumnSpot[][] = []
    for (let i = 0; i < spots.length; i += 24) out.push(spots.slice(i, i + 24))
    return out
  }, [spots])
  return (
    <>
      {chunks.map((c, i) => (
        <ColumnChunk key={i} spots={c} base={i * 24} geo={geo} H={H} material={material} shadow={shadow} />
      ))}
    </>
  )
}

function ColumnChunk({ spots, base, geo, H, material, shadow }: { spots: ColumnSpot[]; base: number; geo: THREE.BufferGeometry; H: number; material: THREE.Material; shadow: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const m = ref.current
    if (!m) return
    const o = new THREE.Object3D()
    spots.forEach((s, i) => {
      o.position.set(s.x, s.y, s.z)
      o.rotation.y = ((base + i) * 0.37) % 1
      o.scale.set(1, s.h / H, 1)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [spots, H, base])
  return <instancedMesh ref={ref} args={[geo, material, spots.length]} castShadow={shadow} receiveShadow />
}

/* ---------------- 地形 ---------------- */
function Terrain() {
  const quality = useStore((s) => s.quality)
  const { near, far, mat, verts, idx } = useMemo(() => {
    const near = nearTerrain()
    const far = farTerrain(2600, quality === 'low' ? 120 : 180)
    const sm = sandMaps([1, 1])
    const mat = new THREE.MeshStandardMaterial({ map: sm.map, normalMap: sm.normalMap, roughnessMap: sm.roughnessMap, vertexColors: true })
    // 世界座標 UV：每 3.5 m 一次
    for (const g of [near, far]) {
      const p = g.attributes.position
      const uv = g.attributes.uv as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 3.5, p.getZ(i) / 3.5)
    }
    const verts = near.attributes.position.array as Float32Array
    const idx = near.index!.array as Uint32Array | Uint16Array
    return { near, far, mat, verts, idx }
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

/** 山坡上的橄欖樹（InstancedMesh） */
function Trees() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const trunks = useRef<THREE.InstancedMesh>(null)
  const pts = useMemo(() => {
    const out: [number, number, number, number][] = []
    let s = 17
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
    while (out.length < 700) {
      const x = 180 + r() * 900
      const z = -700 + r() * 1300
      if (x < 205 && z < 230) continue
      out.push([x, groundH(x, z), z, 0.7 + r() * 0.7])
    }
    for (let i = 0; i < 160; i++) {
      const x = -600 + r() * 450
      const z = 300 + r() * 400
      out.push([x, groundH(x, z), z, 0.6 + r() * 0.6])
    }
    return out
  }, [])
  const geo = useMemo(() => new THREE.IcosahedronGeometry(2.6, 1).scale(1, 0.75, 1), [])
  const tgeo = useMemo(() => new THREE.CylinderGeometry(0.25, 0.4, 2.4, 5).translate(0, 1.2, 0), [])
  useEffect(() => {
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    pts.forEach(([x, y, z, s], i) => {
      o.position.set(x, y + 2.6 * s, z)
      o.scale.setScalar(s)
      o.rotation.y = i
      o.updateMatrix()
      ref.current!.setMatrixAt(i, o.matrix)
      ref.current!.setColorAt(i, c.setHSL(0.17 + (i % 7) * 0.006, 0.22, 0.32 + (i % 5) * 0.02))
      o.position.set(x, y, z)
      o.updateMatrix()
      trunks.current!.setMatrixAt(i, o.matrix)
    })
    ref.current!.instanceMatrix.needsUpdate = true
    trunks.current!.instanceMatrix.needsUpdate = true
    if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true
  }, [pts])
  return (
    <>
      <instancedMesh ref={ref} args={[geo, undefined, pts.length]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial roughness={0.95} flatShading />
      </instancedMesh>
      <instancedMesh ref={trunks} args={[tgeo, undefined, pts.length]} frustumCulled={false}>
        <meshStandardMaterial color="#5a4a3a" roughness={1} />
      </instancedMesh>
    </>
  )
}

/* ---------------- 建築 ---------------- */
export function useBuilt(): Built {
  return useMemo(() => buildAll(), [])
}

export function Architecture({ built }: { built: Built }) {
  const { m, marble } = useMaterials()
  const cutaway = useH((s) => s.cutaway)
  const cols = built.parts.columns
  const geos = useMemo(
    () => ({
      royal: columnGeo(0.75, 10.6, true, isTouch ? 10 : 14),
      portico: columnGeo(0.55, 25 * C, true, isTouch ? 8 : 10),
      court: columnGeo(0.45, 8, false, 10),
      facade: columnGeo(1.9, 88 * C, true, 16),
    }),
    [],
  )
  const extra = useMemo(() => built.parts.extra.map((e) => ({ geo: worldUV(e.geo), mat: e.mat })), [built])
  const colliders = built.parts.cols
  const q = useMemo(() => new THREE.Quaternion(), [])
  const e = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), [])
  return (
    <>
      {built.geos.map(([k, g]) => (
        <mesh key={k} geometry={g} material={m[k]} castShadow={k !== 'pave' && k !== 'dark' && k !== 'plaster'} receiveShadow />
      ))}
      <mesh geometry={built.cutGeo} material={m.fine} castShadow receiveShadow visible={!cutaway} />
      {extra.map((x, i) => (
        <mesh key={i} geometry={x.geo} material={m[x.mat]} castShadow receiveShadow />
      ))}
      <Columns spots={cols.royal} geo={geos.royal} H={10.6} material={marble} />
      <Columns spots={cols.portico} geo={geos.portico} H={25 * C} material={marble} />
      <Columns spots={cols.court} geo={geos.court} H={8} material={marble} />
      <Columns spots={cols.facade} geo={geos.facade} H={88 * C} material={marble} />
      <Steles spots={built.parts.steles} />
      <Trees />
      <Terrain />
      <RigidBody type="fixed" colliders={false}>
        {colliders.map((c, i) => {
          if (c.k === 'box') {
            e.set(c.rx ?? 0, c.ry ?? 0, 0, 'YXZ')
            q.setFromEuler(e)
            return <CuboidCollider key={i} args={c.h} position={c.p} quaternion={[q.x, q.y, q.z, q.w]} />
          }
          if (c.k === 'cyl') return <CylinderCollider key={i} args={[c.hh, c.r]} position={c.p} />
          return <ConvexHullCollider key={i} args={[new Float32Array(c.pts)]} />
        })}
      </RigidBody>
    </>
  )
}

/** 矮欄上的警告石碑（希臘文） */
function Steles({ spots }: { spots: { x: number; z: number; ry: number }[] }) {
  const slab = useRef<THREE.InstancedMesh>(null)
  const face = useRef<THREE.InstancedMesh>(null)
  const geo = useMemo(() => new THREE.BoxGeometry(0.85, 0.6, 0.3), [])
  const fgeo = useMemo(() => new THREE.PlaneGeometry(0.8, 0.6), [])
  const fmat = useMemo(() => new THREE.MeshStandardMaterial({ map: inscriptionTex(), roughness: 0.9 }), [])
  useEffect(() => {
    const o = new THREE.Object3D()
    const mx = cx((SOREG.w + SOREG.e) / 2)
    spots.forEach((s, i) => {
      // 朝外（背對內院）
      const ox = s.x - mx
      const oz = s.z
      const yaw = Math.abs(ox) / (cx(SOREG.e) - mx) > Math.abs(oz) / cz(SOREG.half) ? (ox > 0 ? Math.PI / 2 : -Math.PI / 2) : oz > 0 ? 0 : Math.PI
      o.rotation.set(0, yaw, 0)
      const dx = Math.sin(yaw)
      const dz = Math.cos(yaw)
      o.position.set(s.x + dx * 0.35, 1.05, s.z + dz * 0.35)
      o.updateMatrix()
      slab.current!.setMatrixAt(i, o.matrix)
      o.position.set(s.x + dx * 0.51, 1.05, s.z + dz * 0.51)
      o.updateMatrix()
      face.current!.setMatrixAt(i, o.matrix)
    })
    slab.current!.instanceMatrix.needsUpdate = true
    face.current!.instanceMatrix.needsUpdate = true
  }, [spots])
  return (
    <>
      <instancedMesh ref={slab} args={[geo, undefined, spots.length]} castShadow receiveShadow frustumCulled={false}>
        <meshStandardMaterial color="#e6dcc6" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={face} args={[fgeo, fmat, spots.length]} frustumCulled={false} />
    </>
  )
}

/* ---------------- H-3 聖所內部、金葡萄樹、幔子 ---------------- */
function vineGeo() {
  const parts: THREE.BufferGeometry[] = []
  const x = cx(57) + 0.3
  const y0 = Y4 + 20 * C + 0.9
  const zw = 15 * C
  for (let tier = 0; tier < 3; tier++) {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 24; i++) {
      const t = i / 24
      pts.push(new THREE.Vector3(x + Math.sin(t * 13 + tier) * 0.08, y0 + tier * 2.3 + Math.sin(t * Math.PI * 4 + tier * 2) * 0.55, -zw + t * zw * 2))
    }
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.07, 5))
    // 葉子與葡萄串（約瑟夫：葡萄串像人那麼高——這裡縮小）
    for (let i = 0; i < 22; i++) {
      const t = (i + 0.5) / 22
      const p = new THREE.CatmullRomCurve3(pts).getPoint(t)
      const leaf = new THREE.OctahedronGeometry(0.32, 0).scale(0.25, 1, 1.1)
      leaf.rotateX(i * 1.3)
      leaf.translate(p.x + 0.05, p.y + 0.25, p.z)
      parts.push(leaf)
      if (i % 3 === 1) {
        for (let k = 0; k < 14; k++) {
          const row = Math.floor(Math.sqrt(k * 2))
          const g = new THREE.IcosahedronGeometry(0.09, 0)
          g.translate(p.x + 0.12, p.y - 0.2 - row * 0.14, p.z + ((k % 4) - 1.5) * 0.12 * (1 - row * 0.12))
          parts.push(g)
        }
      }
    }
  }
  return mergeSimple(parts.map((g) => (g.index ? g.toNonIndexed() : g)))
}

function curtainGeo(w: number, h: number, folds: number) {
  const g = new THREE.PlaneGeometry(w, h, folds * 6, 8)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / w) * folds * Math.PI * 2) * 0.09)
  g.computeVertexNormals()
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3))
  return g
}

export function Sanctuary() {
  const vine = useMemo(vineGeo, [])
  const lamp = useMemo(buildLampstand, [])
  const table = useMemo(buildTable, [])
  const inc = useMemo(buildIncenseAltar, [])
  const laver = useMemo(buildLaver, [])
  const veilMat = useMemo(() => woven('veil', [10 * C, 20 * C]), [])
  const outerVeil = useMemo(() => curtainGeo(10 * C + 0.4, 20 * C, 5), [])
  const innerVeil = useMemo(() => curtainGeo(20 * C, 40 * C, 9), [])
  const y = Y4
  return (
    <group>
      <mesh geometry={vine} material={baseMat.gold} castShadow />
      {/* 聖所門前的巴比倫幔子（約瑟夫《戰記》5.5.4）：半收起，看得到金門 */}
      <mesh geometry={outerVeil} material={veilMat} position={[cx(57) + 0.5, y + 10 * C, 0]} rotation={[0, Math.PI / 2, 0]} />
      {/* 聖所與至聖所之間的兩層幔子（米示拿〈約瑪〉5:1） */}
      {[10, 11].map((c) => (
        <mesh key={c} geometry={innerVeil} material={veilMat} position={[cx(c), y + 20 * C, 0]} rotation={[0, Math.PI / 2, 0]} />
      ))}
      {/* 聖所的器具：以會幕的模型為參考，以肘建模 */}
      <group position={[cx(26), y, cz(4.5)]} scale={C} rotation={[0, Math.PI / 2, 0]}>
        <mesh geometry={lamp.gold} material={sacredMat.goldFine} />
        <mesh geometry={lamp.oil} material={sacredMat.oil} />
      </group>
      <group position={[cx(26), y, cz(-4.5)]} scale={C}>
        <mesh geometry={table.gold} material={sacredMat.gold} />
        <mesh geometry={table.bread} material={sacredMat.bread} />
      </group>
      <group position={[cx(16), y, 0]} scale={C}>
        <mesh geometry={inc.gold} material={sacredMat.gold} />
        <mesh geometry={inc.coal} material={sacredMat.incenseCoals} />
      </group>
      <pointLight position={[cx(26), y + 3, cz(3)]} color="#ffb070" intensity={30} distance={26} decay={1.6} />
      <pointLight position={[cx(0), y + 6, 0]} color="#ffcf9a" intensity={4} distance={14} decay={2} />
      {/* 洗濯盆（殿與祭壇之間偏南；米多特 3:6）：放大 1.6 倍 */}
      <group position={[cx(84), Y3, cz(7)]} scale={1.6}>
        <mesh geometry={laver.bronze} material={sacredMat.bronze} castShadow receiveShadow />
      </group>
    </group>
  )
}

/**
 * 空氣中的塵埃：玩家周圍緩緩飄的細小亮點（逆光時最明顯），晨光斜照下的殿院不再是乾淨的 CG 空氣。
 * 一次 draw call；跟著鏡頭換位置（環繞取模），不會一下子全部消失。
 */
export function Dust({ count = 700 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null)
  const { geo, mat } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const p = new Float32Array(count * 3)
    const sd = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      p[i * 3] = Math.random() * 36
      p[i * 3 + 1] = Math.random() * 14
      p[i * 3 + 2] = Math.random() * 36
      sd[i] = Math.random()
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uSun: { value: SUN_DIR.clone() } },
      vertexShader: `
        attribute float aSeed;
        uniform float uTime; uniform vec3 uCam; uniform vec3 uSun;
        varying float vA;
        void main(){
          vec3 p = position + vec3(sin(uTime*0.07 + aSeed*40.0)*2.0, uTime*0.05*(0.3+aSeed), cos(uTime*0.05 + aSeed*30.0)*2.0);
          vec3 box = vec3(36.0, 14.0, 36.0);
          vec3 base = uCam - vec3(18.0, 4.0, 18.0);
          p = base + mod(p - base, box);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = -mv.z;
          // 朝太陽方向看（逆光）時較亮；邊界淡出
          vec3 vd = normalize(p - uCam);
          float back = pow(max(0.0, dot(vd, uSun)), 3.0);
          vec3 q = (p - base) / box;
          float edge = smoothstep(0.0, 0.12, q.x) * smoothstep(1.0, 0.88, q.x) * smoothstep(0.0, 0.12, q.z) * smoothstep(1.0, 0.88, q.z) * smoothstep(1.0, 0.8, q.y);
          vA = (0.18 + 0.8 * back) * edge * (0.5 + 0.5 * sin(uTime * (0.6 + aSeed) + aSeed * 20.0));
          gl_PointSize = clamp(26.0 / d, 1.0, 5.0);
        }`,
      fragmentShader: `
        varying float vA;
        void main(){
          vec2 c = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.0, length(c)) * vA;
          gl_FragColor = vec4(vec3(1.0, 0.9, 0.72) * a * 0.55, a);
        }`,
    })
    return { geo: g, mat: m }
  }, [count])
  useFrame((state) => {
    mat.uniforms.uTime.value = state.clock.elapsedTime
    mat.uniforms.uCam.value.copy(state.camera.position)
  })
  return <points ref={ref} geometry={geo} material={mat} frustumCulled={false} userData={{ noPathTrace: true }} />
}

/** 祭壇上的火與煙：東邊的大柴堆（火最大）、西南燒香用的炭火堆（小火）；柴本身在 build.ts 的 altar() */
export function AltarFire() {
  const top = Y3 + 9 * C
  const x = cx(ALTAR.x)
  const items = useMemo(
    () => [
      { p: [x + 6 * C - 0.6, top + 0.5, -0.6] as [number, number, number], w: 2.6, h: 3.0 },
      { p: [x + 6 * C + 0.9, top + 0.5, 0.8] as [number, number, number], w: 2.1, h: 2.3 },
      { p: [x + 6 * C - 0.1, top + 0.5, 1.6] as [number, number, number], w: 1.5, h: 1.6 },
      { p: [x - 6 * C, top + 0.3, 6 * C] as [number, number, number], w: 0.9, h: 0.8 },
    ],
    [x, top],
  )
  return (
    <group>
      <Flames items={items} turbulence={1.2} intensity={1.2} seed={9} />
      <FireLight position={[x + 6 * C, top + 1.5, 0]} intensity={40} distance={30} decay={1.5} />
      <Smoke count={110} spread={1.8} height={40} size={4} speed={0.09} swirl={0.5} opacity={0.22} position={[x + 6 * C, top + 1, 0]} />
    </group>
  )
}
