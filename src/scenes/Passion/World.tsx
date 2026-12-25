/**
 * 最後一週路線的 3D 世界：地形、建築（合併幾何）、碰撞、橄欖樹與園子的花叢、桌上的餅與杯、細麻布、
 * 油醡的石輪、汲淪溪的細流、谷裡的夜霧與園子的晨霧、照進空墳的晨光。
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, CylinderCollider, RigidBody, TrimeshCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { linenMaps, sandMaps, woodMaps } from '../../pbr'
import { useStore } from '../../store'
import { Mesher } from '../Galilee/boats'
import { limeMaps, mistTex, mudMaps, waterNormal } from '../Galilee/tex'
import { NEAR, farTerrain, groundH, nearTerrain } from './terrain'
import { buildAll, type Built, type MatKey } from './build'
import { SUN_DIR, TOMB, YG, YQ } from './data'
import { tod } from './state'

/* ---------------- 材質 ---------------- */
type Mats = Record<MatKey, THREE.Material>
let cache: Mats | null = null
export function resetMaterials() {
  cache = null
}
export function useMaterials(): Mats {
  return useMemo(() => (cache ??= makeMaterials()), [])
}
function makeMaterials(): Mats {
  const st = limeMaps('stone')
  const pl = limeMaps('plaster')
  const rk = limeMaps('rock')
  const mud = mudMaps()
  const wd = woodMaps([1, 1])
  const ln = linenMaps([6, 6])
  // 合併的方塊沒有底面：陰影要用雙面算，屋頂才擋得住月光
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, shadowSide: THREE.DoubleSide, ...p })
  return {
    lime: std({ map: st.map, normalMap: st.normalMap, roughness: 0.88, normalScale: new THREE.Vector2(1.2, 1.2) }),
    plaster: std({ map: pl.map, normalMap: pl.normalMap, roughness: 0.92 }),
    pave: std({ map: st.map, normalMap: st.normalMap, roughness: 0.8, normalScale: new THREE.Vector2(1.6, 1.6) }),
    rock: std({ map: rk.map, normalMap: rk.normalMap, roughness: 0.95, normalScale: new THREE.Vector2(1.6, 1.6) }),
    wood: std({ map: wd.map, normalMap: wd.normalMap, roughnessMap: wd.roughnessMap, roughness: 0.85 }),
    dark: std({ roughness: 1 }),
    roof: std({ map: mud.map, normalMap: mud.normalMap, roughness: 1 }),
    cloth: std({ map: ln.map, normalMap: ln.normalMap, roughness: 0.95 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }),
    gold: std({ metalness: 0.9, roughness: 0.38 }),
    clay: std({ roughness: 0.85 }),
  }
}

