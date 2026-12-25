/**
 * 夜與清晨的光：時刻驅動（TodDriver）、程序天空（星星、滿月、日出的霞光）、月光／陽光、
 * 火焰（shader，不用圓錐）、火光的光暈與遠處的燈火、點光源池（固定數量、依距離分配給最近的火）、後製。
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing'
import { Effect, ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { input, useStore } from '../../store'
import { MOON_DIR, SUN_DIR, WALL } from './data'
import type { Flame, LightSrc } from './build'
import { dynFlames, tod, useP } from './state'
import { ss } from './terrain'

const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
const MOON = new THREE.Vector3(...MOON_DIR).normalize()
const SUN = new THREE.Vector3(...SUN_DIR).normalize()
/** 清晨時月亮在西邊快要落下（滿月在日出時西沉） */
const MOON_SET = new THREE.Vector3(-0.92, 0.1, 0.25).normalize()

/* ---------------- 時刻 ---------------- */
/** 依玩家位置（出了西城門就是清晨）或手動設定，平滑地改變時刻 */
export function TodDriver() {
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const m = useP.getState().todMode
    const want = m === 'night' ? 0 : m === 'dawn' ? 1 : ss(WALL.west - 2, WALL.west - 16, input.player.x)
    const k = 1 - Math.exp(-dt * 0.9)
    tod.v += (want - tod.v) * k
    if (Math.abs(want - tod.v) < 0.002) tod.v = want
    tod.exposure = THREE.MathUtils.lerp(2.35, 1.05, tod.v)
    useP.getState().setDawn(tod.v > 0.5)
  })
  return null
}

/* ---------------- 天空 ---------------- */
const skyVert = /* glsl */ `
varying vec3 vDir;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.z = gl_Position.w * 0.99999;
}`
const skyFrag = /* glsl */ `
uniform float uTod; uniform vec3 uMoon; uniform vec3 uSun;
varying vec3 vDir;
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
void main(){
  vec3 d = normalize(vDir);
  float h = d.y;
  // ---- 夜：深藍的天、滿月與月暈、星星、城裡燈火在地平線上的一點暖色 ----
  vec3 nZen = vec3(0.004, 0.008, 0.024);
  vec3 nHor = vec3(0.030, 0.044, 0.080);
  vec3 night = mix(nHor, nZen, smoothstep(-0.02, 0.55, h));
  float md = dot(d, uMoon);
  night += vec3(0.32, 0.40, 0.58) * pow(max(md, 0.0), 12.0) * 0.18;
  night += vec3(0.6, 0.7, 0.9) * pow(max(md, 0.0), 220.0) * 0.6;
  float disc = smoothstep(0.99962, 0.99972, md);
  // 月面的明暗（幾塊「月海」）
  vec3 mp = d - uMoon;
  float mare = 0.82 + 0.18 * sin(mp.x * 900.0 + 1.3) * sin(mp.y * 760.0 - 0.4) * sin(mp.z * 820.0);
  night += vec3(4.2, 4.4, 4.7) * disc * mare;
  vec3 sd3 = d * 420.0;
  vec3 cell = floor(sd3);
  float r = h3(cell);
  vec3 f = fract(sd3) - 0.5;
  float star = step(0.9965, r) * smoothstep(0.32, 0.0, length(f)) * (0.4 + 2.2 * fract(r * 37.0));
  // 月亮附近的星星被月光蓋過
  star *= smoothstep(0.96, 0.8, md) * smoothstep(0.0, 0.18, h);
  night += vec3(0.85, 0.9, 1.0) * star;
  vec3 dw = normalize(vec3(-1.0, 0.0, 0.1));
  night += vec3(0.08, 0.04, 0.015) * pow(max(dot(d, dw), 0.0), 3.0) * (1.0 - smoothstep(0.0, 0.12, h)) * 0.6;
  // ---- 清晨：東方的霞光、西邊還帶藍紫，太陽剛出地平線 ----
  float sd = dot(d, uSun);
  vec3 zen = vec3(0.10, 0.17, 0.34);
  vec3 horSun = vec3(1.25, 0.62, 0.32);
  vec3 horAway = vec3(0.42, 0.40, 0.50);
  vec3 hor = mix(horAway, horSun, pow(max(sd * 0.5 + 0.5, 0.0), 3.0));
  vec3 dawn = mix(hor, zen, smoothstep(0.0, 0.5, h));
  dawn += vec3(1.4, 0.75, 0.35) * pow(max(sd, 0.0), 8.0) * 0.8;
  dawn += vec3(2.0, 1.3, 0.7) * pow(max(sd, 0.0), 120.0);
  dawn += vec3(40.0, 30.0, 18.0) * smoothstep(0.99955, 0.9997, sd);
  // 西沉的月亮（淡）
  dawn += vec3(1.0, 1.0, 1.05) * smoothstep(0.99962, 0.99972, md) * 0.9;
  vec3 col = mix(night, dawn, uTod);
  // 地平線以下：接上霧的顏色
  col *= mix(1.0, 0.55, smoothstep(0.0, -0.12, h));
  gl_FragColor = vec4(col, 1.0);
}`

