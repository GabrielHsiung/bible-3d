import { useEffect, useMemo, useRef } from 'react'
import { Sky } from '@react-three/drei'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { goatMaps, sandMaps } from '../pbr'
import { mulberry } from '../rng'
import { useStore } from '../store'
import { CampLife } from './camp/CampLife'

/**
 * 清晨的陽光：從東南東低角度斜照（約 12° 仰角），影子拉得很長。
 * 會幕入口朝東，正面迎光；從西邊看是逆光，煙柱與塵埃會發亮。
 */
export const SUN = new THREE.Vector3(0.8, 0.2, 0.5).normalize().multiplyScalar(120)
const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

/**
 * 空氣透視：改寫 three.js 的霧（只影響 FogExp2）。
 * - 高度霧：低處濃、高處淡，遠山的山腳沉在霧裡，山脊浮出來。
 * - 朝太陽的方向霧帶暖金色（前向散射），背光方向偏冷藍。
 */
function patchFog() {
  const s = SUN.clone().normalize()
  const SUN_GLSL = `vec3(${s.x.toFixed(4)}, ${s.y.toFixed(4)}, ${s.z.toFixed(4)})`
  const chunks = THREE.ShaderChunk as unknown as Record<string, string>
  if (chunks.fog_fragment.includes('vFogDir')) return
  chunks.fog_pars_vertex = `#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogDir;
#endif`
  chunks.fog_vertex = `#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogDir = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
#endif`
  chunks.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogDir;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`
  chunks.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fDist = length(vFogDir);
    vec3 fDir = vFogDir / max(fDist, 1e-4);
    float fH = max(cameraPosition.y + vFogDir.y * 0.5, 0.0);
    float fogFactor = 1.0 - exp(-fogDensity * exp(-fH * 0.006) * max(fDist - 40.0, 0.0));
    float fSun = pow(max(dot(fDir, ${SUN_GLSL}), 0.0), 6.0);
    vec3 fCol = mix(fogColor, vec3(1.05, 0.72, 0.46), fSun * 0.7);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fCol, fogFactor);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
  #endif
#endif`
}
patchFog()

export function Lights() {
  const quality = useStore((s) => s.quality)
  const sun = useRef<THREE.DirectionalLight>(null)
  const mapSize = quality === 'high' ? (isTouch ? 2048 : 4096) : quality === 'medium' ? 2048 : 1024
  // 品質改變時重建陰影貼圖
  useEffect(() => {
    const s = sun.current
    if (!s) return
    s.shadow.mapSize.set(mapSize, mapSize)
    s.shadow.map?.dispose()
    ;(s.shadow as { map: THREE.WebGLRenderTarget | null }).map = null
  }, [mapSize])
  return (
    <>
      <Sky distance={3000} sunPosition={SUN.toArray()} turbidity={2.8} rayleigh={2.0} mieCoefficient={0.0028} mieDirectionalG={0.95} />
      {/* 天光偏冷藍、地面反彈偏暖：陰影是冷色，不死黑 */}
      <hemisphereLight args={['#8fb0e6', '#a8774c', 0.5]} />
      <directionalLight
        ref={sun}
        position={SUN.toArray()}
        intensity={5}
        color="#ffc286"
        castShadow
        shadow-mapSize={[mapSize, mapSize]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.04}
        shadow-camera-left={-62}
        shadow-camera-right={62}
        shadow-camera-top={62}
        shadow-camera-bottom={-62}
        shadow-camera-near={10}
        shadow-camera-far={320}
      />
      {/* 霧的基本色（背光方向）；朝太陽方向在 shader 裡加暖 */}
      <fogExp2 attach="fog" args={['#9fb0c6', 0.0005]} />
    </>
  )
}

