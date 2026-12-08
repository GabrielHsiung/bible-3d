/**
 * 加利利的 3D 世界：清晨的光、天空與空氣透視、湖面（反射天空與山、波紋、晨霧）、地形、建築（合併幾何）、碰撞、
 * 橄欖樹、棕樹、葡萄樹、春天的野花、陶罐籃子與魚、曬的網、驢拉的磨、油醡的石輪、拖上岸的船。
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment, Sky } from '@react-three/drei'
import { CuboidCollider, CylinderCollider, RigidBody, TrimeshCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { linenMaps, sandMaps, woodMaps } from '../../pbr'
import { input, useStore } from '../../store'
import { quern } from '../../components/people/props'
import { peopleMaterials } from '../../components/people/materials'
import { MILL, NZ, shoreZ } from './data'
import { buildAll, gangplanks, type Built, type MatKey } from './build'
import { Mesher, boatGeometry } from './boats'
import { farTerrain, groundH, nearTerrain, shoreLine } from './terrain'
import { basaltMaps, limeMaps, mistTex, mudMaps, netTex, waterNormal } from './tex'

const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
/** 清晨的太陽：從東南東的戈蘭高地升起，仰角約 12°（與共用後製的光束方向一致） */
export const SUN_DIR = new THREE.Vector3(0.8, 0.2, 0.5).normalize()

/* ---------------- 光線、天空、空氣透視 ---------------- */
export function GalileeLights() {
  const quality = useStore((s) => s.quality)
  const sun = useRef<THREE.DirectionalLight>(null)
  const { scene } = useThree()
  const mapSize = quality === 'high' ? (isTouch ? 2048 : 4096) : quality === 'medium' ? 2048 : 1024
  const ext = quality === 'low' ? 50 : 75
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
    s.position.set(x + SUN_DIR.x * 300, input.player.y + SUN_DIR.y * 300, z + SUN_DIR.z * 300)
    s.target.updateMatrixWorld()
  })
  const envTerrain = useMemo(() => farTerrain(14000, 40, 64), [])
  const sky = { distance: 9000, sunPosition: SUN_DIR.clone().multiplyScalar(100).toArray(), turbidity: 3.2, rayleigh: 2.2, mieCoefficient: 0.005, mieDirectionalG: 0.88 }
  return (
    <>
      <Sky {...sky} />
      {/* 環境反射：程序天空＋遠山（湖面會反射天空與戈蘭高地） */}
      <Environment resolution={128} frames={1} environmentIntensity={0.42}>
        <Sky {...sky} />
        <mesh geometry={envTerrain} position={[0, -2, 100]}>
          <meshBasicMaterial vertexColors color="#8a8f98" />
        </mesh>
        <mesh position={[0, -60, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[30000, 16]} />
          <meshBasicMaterial color="#5d7480" />
        </mesh>
      </Environment>
      <hemisphereLight args={['#c8d6ea', '#7a6a58', 0.5]} />
      <directionalLight
        ref={sun}
        intensity={3.1}
        color="#ffd2a2"
        castShadow
        shadow-mapSize={[mapSize, mapSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.05}
        shadow-camera-left={-ext}
        shadow-camera-right={ext}
        shadow-camera-top={ext}
        shadow-camera-bottom={-ext}
        shadow-camera-near={20}
        shadow-camera-far={700}
      />
      {/* 空氣透視：湖上清晨的水氣，對岸的戈蘭高地偏藍偏淡 */}
      <fogExp2 attach="fog" args={['#c4ccd2', 0.00016]} />
    </>
  )
}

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
  const ba = basaltMaps()
  const lf = basaltMaps(true)
  const mud = mudMaps()
  const pl = limeMaps('plaster')
  const st = limeMaps('stone')
  const rk = limeMaps('rock')
  const wd = woodMaps([1, 1])
  const ln = linenMaps([8, 8])
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...p })
  return {
    basalt: std({ map: ba.map, normalMap: ba.normalMap, roughnessMap: ba.roughnessMap, roughness: 1, normalScale: new THREE.Vector2(1.3, 1.3) }),
    roof: std({ map: mud.map, normalMap: mud.normalMap, roughness: 1, normalScale: new THREE.Vector2(1.2, 1.2) }),
    plaster: std({ map: pl.map, normalMap: pl.normalMap, roughness: 0.92 }),
    lime: std({ map: st.map, normalMap: st.normalMap, roughness: 0.85 }),
    limewall: std({ map: lf.map, normalMap: lf.normalMap, roughnessMap: lf.roughnessMap, roughness: 1, normalScale: new THREE.Vector2(1.2, 1.2) }),
    rock: std({ map: rk.map, normalMap: rk.normalMap, roughness: 0.95, normalScale: new THREE.Vector2(1.5, 1.5) }),
    wood: std({ map: wd.map, normalMap: wd.normalMap, roughnessMap: wd.roughnessMap, roughness: 0.85 }),
    dark: std({ roughness: 1 }),
    soil: std({ map: mud.map, normalMap: mud.normalMap, roughness: 1, color: '#d0b896' }),
    cloth: std({ map: ln.map, normalMap: ln.normalMap, roughness: 0.95, side: THREE.DoubleSide }),
  }
}