export function PassionSky() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: skyVert,
        fragmentShader: skyFrag,
        uniforms: { uTod: { value: 0 }, uMoon: { value: MOON.clone() }, uSun: { value: SUN.clone() } },
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  )
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ camera }) => {
    mat.uniforms.uTod.value = tod.v
    ;(mat.uniforms.uMoon.value as THREE.Vector3).copy(MOON).lerp(MOON_SET, tod.v).normalize()
    ref.current?.position.copy(camera.position)
  })
  return (
    <mesh ref={ref} material={mat} renderOrder={-10} frustumCulled={false} userData={{ noPathTrace: true }}>
      <sphereGeometry args={[5000, 32, 16]} />
    </mesh>
  )
}

/* ---------------- 月光／陽光、天光、霧 ---------------- */
const C_MOON = new THREE.Color('#9fb6e8')
const C_SUN = new THREE.Color('#ffb27a')
const H_SKY_N = new THREE.Color('#33476e')
const H_SKY_D = new THREE.Color('#8ea6cc')
const H_GND_N = new THREE.Color('#17140f')
const H_GND_D = new THREE.Color('#6e5c4a')
const FOG_N = new THREE.Color('#0d1626')
const FOG_D = new THREE.Color('#b9a89c')

export function PassionLights() {
  const quality = useStore((s) => s.quality)
  const key = useRef<THREE.DirectionalLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const { scene } = useThree()
  const mapSize = quality === 'high' ? (isTouch ? 2048 : 4096) : quality === 'medium' ? 2048 : 1024
  const ext = quality === 'low' ? 40 : 60
  const dir = useMemo(() => new THREE.Vector3(), [])
  useEffect(() => {
    const s = key.current
    if (!s) return
    s.shadow.mapSize.set(mapSize, mapSize)
    s.shadow.map?.dispose()
    ;(s.shadow as { map: THREE.WebGLRenderTarget | null }).map = null
    scene.add(s.target)
    return () => void scene.remove(s.target)
  }, [mapSize, scene])
  useEffect(() => {
    scene.fog = new THREE.FogExp2(FOG_N.getHex(), 0.0025)
    return () => void (scene.fog = null)
  }, [scene])
  useFrame(() => {
    const s = key.current
    const v = tod.v
    if (!s) return
    // 光的方向：月亮 → 太陽（中間經過天頂附近，避免從地底下照）
    dir.copy(MOON).lerp(SUN, v)
    if (dir.y < 0.13) dir.y = 0.13
    dir.normalize()
    const texel = (ext * 2) / mapSize
    const x = Math.round(input.player.x / texel) * texel
    const z = Math.round(input.player.z / texel) * texel
    s.target.position.set(x, input.player.y, z)
    s.position.set(x + dir.x * 300, input.player.y + dir.y * 300, z + dir.z * 300)
    s.target.updateMatrixWorld()
    s.color.copy(C_MOON).lerp(C_SUN, v)
    // 轉換的中間（月亮落、太陽還沒出來）暗一點
    s.intensity = THREE.MathUtils.lerp(1.05, 3.1, v) * (1 - 0.55 * Math.sin(Math.PI * v))
    const hm = hemi.current
    if (hm) {
      hm.color.copy(H_SKY_N).lerp(H_SKY_D, v)
      hm.groundColor.copy(H_GND_N).lerp(H_GND_D, v)
      hm.intensity = THREE.MathUtils.lerp(0.62, 0.62, v)
    }
    const f = scene.fog as THREE.FogExp2 | null
    if (f) {
      f.color.copy(FOG_N).lerp(FOG_D, v)
      f.density = THREE.MathUtils.lerp(0.0024, 0.0011, v)
    }
  })
  return (
    <>
      <hemisphereLight ref={hemi} args={['#33476e', '#17140f', 0.62]} />
      <directionalLight
        ref={key}
        intensity={1}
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
    </>
  )
}