/* ---------- 地形：近處平坦沙地，遠處是西乃的紅色花崗岩山 ---------- */
function hash(x: number, y: number) {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return h - Math.floor(h)
}
function vnoise(x: number, y: number) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  let fx = x - ix
  let fy = y - iy
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  const a = hash(ix, iy)
  const b = hash(ix + 1, iy)
  const c = hash(ix, iy + 1)
  const d = hash(ix + 1, iy + 1)
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}
function ridged(x: number, y: number) {
  let v = 0
  let amp = 0.55
  let f = 1
  for (let o = 0; o < 6; o++) {
    const n = 1 - Math.abs(vnoise(x * f, y * f) * 2 - 1)
    v += n * n * amp
    f *= 2.03
    amp *= 0.5
  }
  return v
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function terrainHeight(x: number, z: number) {
  const r = Math.hypot(x, z)
  const mask = smooth(420, 1300, r)
  // 低矮沙丘（遠一點才起伏，不影響走路的平地）
  const dunes = smooth(120, 260, r) * (Math.sin(x * 0.013 + vnoise(x * 0.004, z * 0.004) * 6) * 2.5 + vnoise(x * 0.01, z * 0.01) * 4)
  const mtn = mask * (ridged(x / 520 + 3.1, z / 520 - 1.7) * 300 + vnoise(x / 140, z / 140) * 25)
  return { h: dunes + mtn, mtn }
}

function displaced(size: number, seg: number, sink?: number) {
  const g = new THREE.PlaneGeometry(size, size, seg, seg)
  g.rotateX(-Math.PI / 2)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    let y = terrainHeight(x, z).h
    // 外圈地形在內圈範圍內往下沉，避免和近處沙地重疊閃爍
    if (sink && Math.abs(x) < sink && Math.abs(z) < sink) y -= 4
    pos.setY(i, y)
  }
  g.computeVertexNormals()
  return g
}

/** 遠景地形的顏色貼圖：沙地 → 紅色花崗岩 */
function terrainColorMap(size: number) {
  const N = 512
  const data = new Uint8Array(N * N * 4)
  const sand = new THREE.Color('#b8956a')
  const rock = new THREE.Color('#8e4f3b')
  const rockDark = new THREE.Color('#563328')
  const c = new THREE.Color()
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = (i / N - 0.5) * size
      const z = (j / N - 0.5) * size
      const { mtn } = terrainHeight(x, z)
      const rockAmt = smooth(15, 70, mtn)
      c.copy(sand).lerp(rock, rockAmt).lerp(rockDark, rockAmt * vnoise(x / 60, z / 60) * 0.7)
      c.convertLinearToSRGB()
      const k = ((N - 1 - j) * N + i) * 4
      data[k] = c.r * 255
      data[k + 1] = c.g * 255
      data[k + 2] = c.b * 255
      data[k + 3] = 255
    }
  const t = new THREE.DataTexture(data, N, N)
  t.colorSpace = THREE.SRGBColorSpace
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

export function Ground() {
  const NEAR = 1200
  const FAR = 5000
  const near = useMemo(() => displaced(NEAR, isTouch ? 120 : 200), [])
  const far = useMemo(() => displaced(FAR, isTouch ? 200 : 320, NEAR / 2 - 12), [])
  const nearMat = useMemo(() => new THREE.MeshStandardMaterial({ ...sandMaps([NEAR / 3.5, NEAR / 3.5]), roughness: 1 }), [])
  const farMat = useMemo(() => {
    const detail = sandMaps([FAR / 3.5, FAR / 3.5])
    return new THREE.MeshStandardMaterial({ map: terrainColorMap(FAR), normalMap: detail.normalMap, roughness: 1 })
  }, [])
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[1000, 0.5, 1000]} position={[0, -0.5, 0]} />
      </RigidBody>
      <mesh geometry={near} material={nearMat} receiveShadow />
      <mesh geometry={far} material={farMat} receiveShadow />
    </>
  )
}

/**
 * 貝都因式的黑山羊毛帳棚：一整片布從後方垂到地面、被三排柱子撐起，
 * 柱子之間下垂，兩側垂到地，前面撐成遮陽的簷口（開口朝 +z）。
 */