/* ---------------- 地形 ---------------- */
function Terrain() {
  const quality = useStore((s) => s.quality)
  const { near, far, mat, verts, idx } = useMemo(() => {
    const near = nearTerrain()
    const far = farTerrain(9000, quality === 'low' ? 56 : 96, quality === 'low' ? 112 : 200)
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

/* ---------------- 建築與碰撞 ---------------- */
export function useBuilt(): Built {
  return useMemo(() => buildAll(), [])
}

export function Architecture({ built }: { built: Built }) {
  const m = useMaterials()
  const geos = useMemo(() => [...built.parts.g.entries()].map(([k, b]) => [k, b.geometry()] as const), [built])
  const colliders = useMemo(() => {
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    return built.parts.cols.map((c) => {
      if (c.k === 'box') {
        e.set(c.rx ?? 0, c.ry ?? 0, 0, 'YXZ')
        q.setFromEuler(e)
      } else {
        e.set(c.rx ?? 0, 0, c.rz ?? 0, 'XYZ')
        q.setFromEuler(e)
      }
      return { c, q: [q.x, q.y, q.z, q.w] as [number, number, number, number] }
    })
  }, [built])
  return (
    <>
      {geos.map(([k, g]) => (
        <mesh key={k} geometry={g} material={m[k]} castShadow={k !== 'glow' && k !== 'dark' && k !== 'cloth'} receiveShadow={k !== 'glow'} />
      ))}
      <Terrain />
      <RigidBody type="fixed" colliders={false}>
        {colliders.map(({ c, q }, i) =>
          c.k === 'box' ? <CuboidCollider key={i} args={c.h} position={c.p} quaternion={q} /> : <CylinderCollider key={i} args={[c.hh, c.r]} position={c.p} quaternion={q} />,
        )}
      </RigidBody>
      <Props built={built} />
      <Trees built={built} />
      <Kidron />
      <TombLight />
    </>
  )
}

/* ---------------- 陶罐、餅、杯、細麻布、石輪 ---------------- */
function lathe(pts: number[][], seg = 10) {
  return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg)
}
const jarGeo = () => lathe([[0.001, 0], [0.1, 0.01], [0.16, 0.08], [0.2, 0.22], [0.19, 0.36], [0.13, 0.46], [0.08, 0.5], [0.085, 0.56], [0.07, 0.57]])
const cupGeo = () => lathe([[0.001, 0], [0.03, 0], [0.03, 0.02], [0.012, 0.03], [0.012, 0.05], [0.045, 0.07], [0.05, 0.11], [0.044, 0.11], [0.038, 0.075]], 10)
function breadGeo() {
  // 無酵餅：薄薄的圓餅，邊緣不規則、表面有焦點（頂點色）
  const g = new THREE.CylinderGeometry(0.15, 0.155, 0.018, 14, 1)
  g.translate(0, 0.009, 0)
  const p = g.attributes.position
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    const a = Math.atan2(z, x)
    const k = 1 + 0.06 * Math.sin(a * 5) + 0.04 * Math.sin(a * 9 + 1)
    p.setX(i, x * k)
    p.setZ(i, z * k)
    const burnt = Math.sin(x * 61) * Math.sin(z * 53) > 0.6 ? 0.7 : 1
    col[i * 3] = 0.93 * burnt
    col[i * 3 + 1] = 0.82 * burnt
    col[i * 3 + 2] = 0.6 * burnt
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

function Instanced({ geo, mat, spots, color, castShadow = true, rot = true }: { geo: THREE.BufferGeometry; mat: THREE.Material; spots: [number, number, number, number][]; color?: (i: number) => string; castShadow?: boolean; rot?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const im = ref.current
    if (!im) return
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    spots.forEach(([x, y, z, s], i) => {
      o.position.set(x, y, z)
      o.rotation.set(0, rot ? i * 2.3 + s * 7 : 0, 0)
      o.scale.setScalar(s)
      o.updateMatrix()
      im.setMatrixAt(i, o.matrix)
      if (color) im.setColorAt(i, c.set(color(i)))
    })
    im.instanceMatrix.needsUpdate = true
    if (im.instanceColor) im.instanceColor.needsUpdate = true
    im.computeBoundingSphere()
  }, [spots, color, rot])
  if (!spots.length) return null
  return <instancedMesh ref={ref} args={[geo, mat, spots.length]} castShadow={castShadow} receiveShadow />
}

function Props({ built }: { built: Built }) {
  const P = built.parts
  const m = useMaterials()
  const { jar, cup, bread, clay, wine, breadM, linenG } = useMemo(() => {
    const clay = new THREE.MeshStandardMaterial({ color: '#b47650', roughness: 0.85 })
    const wine = new THREE.MeshStandardMaterial({ color: '#8a6a4a', roughness: 0.55 })
    const breadM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
    // 細麻布與手巾：攤開的有皺褶的布；捲起來的裹頭巾
    const M = new Mesher()
    for (const l of P.linens) {
      if (l.roll) {
        const g = new THREE.CylinderGeometry(0.085, 0.09, l.d, 10, 1)
        g.rotateZ(Math.PI / 2)
        M.add(g, new THREE.Matrix4().compose(new THREE.Vector3(l.x, l.y + 0.085, l.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, l.ry + Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1)), '#efe8da')
        continue
      }
      const g = new THREE.PlaneGeometry(l.w, l.d, 8, 14)
      g.rotateX(-Math.PI / 2)
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i)
        const z = p.getZ(i)
        p.setY(i, 0.012 + Math.max(0, Math.sin(z * 11 + x * 3) * 0.018 + Math.sin(z * 23) * 0.008) + (Math.abs(x) > l.w * 0.42 ? -0.01 : 0.02))
      }
      g.computeVertexNormals()
      M.add(g, new THREE.Matrix4().compose(new THREE.Vector3(l.x, l.y, l.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, l.ry, 0)), new THREE.Vector3(1, 1, 1)), '#f2ece0')
    }
    return { jar: jarGeo(), cup: cupGeo(), bread: breadGeo(), clay, wine, breadM, linenG: M.geometry() }
  }, [P])
  const wheel = useMemo(() => new THREE.CylinderGeometry(0.62, 0.62, 0.34, 20).rotateZ(Math.PI / 2), [])
  return (
    <>
      <Instanced geo={jar} mat={clay} spots={P.jars} color={(i) => ['#b97a52', '#c98e62', '#a86a48', '#d0a070'][i % 4]} />
      <Instanced geo={cup} mat={wine} spots={P.cups} castShadow={false} />
      <Instanced geo={bread} mat={breadM} spots={P.breads} castShadow={false} />
      <mesh geometry={linenG} material={m.cloth} receiveShadow castShadow />
      {/* 油醡的石輪（立在壓碎槽裡，碰撞在 build.ts） */}
      <mesh geometry={wheel} material={m.rock} position={[86.45, YG + 0.68 + 0.62, -22]} castShadow receiveShadow />
    </>
  )
}