/* ---------------- 火焰 ---------------- */
const flameVert = /* glsl */ `
attribute vec4 aPos;
varying vec2 vUv; varying float vSeed;
void main(){
  vUv = uv;
  vSeed = fract(aPos.x * 12.9898 + aPos.z * 7.233 + aPos.y * 3.1);
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 p = aPos.xyz + camR * position.x * aPos.w + vec3(0.0, 1.0, 0.0) * position.y * aPos.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`
const flameFrag = /* glsl */ `
uniform float uTime;
varying vec2 vUv; varying float vSeed;
void main(){
  float t = uTime * (5.0 + vSeed * 3.0) + vSeed * 40.0;
  float y = vUv.y;
  float x = (vUv.x - 0.5) * 2.0;
  // 往上捲動的擾動
  x += (sin(y * 7.0 - t) * 0.10 + sin(y * 15.0 - t * 1.7 + 2.0) * 0.05) * y;
  float top = 0.82 + 0.12 * sin(t * 0.9) + 0.06 * sin(t * 2.3);
  float w = 0.62 * pow(max(1.0 - y / top, 0.0), 0.75) * smoothstep(-0.02, 0.2, y);
  float d = abs(x) / max(w, 1e-3);
  float a = smoothstep(1.0, 0.35, d) * step(y, top);
  vec3 col = mix(vec3(0.9, 0.16, 0.02), vec3(1.0, 0.55, 0.12), smoothstep(0.0, 0.7, 1.0 - d));
  col = mix(col, vec3(1.0, 0.9, 0.62), smoothstep(0.55, 1.0, 1.0 - d) * smoothstep(0.65, 0.05, y / top));
  // 底部偏藍
  col = mix(col, vec3(0.3, 0.35, 1.0), smoothstep(0.12, 0.0, y) * 0.5);
  float flick = 0.85 + 0.15 * sin(t * 2.1);
  gl_FragColor = vec4(col * a * 3.2 * flick, 1.0);
}`

const glowVert = /* glsl */ `
attribute vec4 aPos;
uniform float uScale;
varying vec2 vUv; varying float vSeed;
void main(){
  vUv = uv;
  vSeed = fract(aPos.x * 3.17 + aPos.z * 1.71);
  vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
  mv.xy += position.xy * aPos.w * uScale;
  gl_Position = projectionMatrix * mv;
}`
const glowFrag = /* glsl */ `
uniform float uTime; uniform vec3 uColor; uniform float uAmt;
varying vec2 vUv; varying float vSeed;
void main(){
  float r = length(vUv - 0.5) * 2.0;
  float a = exp(-r * r * 5.0) * (1.0 - smoothstep(0.8, 1.0, r));
  float flick = 0.88 + 0.12 * sin(uTime * (7.0 + vSeed * 5.0) + vSeed * 30.0);
  gl_FragColor = vec4(uColor * a * uAmt * flick, 1.0);
}`

function instGeo(plane: THREE.BufferGeometry, n: number) {
  const g = new THREE.InstancedBufferGeometry()
  g.index = plane.index
  g.setAttribute('position', plane.attributes.position)
  g.setAttribute('uv', plane.attributes.uv)
  const a = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 4), 4)
  g.setAttribute('aPos', a)
  g.instanceCount = n
  return { g, a }
}