/* ---------------- 地形 ---------------- */
function Terrain() {
  const quality = useStore((s) => s.quality)
  const { near, far, mat, verts, idx } = useMemo(() => {
    const near = nearTerrain()
    const far = farTerrain(14000, quality === 'low' ? 60 : 110, quality === 'low' ? 128 : 256)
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

/* ---------------- 湖面 ---------------- */
export function Lake() {
  const quality = useStore((s) => s.quality)
  const mat = useMemo(() => {
    const n = waterNormal()
    n.repeat.set(1, 1)
    const m = new THREE.MeshStandardMaterial({
      color: '#2a4e58',
      roughness: 0.07,
      metalness: 0,
      normalMap: n,
      normalScale: new THREE.Vector2(0.32, 0.32),
      envMapIntensity: 1.35,
      transparent: true,
    })
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = { value: 0 }
      m.userData.shader = s
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vWp;')
        .replace(
          '#include <normal_fragment_maps>',
          `
          vec2 wuv = vWp.xz / 7.0;
          vec3 n1 = texture2D(normalMap, wuv + vec2(uTime * 0.011, uTime * 0.007)).xyz * 2.0 - 1.0;
          vec3 n2 = texture2D(normalMap, wuv * 0.29 + vec2(-uTime * 0.004, uTime * 0.009)).xyz * 2.0 - 1.0;
          vec3 n3 = texture2D(normalMap, wuv * 2.7 + vec2(uTime * 0.02, -uTime * 0.015)).xyz * 2.0 - 1.0;
          vec3 mapN = normalize(n1 + n2 * 1.2 + n3 * 0.45);
          // 遠處的波紋淡掉（避免閃爍），湖面變得像鏡子
          float fade = 1.0 - smoothstep(60.0, 900.0, length(vViewPosition));
          mapN.xy *= normalScale * (0.35 + 0.65 * fade);
          normal = normalize( tbn * mapN );
          `,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // 岸邊淺水：看得到湖底，顏色偏綠
          float sz = 2.0 + 3.0 * sin(vWp.x / 70.0);
          float dsh = vWp.z - sz;
          float shallow = 1.0 - smoothstep(0.0, 22.0, dsh);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.38, 0.30), shallow * 0.6 * step(abs(vWp.x), 400.0));
          diffuseColor.a = mix(0.97, 0.42, shallow * step(abs(vWp.x), 400.0));`,
        )
    }
    return m
  }, [])
  useEffect(() => {
    mat.normalScale.setScalar(quality === 'low' ? 0.22 : 0.32)
  }, [quality, mat])
  useFrame((st) => {
    const s = mat.userData.shader as { uniforms: { uTime: { value: number } } } | undefined
    if (s) s.uniforms.uTime.value = st.clock.elapsedTime
  })
  const geo = useMemo(() => {
    // 一大片湖面（中心在湖中，40 km 見方）
    const g = new THREE.PlaneGeometry(40000, 40000, 1, 1)
    g.rotateX(-Math.PI / 2)
    g.translate(1000, 0, 15000)
    return g
  }, [])
  return <mesh geometry={geo} material={mat} receiveShadow renderOrder={1} userData={{ noPathTrace: true }} />
}

/** 晨霧：湖面上幾片緩慢飄移的霧（面向相機的大片） */
export function Mist() {
  const quality = useStore((s) => s.quality)
  const n = quality === 'low' ? 6 : 14
  const tex = useMemo(mistTex, [])
  const items = useMemo(() => {
    let s = 7
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
    return Array.from({ length: 14 }, (_, i) => ({
      x: -600 + r() * 1500,
      z: 60 + r() * 900 + i * 30,
      y: 2 + r() * 8,
      w: 180 + r() * 260,
      h: 22 + r() * 26,
      v: 0.4 + r() * 0.8,
      o: 0.35 + r() * 0.35,
    }))
  }, [])
  const refs = useRef<(THREE.Mesh | null)[]>([])
  useFrame((st) => {
    const cam = st.camera.position
    const t = st.clock.elapsedTime
    refs.current.forEach((m, i) => {
      if (!m) return
      const it = items[i]
      m.position.set(it.x + Math.sin(t * 0.01 * it.v + i) * 60 + t * it.v * 0.6, it.y, it.z)
      m.rotation.y = Math.atan2(cam.x - m.position.x, cam.z - m.position.z)
    })
  })
  return (
    <>
      {items.slice(0, n).map((it, i) => (
        <mesh key={i} ref={(m) => void (refs.current[i] = m)} renderOrder={2} userData={{ noPathTrace: true }}>
          <planeGeometry args={[it.w, it.h]} />
          <meshBasicMaterial map={tex} transparent opacity={it.o} depthWrite={false} color="#fff4e6" fog />
        </mesh>
      ))}
    </>
  )
}

/* ---------------- 建築 ---------------- */
export function useBuilt(): Built {
  return useMemo(() => buildAll(), [])
}

export function Architecture({ built }: { built: Built }) {
  const m = useMaterials()
  const geos = useMemo(() => [...built.parts.g.entries()].map(([k, b]) => [k, b.geometry()] as const), [built])
  const quat = useMemo(() => new THREE.Quaternion(), [])
  const e = useMemo(() => new THREE.Euler(), [])
  return (
    <>
      {geos.map(([k, g]) => (
        <mesh key={k} geometry={g} material={m[k]} castShadow={k !== 'dark' && k !== 'soil'} receiveShadow />
      ))}
      <Terrain />
      <RigidBody type="fixed" colliders={false}>
        {built.parts.cols.map((c, i) => {
          if (c.k === 'box') {
            e.set(c.rx ?? 0, c.ry ?? 0, 0, 'YXZ')
            quat.setFromEuler(e)
            return <CuboidCollider key={i} args={c.h} position={c.p} quaternion={[quat.x, quat.y, quat.z, quat.w]} />
          }
          return <CylinderCollider key={i} args={[c.hh, c.r]} position={c.p} />
        })}
      </RigidBody>
      <Props built={built} />
      <Trees built={built} />
      <Flowers />
      <BeachedBoats built={built} />
      <Mill />
    </>
  )
}

/* ---------------- 陶罐、籃子、魚、網、磨 ---------------- */
function jarGeo() {
  const pts = [
    [0.001, 0],
    [0.1, 0.01],
    [0.16, 0.08],
    [0.2, 0.22],
    [0.19, 0.36],
    [0.13, 0.46],
    [0.08, 0.5],
    [0.085, 0.56],
    [0.07, 0.57],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  return new THREE.LatheGeometry(pts, 10)
}
function basketGeo() {
  const pts = [
    [0.001, 0],
    [0.2, 0.01],
    [0.25, 0.22],
    [0.27, 0.26],
    [0.23, 0.26],
    [0.21, 0.08],
    [0.001, 0.08],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  return new THREE.LatheGeometry(pts, 12)
}
function fishGeo() {
  const g = new THREE.SphereGeometry(0.1, 7, 4)
  g.scale(0.55, 0.28, 1.6)
  return g
}

function Instanced({ geo, mat, spots, scaleY = 1, color, castShadow = true }: { geo: THREE.BufferGeometry; mat: THREE.Material; spots: [number, number, number, number][]; scaleY?: number; color?: (i: number) => string; castShadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const im = ref.current
    if (!im) return
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    spots.forEach(([x, y, z, s], i) => {
      o.position.set(x, y, z)
      o.rotation.set(0, i * 2.3 + s, 0)
      o.scale.set(s, s * scaleY, s)
      o.updateMatrix()
      im.setMatrixAt(i, o.matrix)
      if (color) im.setColorAt(i, c.set(color(i)))
    })
    im.instanceMatrix.needsUpdate = true
    if (im.instanceColor) im.instanceColor.needsUpdate = true
    im.computeBoundingSphere()
  }, [spots, scaleY, color])
  if (!spots.length) return null
  return <instancedMesh ref={ref} args={[geo, mat, spots.length]} castShadow={castShadow} receiveShadow />
}

function Props({ built }: { built: Built }) {
  const P = built.parts
  const { jar, basket, fish, clay, wicker, silver, netG, netM, qGeo } = useMemo(() => {
    const clay = new THREE.MeshStandardMaterial({ color: '#b97a52', roughness: 0.85 })
    const wicker = new THREE.MeshStandardMaterial({ color: '#a8875a', roughness: 1 })
    const silver = new THREE.MeshStandardMaterial({ color: '#b8c0c0', roughness: 0.3, metalness: 0.4 })
    // 網：所有曬的網合併成一個幾何
    const M = new Mesher()
    for (const n of P.nets) {
      const g = new THREE.PlaneGeometry(n.w, n.h, 6, 3)
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 2.1) * 0.06 + (n.rx ? 0 : -Math.pow(1 - Math.abs(p.getX(i)) / (n.w / 2), 2) * 0.12))
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * n.w * 2.5, uv.getY(i) * n.h * 2.5)
      g.computeVertexNormals()
      M.add(g, new THREE.Matrix4().compose(new THREE.Vector3(n.x, n.y, n.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(n.rx, n.ry, 0, 'YXZ')), new THREE.Vector3(1, 1, 1)), '#ffffff')
    }
    const netM = new THREE.MeshStandardMaterial({ map: netTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, vertexColors: true })
    return { jar: jarGeo(), basket: basketGeo(), fish: fishGeo(), clay, wicker, silver, netG: M.geometry(), netM, qGeo: quern() }
  }, [P])
  const pm = useMemo(() => peopleMaterials(), [])
  const fishSpots = useMemo(() => P.fish.map(([x, y, z, r]) => [x, y + 0.03, z, 1 + r * 0.1] as [number, number, number, number]), [P])
  const qSpots = useMemo(() => P.querns.map(([x, y, z, r]) => [x, y, z, 1 + r * 0.0001] as [number, number, number, number]), [P])
  return (
    <>
      <Instanced geo={jar} mat={clay} spots={P.jars} color={(i) => ['#b97a52', '#c98e62', '#a86a48', '#d0a070'][i % 4]} />
      <Instanced geo={basket} mat={wicker} spots={P.baskets} />
      <Instanced geo={fish} mat={silver} spots={fishSpots} castShadow={false} />
      <Instanced geo={qGeo} mat={pm.clay} spots={qSpots} />
      <mesh geometry={netG} material={netM} castShadow receiveShadow />
    </>
  )
}

/** 驢拉的沙漏形玄武岩磨：下面圓錐形的磨底（meta），上面兩頭開口的沙漏形磨石（catillus），木框與推桿 */
export function millGeometry() {
  const M = new Mesher()
  const meta = new THREE.LatheGeometry([[0.7, 0], [0.72, 0.5], [0.55, 0.55], [0.3, 1.1], [0.001, 1.25]].map(([x, y]) => new THREE.Vector2(x, y)), 16)
  M.add(meta, new THREE.Matrix4(), '#4a4644')
  const cat = new THREE.LatheGeometry([[0.62, 0.55], [0.36, 1.05], [0.6, 1.6], [0.5, 1.62], [0.26, 1.08], [0.45, 0.6]].map(([x, y]) => new THREE.Vector2(x, y)), 16)
  M.add(cat, new THREE.Matrix4(), '#3a3836')
  M.box(0, 1.08, 0, 0.18, 0.16, 1.6, '#6e5238')
  M.rod(new THREE.Vector3(0, 1.08, 0.8), new THREE.Vector3(0, 1.0, 2.0), 0.06, '#6e5238', 6)
  return M.geometry()
}
function Mill() {
  const geo = useMemo(millGeometry, [])
  const ref = useRef<THREE.Mesh>(null)
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), [])
  useFrame((st) => {
    if (ref.current) ref.current.rotation.y = st.clock.elapsedTime * 0.35
  })
  // 油醡的石輪
  const wheel = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.75, 0.75, 0.38, 18)
    g.rotateZ(Math.PI / 2)
    return g
  }, [])
  const lime = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e6dcc8', roughness: 0.95 }), [])
  return (
    <>
      <mesh ref={ref} geometry={geo} material={mat} position={[MILL.x, 2, MILL.z]} castShadow receiveShadow />
      <mesh geometry={wheel} material={lime} position={[NZ.x + 30, NZ.y + 0.65 + 0.75, NZ.z - 8]} rotation={[0, 0.5, 0]} castShadow />
    </>
  )
}

/* ---------------- 樹與野花 ---------------- */
function oliveGeos() {
  // 樹冠：七團不規則的小葉叢，下面較暗（自身遮蔽），銀綠色
  const M = new Mesher()
  let sd = 3
  const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296)
  const blobs: [number, number, number, number][] = [
    [0, 2.9, 0, 1.15],
    [1.0, 2.5, 0.4, 0.9],
    [-0.9, 2.6, -0.3, 0.95],
    [0.3, 3.4, -0.6, 0.8],
    [-0.3, 2.4, 0.9, 0.85],
    [0.6, 2.2, -0.9, 0.75],
    [-0.5, 3.3, 0.4, 0.7],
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
      const k = 1 + 0.2 * Math.sin(px * 6.1 + x * 3) * Math.cos(pz * 5.3 + py * 4) + 0.1 * Math.sin(py * 11 + pz * 9)
      p.setXYZ(i, px * k + x, py * 0.72 * k + y, pz * k + z)
      const shade = 0.55 + 0.45 * Math.min(1, Math.max(0, (py / rad + 0.6) / 1.4))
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
    void r
  }
  const crown = M.geometry()
  // 樹幹：扭曲、分叉，老橄欖樹的樹幹常常裂成幾股
  const T = new Mesher()
  T.rod(new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0.15, 1.1, 0.1), 0.36, '#6a5a48', 8, 0.24)
  T.rod(new THREE.Vector3(0.2, -0.2, -0.15), new THREE.Vector3(0.3, 1.0, -0.05), 0.2, '#5e5040', 6, 0.15)
  T.rod(new THREE.Vector3(0.15, 1.0, 0.1), new THREE.Vector3(0.9, 2.3, 0.4), 0.17, '#6a5a48', 6, 0.08)
  T.rod(new THREE.Vector3(0.1, 1.0, 0.05), new THREE.Vector3(-0.7, 2.4, -0.3), 0.18, '#5e5040', 6, 0.08)
  T.rod(new THREE.Vector3(0.15, 1.1, 0.1), new THREE.Vector3(0.1, 2.8, -0.4), 0.14, '#6a5a48', 6, 0.07)
  return { crown, trunk: T.geometry() }
}
function palmGeo() {
  const M = new Mesher()
  // 微彎的樹幹
  let prev = new THREE.Vector3(0, -0.3, 0)
  for (let i = 1; i <= 6; i++) {
    const t = i / 6
    const p = new THREE.Vector3(Math.sin(t * 1.4) * 0.8, t * 9, 0)
    M.rod(prev, p, 0.24 - t * 0.06, '#7a6650', 7, 0.24 - t * 0.06 - 0.01)
    prev = p
  }
  // 葉子：12 片下垂的羽狀葉
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
    let q = prev.clone()
    for (let s = 1; s <= 4; s++) {
      const n = prev.clone().addScaledVector(dir, s * 0.9).add(new THREE.Vector3(0, 0.6 * s - 0.28 * s * s + (k % 2) * 0.2, 0))
      const g = new THREE.PlaneGeometry(0.95, 0.55 - s * 0.08)
      const mid = q.clone().lerp(n, 0.5)
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), n.clone().sub(q).normalize())
      M.add(g, new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1)), s < 3 ? '#5f7a3c' : '#6f8446')
      q = n
    }
  }
  return M.geometry()
}
function Trees({ built }: { built: Built }) {
  const quality = useStore((s) => s.quality)
  const { crown, trunk } = useMemo(oliveGeos, [])
  const palm = useMemo(palmGeo, [])
  const vineG = useMemo(() => {
    const M = new Mesher()
    M.rod(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, 0.7, 0), 0.04, '#5a4634', 5)
    const g = new THREE.IcosahedronGeometry(0.5, 0)
    g.scale(1, 0.65, 1)
    M.add(g, new THREE.Matrix4().makeTranslation(0.05, 0.9, 0), '#5e7a36')
    M.rod(new THREE.Vector3(-0.3, 0, 0), new THREE.Vector3(-0.3, 1.1, 0), 0.025, '#8a7050', 4)
    return M.geometry()
  }, [])
  const leaf = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8a9a72', roughness: 0.85, vertexColors: true }), [])
  const bark = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), [])
  const palmM = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), [])
  const olives = quality === 'low' ? built.parts.olives.filter((_, i) => i % 2 === 0) : built.parts.olives
  const palms = useMemo(() => {
    const out: [number, number, number, number][] = []
    for (const x of [-140, -128, -118, -104, 82, 90, 140, 152, 166, 178, -170, -190]) {
      const z = shoreZ(x) - 9 - (x % 7)
      out.push([x, groundH(x, z), z, 0.8 + ((x * 13) % 5) / 12])
    }
    return out
  }, [])
  const crownCol = (i: number) => ['#a4ad8c', '#9aa486', '#aab494', '#939e80'][i % 4]
  return (
    <>
      <Instanced geo={crown} mat={leaf} spots={olives} color={crownCol} />
      <Instanced geo={trunk} mat={bark} spots={olives} />
      <Instanced geo={palm} mat={palmM} spots={palms} />
      <Instanced geo={vineG} mat={bark} spots={built.parts.vines} />
    </>
  )
}

/** 春天的野花與草叢（紅色銀蓮花、黃色菊花、白色花、綠草）：一個 InstancedMesh */
function Flowers() {
  const quality = useStore((s) => s.quality)
  const n = quality === 'low' ? 2500 : quality === 'medium' ? 5000 : 8000
  const ref = useRef<THREE.InstancedMesh>(null)
  const geo = useMemo(() => {
    const g = new THREE.ConeGeometry(0.12, 0.32, 5, 1, true)
    g.translate(0, 0.14, 0)
    return g
  }, [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), [])
  useEffect(() => {
    const im = ref.current
    if (!im) return
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    let s = 21
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
    let k = 0
    for (let tries = 0; tries < n * 4 && k < n; tries++) {
      const x = -320 + r() * 520
      const z = -320 + r() * 330
      if (z > shoreLine(x) - 14) continue
      if (Math.abs(x - 5) < 100 && z > -135 && z < -14) continue // 村子裡
      if (Math.hypot(x - NZ.x, z - NZ.z) < NZ.r - 2) continue
      const y = groundH(x, z)
      // 一叢一叢
      const cl = 1 + Math.floor(r() * 4)
      for (let j = 0; j < cl && k < n; j++) {
        const xx = x + (r() - 0.5) * 1.2
        const zz = z + (r() - 0.5) * 1.2
        o.position.set(xx, groundH(xx, zz) - 0.02 + (y - y), zz)
        const flower = r()
        const sc = flower < 0.25 ? 0.5 + r() * 0.3 : 0.8 + r() * 0.9
        o.scale.set(sc, flower < 0.25 ? 0.7 : sc * (0.8 + r() * 0.8), sc)
        o.rotation.set((r() - 0.5) * 0.3, r() * 6, (r() - 0.5) * 0.3)
        o.updateMatrix()
        im.setMatrixAt(k, o.matrix)
        c.set(flower < 0.09 ? '#c8282a' : flower < 0.16 ? '#e8c43a' : flower < 0.22 ? '#f2eee6' : flower < 0.25 ? '#9a5ab0' : r() < 0.5 ? '#6f8a3c' : '#8a9448')
        im.setColorAt(k, c)
        k++
      }
    }
    im.count = k
    im.instanceMatrix.needsUpdate = true
    if (im.instanceColor) im.instanceColor.needsUpdate = true
    im.computeBoundingSphere()
  }, [n])
  return <instancedMesh ref={ref} args={[geo, mat, n]} receiveShadow />
}

/* ---------------- 拖上岸的船（可以走上去） ---------------- */
function BeachedBoats({ built }: { built: Built }) {
  const g = useMemo(() => boatGeometry('furled', true), [])
  const m = useMaterials()
  const sail = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e0d4b8', roughness: 1 }), [])
  const plank = useMemo(() => new THREE.BoxGeometry(0.66, 0.08, 1), [])
  return (
    <>
      {built.boats.map((b, i) => (
        <group key={i} position={[b.x, b.y, b.z]} rotation={new THREE.Euler(b.pitch, b.yaw, 0, 'YXZ')}>
          <mesh geometry={g.wood} material={m.wood} castShadow receiveShadow />
          <mesh geometry={g.sail} material={sail} castShadow />
        </group>
      ))}
      {gangplanks.map((p, i) => (
        <mesh key={'g' + i} geometry={plank} material={m.wood} position={[p.x, p.y, p.z]} rotation={new THREE.Euler(p.rx, p.ry, 0, 'YXZ')} scale={[1, 1, p.len]} castShadow receiveShadow />
      ))}
    </>
  )
}

/** 晨光中的塵埃與水氣光點（逆光時亮） */
export function Motes({ count = 500 }: { count?: number }) {
  const { geo, mat } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const p = new Float32Array(count * 3)
    const sd = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      p[i * 3] = Math.random() * 36
      p[i * 3 + 1] = Math.random() * 10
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
          vec3 p = position + vec3(sin(uTime*0.07 + aSeed*40.0)*2.0, uTime*0.04*(0.3+aSeed), cos(uTime*0.05 + aSeed*30.0)*2.0);
          vec3 box = vec3(36.0, 10.0, 36.0);
          vec3 base = uCam - vec3(18.0, 3.0, 18.0);
          p = base + mod(p - base, box);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          vec3 vd = normalize(p - uCam);
          float back = pow(max(0.0, dot(vd, uSun)), 3.0);
          vec3 q = (p - base) / box;
          float edge = smoothstep(0.0, 0.12, q.x) * smoothstep(1.0, 0.88, q.x) * smoothstep(0.0, 0.12, q.z) * smoothstep(1.0, 0.88, q.z) * smoothstep(1.0, 0.8, q.y);
          vA = (0.12 + 0.8 * back) * edge * (0.5 + 0.5 * sin(uTime * (0.6 + aSeed) + aSeed * 20.0));
          gl_PointSize = clamp(24.0 / -mv.z, 1.0, 4.0);
        }`,
      fragmentShader: `
        varying float vA;
        void main(){
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(vec3(1.0, 0.9, 0.75) * vA * smoothstep(0.5, 0.0, d), 1.0);
        }`,
    })
    return { geo: g, mat: m }
  }, [count])
  useFrame((st) => {
    mat.uniforms.uTime.value = st.clock.elapsedTime
    ;(mat.uniforms.uCam.value as THREE.Vector3).copy(st.camera.position)
  })
  return <points geometry={geo} material={mat} frustumCulled={false} userData={{ noPathTrace: true }} />
}