/* ---------------- 橄欖樹、園子的花叢 ---------------- */
function oliveGeos() {
  // 老橄欖樹：樹冠是幾團銀綠色的葉叢（下面較暗）；樹幹粗短、扭轉、裂成幾股
  const M = new Mesher()
  const blobs: [number, number, number, number][] = [
    [0, 2.9, 0, 1.25],
    [1.1, 2.5, 0.4, 1.0],
    [-1.0, 2.6, -0.3, 1.05],
    [0.3, 3.5, -0.6, 0.85],
    [-0.3, 2.4, 1.0, 0.9],
    [0.7, 2.2, -1.0, 0.8],
    [-0.6, 3.4, 0.5, 0.75],
  ]
  for (const [x, y, z, rad] of blobs) {
    const g0 = new THREE.IcosahedronGeometry(rad, 1)
    g0.deleteAttribute('normal')
    g0.deleteAttribute('uv')
    const g = mergeVertices(g0)
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
    const p = g.attributes.position
    const col = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i)
      const py = p.getY(i)
      const pz = p.getZ(i)
      const k = 1 + 0.22 * Math.sin(px * 6.1 + x * 3) * Math.cos(pz * 5.3 + py * 4) + 0.1 * Math.sin(py * 11 + pz * 9)
      p.setXYZ(i, px * k + x, py * 0.7 * k + y, pz * k + z)
      const shade = 0.5 + 0.5 * Math.min(1, Math.max(0, (py / rad + 0.6) / 1.4))
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = shade
    }
    g.computeVertexNormals()
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const ng = g.toNonIndexed()
    const m0 = M.pos.length / 3
    M.add(ng, new THREE.Matrix4(), '#ffffff')
    const nc = ng.attributes.color
    for (let i = 0; i < nc.count; i++) {
      M.col[(m0 + i) * 3] = nc.getX(i)
      M.col[(m0 + i) * 3 + 1] = nc.getY(i)
      M.col[(m0 + i) * 3 + 2] = nc.getZ(i)
    }
  }
  const crown = M.geometry()
  const T = new Mesher()
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  T.rod(V(0, -0.3, 0), V(0.2, 1.0, 0.1), 0.5, '#5e5040', 9, 0.32)
  T.rod(V(0.3, -0.3, -0.25), V(0.42, 0.9, -0.12), 0.3, '#544838', 7, 0.2)
  T.rod(V(-0.28, -0.3, 0.2), V(-0.25, 0.85, 0.15), 0.26, '#5a4c3c', 7, 0.18)
  T.rod(V(0.2, 0.95, 0.1), V(1.0, 2.3, 0.4), 0.2, '#5e5040', 6, 0.09)
  T.rod(V(0.1, 0.95, 0.05), V(-0.8, 2.4, -0.3), 0.21, '#544838', 6, 0.09)
  T.rod(V(0.2, 1.0, 0.1), V(0.1, 2.9, -0.4), 0.16, '#5e5040', 6, 0.08)
  T.rod(V(-0.25, 0.8, 0.15), V(-0.4, 2.1, 0.9), 0.15, '#5a4c3c', 6, 0.07)
  return { crown, trunk: T.geometry() }
}
function Trees({ built }: { built: Built }) {
  const quality = useStore((s) => s.quality)
  const { crown, trunk } = useMemo(oliveGeos, [])
  const leaf = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b4bc9c', roughness: 0.8, vertexColors: true }), [])
  const bark = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), [])
  const shrub = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(0.6, 0)
    g.scale(1, 0.7, 1)
    g.translate(0, 0.3, 0)
    return g
  }, [])
  const shrubM = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6f8248', roughness: 0.9, flatShading: true }), [])
  // 走不到的山坡上的樹：low 畫質只留一半
  const olives = useMemo(() => (quality === 'low' ? built.parts.olives.filter((o, i) => o[0] < 96 || i % 2 === 0) : built.parts.olives), [built, quality])
  const crownCol = (i: number) => ['#a4ad8c', '#9aa486', '#aab494', '#939e80'][i % 4]
  const flowerCol = (i: number) => ['#6f8248', '#7d8c4e', '#c8282a', '#e8c43a', '#f2eee6', '#667a40'][i % 6]
  return (
    <>
      <Instanced geo={crown} mat={leaf} spots={olives} color={crownCol} />
      <Instanced geo={trunk} mat={bark} spots={olives} />
      <Instanced geo={shrub} mat={shrubM} spots={built.parts.shrubs} color={flowerCol} castShadow={false} />
    </>
  )
}