function tentGeometry() {
  const g = new THREE.PlaneGeometry(2, 1.6, 10, 6)
  g.rotateX(-Math.PI / 2)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const u = (z + 0.8) / 1.6 // 0 = 後、1 = 前
    const prof = u < 0.55 ? 0.03 + 0.75 * Math.sin(((u / 0.55) * Math.PI) / 2) : 0.78 - ((u - 0.55) / 0.45) * 0.2
    const peak = Math.cos((x * Math.PI) / 0.66) ** 2
    const sag = (1 - peak) * 0.1 * Math.min(1, u * 2)
    const side = 1 - smooth(0.8, 1, Math.abs(x)) * 0.95
    const wr = Math.sin(x * 23 + z * 9) * 0.012 + Math.sin(x * 51 - z * 17) * 0.006
    pos.setY(i, Math.max(0.01, (prof - sag + wr) * side))
  }
  g.computeVertexNormals()
  // 前排柱子
  const parts: THREE.BufferGeometry[] = [g]
  for (const px of [-0.66, 0, 0.66]) {
    const pole = new THREE.CylinderGeometry(0.012, 0.014, 0.58, 4, 1, true)
    pole.translate(px, 0.29, 0.8)
    parts.push(pole)
  }
  return mergeGeometries(parts)!
}

/** 營地帳棚的位置（Atmosphere 的炊煙也用這份資料） */
export function campTents(C: number) {
  const rnd = mulberry(42)
  const out: { x: number; z: number; s: number; r: number; dark: boolean }[] = []
  let tries = 0
  while (out.length < 640 && tries < 16000) {
    tries++
    const x = (rnd() - 0.5) * 420
    const z = (rnd() - 0.5) * 380
    if (Math.abs(x) < 50 * C + 22 && Math.abs(z) < 25 * C + 22) continue
    if (x > 0 && Math.abs(z) < 9) continue
    if (out.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 70)) continue
    out.push({ x, z, s: 2.4 + rnd() * 1.8, r: rnd() * Math.PI, dark: rnd() > 0.45 })
  }
  return out
}

/** 以色列營地：帳棚圍繞會幕（佈局參民數記 2 章，位置為推測） */
export function Camp({ C }: { C: number }) {
  const tents = useMemo(() => campTents(C), [C])
  const merged = useMemo(() => {
    const base = tentGeometry()
    const m4 = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const parts = { dark: [] as THREE.BufferGeometry[], light: [] as THREE.BufferGeometry[] }
    for (const t of tents) {
      m4.compose(new THREE.Vector3(t.x, 0, t.z), q.setFromAxisAngle(up, t.r), new THREE.Vector3(t.s, 2.3, t.s))
      parts[t.dark ? 'dark' : 'light'].push(base.clone().applyMatrix4(m4))
    }
    return { dark: mergeGeometries(parts.dark)!, light: mergeGeometries(parts.light)! }
  }, [tents])
  const goat = useMemo(() => new THREE.MeshStandardMaterial({ ...goatMaps([3, 2]), roughness: 1, side: THREE.DoubleSide }), [])
  const light = useMemo(() => new THREE.MeshStandardMaterial({ normalMap: goatMaps([3, 2]).normalMap, color: '#a08a6a', roughness: 1, side: THREE.DoubleSide }), [])
  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        {tents.map((t, i) => (
          <CuboidCollider key={i} args={[t.s, 1, t.s * 0.8]} position={[t.x, 1, t.z]} rotation={[0, t.r, 0]} />
        ))}
      </RigidBody>
      {/* 340 頂帳棚合併成兩個網格（深色／淺色），省下幾百個 draw call */}
      <mesh geometry={merged.dark} material={goat} castShadow receiveShadow />
      <mesh geometry={merged.light} material={light} castShadow receiveShadow />
      <CampLife C={C} />
    </group>
  )
}