/** 火焰＋光暈：固定的火（建築裡的油燈、火把、炭火、營火）與會動的火把（dynFlames） */
export function Flames({ flames, dyn = 0 }: { flames: Flame[]; dyn?: number }) {
  const n = flames.length + dyn
  const { fl, gl, mats } = useMemo(() => {
    const plane = new THREE.PlaneGeometry(1, 1.7).translate(0, 0.85 - 0.12, 0)
    const fl = instGeo(plane, n)
    const gp = new THREE.PlaneGeometry(1, 1)
    const gl = instGeo(gp, n)
    gl.g.setAttribute('aPos', fl.a)
    const common = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }
    const flame = new THREE.ShaderMaterial({ vertexShader: flameVert, fragmentShader: flameFrag, uniforms: { uTime: { value: 0 } }, ...common })
    const glow = new THREE.ShaderMaterial({ vertexShader: glowVert, fragmentShader: glowFrag, uniforms: { uTime: { value: 0 }, uScale: { value: 5.5 }, uColor: { value: new THREE.Color('#ff8a3a') }, uAmt: { value: 0.22 } }, ...common })
    const arr = fl.a.array as Float32Array
    flames.forEach((f, i) => arr.set([f.x, f.y, f.z, f.s], i * 4))
    fl.g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
    gl.g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
    return { fl, gl, mats: { flame, glow } }
  }, [flames, n])
  useFrame((st) => {
    mats.flame.uniforms.uTime.value = st.clock.elapsedTime
    mats.glow.uniforms.uTime.value = st.clock.elapsedTime
    // 清晨時光暈淡一點
    mats.glow.uniforms.uAmt.value = 0.22 * (1 - 0.7 * tod.v)
    if (dyn) {
      const arr = fl.a.array as Float32Array
      for (let i = 0; i < dyn; i++) {
        const d = dynFlames[i]
        arr.set(d ? [d.x, d.y, d.z, d.s] : [0, -999, 0, 0], (flames.length + i) * 4)
      }
      fl.a.needsUpdate = true
    }
  })
  return (
    <>
      <mesh geometry={gl.g} material={mats.glow} frustumCulled={false} renderOrder={5} userData={{ noPathTrace: true }} />
      <mesh geometry={fl.g} material={mats.flame} frustumCulled={false} renderOrder={6} userData={{ noPathTrace: true }} />
    </>
  )
}