/* ---------------- 汲淪溪的細流、谷裡的夜霧、園子的晨霧 ---------------- */
function Kidron() {
  const quality = useStore((s) => s.quality)
  const water = useMemo(() => {
    const n = waterNormal()
    const m = new THREE.MeshStandardMaterial({ color: '#1e3038', roughness: 0.06, metalness: 0, normalMap: n, normalScale: new THREE.Vector2(0.4, 0.4), envMapIntensity: 1 })
    return m
  }, [])
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1.9, NEAR.z1 - NEAR.z0, 2, 60)
    g.rotateX(-Math.PI / 2)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i) + (NEAR.z0 + NEAR.z1) / 2
      p.setX(i, p.getX(i) + Math.sin(z * 0.08) * 0.9)
      p.setZ(i, z)
      p.setY(i, -0.22)
    }
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * 40)
    return g
  }, [])
  useFrame((st) => {
    const n = water.normalMap
    if (n) n.offset.set(0, -st.clock.elapsedTime * 0.12)
  })
  const tex = useMemo(mistTex, [])
  const mist = useMemo(() => {
    let s = 5
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
    const night = Array.from({ length: quality === 'low' ? 5 : 10 }, () => ({ x: -10 + r() * 20, y: 1.2 + r() * 1.5, z: -80 + r() * 140, w: 22 + r() * 24, h: 3.5 + r() * 2.5, o: 0.18 + r() * 0.16, dawn: false }))
    const dawn = Array.from({ length: quality === 'low' ? 4 : 7 }, () => ({ x: -262 + r() * 50, y: YQ + 1.2 + r() * 1.5, z: -50 + r() * 90, w: 12 + r() * 14, h: 3 + r() * 2, o: 0.1 + r() * 0.12, dawn: true }))
    return [...night, ...dawn]
  }, [quality])
  const refs = useRef<(THREE.Mesh | null)[]>([])
  useFrame((st) => {
    const cam = st.camera.position
    const t = st.clock.elapsedTime
    refs.current.forEach((m, i) => {
      if (!m) return
      const it = mist[i]
      m.position.set(it.x + Math.sin(t * 0.03 + i) * 3, it.y, it.z + Math.cos(t * 0.02 + i * 2) * 4)
      m.rotation.y = Math.atan2(cam.x - m.position.x, cam.z - m.position.z)
      const mat = m.material as THREE.MeshBasicMaterial
      mat.opacity = it.o * (it.dawn ? tod.v : 1 - tod.v)
      mat.color.set(it.dawn ? '#fff0e0' : '#8fa2c8')
      m.visible = mat.opacity > 0.01
    })
  })
  return (
    <>
      <mesh geometry={geo} material={water} receiveShadow userData={{ noPathTrace: true }} />
      {mist.map((it, i) => (
        <mesh key={i} ref={(m) => void (refs.current[i] = m)} renderOrder={3} userData={{ noPathTrace: true }}>
          <planeGeometry args={[it.w, it.h]} />
          <meshBasicMaterial map={tex} transparent opacity={it.o} depthWrite={false} fog />
        </mesh>
      ))}
    </>
  )
}

/** 清晨的陽光從墓門照進墓室：一道看得見的光束與飄浮的塵埃（只在清晨） */
function TombLight() {
  const { geo, mat, dust, dustM } = useMemo(() => {
    const D = TOMB.door
    const sun = new THREE.Vector3(...SUN_DIR).normalize()
    // 光束：從門口往墓裡（沿著光的方向 -sun）的四角柱
    const len = 5.2
    const g = new THREE.BoxGeometry(1, 1, 1, 1, 1, 1)
    g.translate(0.5, 0, 0)
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uAmt: { value: 0 } },
      vertexShader: `varying vec3 vL; void main(){ vL = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uAmt; varying vec3 vL; void main(){
        float a = (1.0 - vL.x) * smoothstep(0.0, 0.15, vL.x) * (1.0 - pow(abs(vL.y) * 2.0, 4.0)) * (1.0 - pow(abs(vL.z) * 2.0, 4.0));
        gl_FragColor = vec4(vec3(1.0, 0.78, 0.5) * a * uAmt, 1.0); }`,
    })
    const dir = sun.clone().negate()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir)
    const m = new THREE.Matrix4().compose(new THREE.Vector3(D.x1 + 0.6, YQ + D.h * 0.55, (D.z0 + D.z1) / 2), q, new THREE.Vector3(len, D.h * 0.85, D.z1 - D.z0))
    g.applyMatrix4(m)
    // 塵埃
    const n = 160
    const pos = new Float32Array(n * 3)
    let s = 3
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
    for (let i = 0; i < n; i++) {
      const t = r() * len
      const p = new THREE.Vector3(D.x1 + 0.6, YQ + 0.2 + r() * D.h * 0.9, (D.z0 + D.z1) / 2 + (r() - 0.5) * 1.1).addScaledVector(dir, t)
      pos.set([p.x, p.y, p.z], i * 3)
    }
    const dust = new THREE.BufferGeometry()
    dust.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const dustM = new THREE.PointsMaterial({ color: '#ffe0b0', size: 0.025, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
    return { geo: g, mat, dust, dustM }
  }, [])
  const pts = useRef<THREE.Points>(null)
  useFrame((st) => {
    const v = THREE.MathUtils.smoothstep(tod.v, 0.6, 1)
    mat.uniforms.uAmt.value = v * 0.16
    dustM.opacity = v * 0.9
    if (pts.current) pts.current.position.y = Math.sin(st.clock.elapsedTime * 0.2) * 0.05
  })
  return (
    <>
      <mesh geometry={geo} material={mat} renderOrder={7} userData={{ noPathTrace: true }} />
      <points ref={pts} geometry={dust} material={dustM} userData={{ noPathTrace: true }} />
    </>
  )
}

export { groundH }