/** 遠處的燈火（聖殿的柱廊與祭壇的火、城裡的窗）：只是亮點；清晨淡掉 */
export function Sparks({ sparks }: { sparks: [number, number, number, number][] }) {
  const { g, mat } = useMemo(() => {
    const { g, a } = instGeo(new THREE.PlaneGeometry(1, 1), sparks.length)
    const arr = a.array as Float32Array
    sparks.forEach((s, i) => arr.set(s, i * 4))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
    const mat = new THREE.ShaderMaterial({
      vertexShader: glowVert,
      fragmentShader: glowFrag,
      uniforms: { uTime: { value: 0 }, uScale: { value: 2.2 }, uColor: { value: new THREE.Color('#ffa050') }, uAmt: { value: 1.4 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    return { g, mat }
  }, [sparks])
  useFrame((st) => {
    mat.uniforms.uTime.value = st.clock.elapsedTime
    mat.uniforms.uAmt.value = 1.4 * (1 - tod.v * 0.85)
  })
  return <mesh geometry={g} material={mat} frustumCulled={false} renderOrder={4} userData={{ noPathTrace: true }} />
}

/* ---------------- 點光源池 ---------------- */
const POOL: Record<string, number> = { high: 6, medium: 4, low: 3 }
/** 固定數量的點光源（不會因為數量改變而重編 shader），每 0.25 秒分配給離玩家最近的火 */
export function LightPool({ lights, dyn = 0 }: { lights: LightSrc[]; dyn?: number }) {
  const [n] = useMemo(() => [POOL[useStore.getState().quality] ?? 4], [])
  const refs = useRef<(THREE.PointLight | null)[]>([])
  const assign = useRef<number[]>([])
  const last = useRef(-1)
  useFrame((st) => {
    const t = st.clock.elapsedTime
    const P = input.player
    const all: (LightSrc & { k: number })[] = lights.map((l, k) => ({ ...l, k }))
    for (let i = 0; i < dyn; i++) {
      const d = dynFlames[i]
      if (d && i % 2 === 0) all.push({ x: d.x, y: d.y + 0.3, z: d.z, color: '#ff9040', i: 6, d: 13, k: 1000 + i })
    }
    if (t - last.current > 0.25) {
      last.current = t
      assign.current = all
        .map((l, i) => [Math.hypot(l.x - P.x, l.y - P.y, l.z - P.z) - l.d * 0.5, i] as [number, number])
        .sort((a, b) => a[0] - b[0])
        .slice(0, n)
        .map(([, i]) => all[i].k)
    }
    for (let j = 0; j < n; j++) {
      const L = refs.current[j]
      if (!L) continue
      const k = assign.current[j]
      const src = k === undefined ? undefined : all.find((l) => l.k === k)
      if (!src) {
        L.intensity = 0
        continue
      }
      L.position.set(src.x, src.y, src.z)
      L.color.set(src.color)
      L.distance = src.d
      const flick = 0.86 + 0.08 * Math.sin(t * 9.1 + j * 2) + 0.06 * Math.sin(t * 23.7 + j)
      L.intensity = src.i * flick * (src.night ? 1 - tod.v : 1)
    }
  })
  return (
    <>
      {Array.from({ length: n }, (_, j) => (
        <pointLight key={j} ref={(l) => void (refs.current[j] = l)} intensity={0} distance={10} decay={2} />
      ))}
    </>
  )
}

/* ---------------- 後製 ---------------- */
/** 曝光與調色（在 AgX 之前）：夜裡曝光提高、暗部偏藍；清晨暗部偏冷、亮部偏暖 */
class NightGrade extends Effect {
  constructor() {
    super(
      'NightGrade',
      /* glsl */ `
      uniform float uExposure; uniform float uTod;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec3 c = inputColor.rgb * uExposure;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float k = smoothstep(-4.0, 1.0, log2(max(l, 1e-4)));
        vec3 shN = vec3(0.78, 0.92, 1.25);
        vec3 shD = vec3(0.86, 0.96, 1.1);
        vec3 hi = vec3(1.08, 1.0, 0.88);
        c *= mix(mix(shN, shD, uTod), hi, k);
        // 夜裡的暗部稍微降飽和（人眼在暗處看不太出顏色）
        float sat = mix(0.78, 1.12, max(uTod, k));
        c = mix(vec3(l), c, sat);
        outputColor = vec4(max(c, 0.0), inputColor.a);
      }`,
      { uniforms: new Map([['uExposure', new THREE.Uniform(2.0)], ['uTod', new THREE.Uniform(0)]]) },
    )
  }
}
function Grade() {
  const effect = useMemo(() => new NightGrade(), [])
  useEffect(() => () => effect.dispose(), [effect])
  useFrame(() => {
    effect.uniforms.get('uExposure')!.value = tod.exposure
    effect.uniforms.get('uTod')!.value = tod.v
  })
  return <primitive object={effect} dispose={null} />
}

export function PassionEffects() {
  const quality = useStore((s) => s.quality)
  return (
    <EffectComposer multisampling={quality === 'high' && !isTouch ? 4 : 0}>
      {quality !== 'low' ? (
        <N8AO halfRes={quality !== 'high'} quality={quality === 'high' ? 'medium' : 'performance'} aoRadius={1.4} distanceFalloff={0.6} intensity={2.0} color="#0c1018" />
      ) : (
        <></>
      )}
      <Grade />
      <Bloom mipmapBlur luminanceThreshold={1.1} luminanceSmoothing={0.4} intensity={0.85} />
      <ToneMapping mode={ToneMappingMode.AGX} />
      <Vignette offset={0.28} darkness={0.5} />
    </EffectComposer>
  )
}
