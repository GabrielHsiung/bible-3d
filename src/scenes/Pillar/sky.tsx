/**
 * 晝夜：時鐘（太陽的位置、白天與火柱的程度）、程序天空（藍天、黃昏霞光、夜空的星星與銀河）、
 * 太陽／天光／火柱的點光源（夜間的主光源，會晃動、投影子）、環境反射、霧。
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { input, useStore } from '../../store'
import { clock, fireAt, ss, usePillar } from './state'
import { PILLAR, pillarUniforms, shadowUniforms } from './pillar'

const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

/** 一個小時在自動播放時是幾秒（真實時間） */
export const SEC_PER_HOUR = 7

const sunV = new THREE.Vector3()
export function sunDir(h: number, out: THREE.Vector3) {
  const th = ((h - 6) / 12) * Math.PI
  // 東邊升起、經過南方（+z）、西邊落下；正午仰角約 62°
  return out.set(Math.cos(th), Math.sin(th) * 0.88, Math.sin(th) * 0.47 + 0.08).normalize()
}

/** 時鐘：時間流動、太陽方向、白天／黃昏／火柱的程度 */
export function ClockDriver() {
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const st = usePillar.getState()
    clock.time += dt
    const travelling = st.journey !== 'camped'
    if (st.playing) {
      const rate = (travelling ? 0.25 : st.fast) / SEC_PER_HOUR
      clock.h = (clock.h + dt * rate) % 24
    }
    sunDir(clock.h, sunV)
    clock.sun = [sunV.x, sunV.y, sunV.z]
    clock.day = ss(-0.07, 0.14, sunV.y)
    clock.dusk = ss(-0.16, 0.0, sunV.y) * (1 - ss(0.06, 0.32, sunV.y))
    clock.fire = fireAt(clock.h)
    clock.exposure = THREE.MathUtils.lerp(1.3, 1.0, clock.day)
    st.setHourShown(clock.h)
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
uniform vec3 uSun; uniform float uDay, uDusk, uFire, uTime; uniform vec2 uPil;
varying vec3 vDir;
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p){
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main(){
  vec3 d = normalize(vDir);
  float h = d.y;
  float sd = dot(d, uSun);
  // ---- 白天 ----
  vec3 zen = vec3(0.10, 0.25, 0.62);
  vec3 hor = vec3(0.62, 0.70, 0.80);
  vec3 day = mix(hor, zen, pow(smoothstep(-0.02, 0.7, h), 0.6));
  day += vec3(1.0, 0.85, 0.6) * pow(max(sd, 0.0), 12.0) * 0.35;
  day += vec3(1.4, 1.2, 0.95) * pow(max(sd, 0.0), 300.0) * 2.0;
  day += vec3(30.0, 26.0, 20.0) * smoothstep(0.99975, 0.99988, sd);
  // ---- 黃昏：太陽那邊橘紅、另一邊藍紫 ----
  float toward = pow(max(dot(normalize(d.xz + 1e-4), normalize(uSun.xz + 1e-4)) * 0.5 + 0.5, 0.0), 2.5);
  vec3 dHor = mix(vec3(0.34, 0.26, 0.40), vec3(1.5, 0.55, 0.18), toward);
  vec3 dZen = vec3(0.08, 0.10, 0.24);
  vec3 dusk = mix(dHor, dZen, smoothstep(0.0, 0.45, h));
  dusk += vec3(1.6, 0.7, 0.25) * pow(max(sd, 0.0), 6.0) * 0.8;
  dusk += vec3(18.0, 9.0, 3.0) * smoothstep(0.9996, 0.9998, sd);
  // ---- 夜：深藍的天、星星、銀河 ----
  vec3 nZen = vec3(0.0025, 0.0045, 0.014);
  vec3 nHor = vec3(0.016, 0.024, 0.05);
  vec3 night = mix(nHor, nZen, smoothstep(-0.02, 0.5, h));
  vec3 sd3 = d * 380.0;
  vec3 cell = floor(sd3);
  float r = h3(cell);
  vec3 f = fract(sd3) - 0.5;
  float tw = 0.75 + 0.25 * sin(uTime * (2.0 + r * 5.0) + r * 40.0);
  float star = step(0.9962, r) * smoothstep(0.34, 0.0, length(f)) * (0.35 + 2.6 * fract(r * 37.0)) * tw;
  // 銀河：一條斜的光帶
  vec3 gp = normalize(vec3(0.35, 0.82, -0.45));
  float band = exp(-pow(dot(d, gp) * 5.5, 2.0));
  float dust = n3(d * 9.0) * 0.6 + n3(d * 23.0) * 0.4;
  night += vec3(0.05, 0.055, 0.07) * band * (0.4 + dust) * 0.55;
  star += step(0.985, r) * band * smoothstep(0.3, 0.0, length(f)) * 0.5;
  night += vec3(0.85, 0.9, 1.0) * star * smoothstep(0.0, 0.15, h) * (1.0 - uDay);
  // 火柱照亮了它周圍低空的霧氣
  vec2 pd = normalize(d.xz - uPil * 0.0 + 1e-4);
  float pf = pow(max(dot(normalize(d.xz + 1e-4), normalize(uPil + 1e-4)), 0.0), 8.0) * (1.0 - smoothstep(0.0, 0.5, h));
  night += vec3(0.18, 0.06, 0.012) * pf * uFire;
  vec3 col = mix(night, dusk, uDusk);
  col = mix(col, day, uDay * (1.0 - uDusk * 0.85));
  col *= mix(1.0, 0.6, smoothstep(0.0, -0.15, h));
  gl_FragColor = vec4(col, 1.0);
}`

export function Sky() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: skyVert,
        fragmentShader: skyFrag,
        uniforms: { uSun: { value: new THREE.Vector3(0, 1, 0) }, uDay: { value: 1 }, uDusk: { value: 0 }, uFire: { value: 0 }, uTime: { value: 0 }, uPil: { value: new THREE.Vector2(-1, 0) } },
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  )
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ camera }) => {
    const u = mat.uniforms
    ;(u.uSun.value as THREE.Vector3).set(...clock.sun)
    u.uDay.value = clock.day
    u.uDusk.value = clock.dusk
    u.uFire.value = clock.fire
    u.uTime.value = clock.time
    ;(u.uPil.value as THREE.Vector2).set(PILLAR.x + clock.cloudX - camera.position.x, PILLAR.z - camera.position.z)
    ref.current?.position.copy(camera.position)
  })
  return (
    <mesh ref={ref} material={mat} renderOrder={-10} frustumCulled={false} userData={{ noPathTrace: true, noPillarShadow: true }}>
      <sphereGeometry args={[9000, 32, 16]} />
    </mesh>
  )
}

/* ---------------- 光 ---------------- */
const C_SUN_DAY = new THREE.Color('#fff1dc')
const C_SUN_DUSK = new THREE.Color('#ff9a52')
const H_SKY_D = new THREE.Color('#9fbbe6')
const H_SKY_N = new THREE.Color('#2a3c62')
const H_GND_D = new THREE.Color('#a07c56')
const H_GND_N = new THREE.Color('#2a160c')
const FOG_D = new THREE.Color('#b7c0cc')
const FOG_DUSK = new THREE.Color('#a8806e')
const FOG_N = new THREE.Color('#070b16')
const SKY_D = new THREE.Color(0.42, 0.56, 0.85)
const SKY_N = new THREE.Color(0.012, 0.02, 0.045)
const GND_D = new THREE.Color(0.5, 0.4, 0.28)
const tmpC = new THREE.Color()

/** 火柱的點光源：夜間的主光源。光的位置在火柱的下半段，會慢慢晃（影子跟著晃） */
export const FIRE_LIGHT = { intensity: 0 }

function makeEnv(gl: THREE.WebGLRenderer, top: string, mid: string, bottom: string) {
  const sc = new THREE.Scene()
  const cv = document.createElement('canvas')
  cv.width = 8
  cv.height = 64
  const g = cv.getContext('2d')!
  const grd = g.createLinearGradient(0, 0, 0, 64)
  grd.addColorStop(0, top)
  grd.addColorStop(0.5, mid)
  grd.addColorStop(1, bottom)
  g.fillStyle = grd
  g.fillRect(0, 0, 8, 64)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  const m = new THREE.Mesh(new THREE.SphereGeometry(10, 16, 8), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide }))
  sc.add(m)
  const pm = new THREE.PMREMGenerator(gl)
  const rt = pm.fromScene(sc, 0.02)
  pm.dispose()
  tex.dispose()
  m.geometry.dispose()
  ;(m.material as THREE.Material).dispose()
  return rt
}

export function Lights() {
  const quality = useStore((s) => s.quality)
  const sun = useRef<THREE.DirectionalLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const fire = useRef<THREE.PointLight>(null)
  const fill = useRef<THREE.PointLight>(null)
  const skyFill = useRef<THREE.DirectionalLight>(null)
  const { scene, gl } = useThree()
  const mapSize = quality === 'high' ? (isTouch ? 2048 : 4096) : quality === 'medium' ? 2048 : 1024
  const ext = quality === 'low' ? 45 : 70
  const fireShadow = quality !== 'low'
  const fireMap = quality === 'high' ? 1024 : 512
  useEffect(() => {
    const s = sun.current
    if (!s) return
    s.shadow.mapSize.set(mapSize, mapSize)
    s.shadow.map?.dispose()
    ;(s.shadow as { map: THREE.WebGLRenderTarget | null }).map = null
    scene.add(s.target)
    return () => void scene.remove(s.target)
  }, [mapSize, scene])
  useEffect(() => {
    const f = fire.current
    if (!f) return
    f.shadow.mapSize.set(fireMap, fireMap)
    f.shadow.map?.dispose()
    ;(f.shadow as { map: THREE.WebGLRenderTarget | null }).map = null
  }, [fireMap])
  useEffect(() => {
    scene.fog = new THREE.Fog(FOG_D.getHex(), 300, 5200)
    const dayEnv = makeEnv(gl, '#6f93d0', '#c9d3dc', '#8a7050')
    const nightEnv = makeEnv(gl, '#0a1226', '#2a1a14', '#5a2a10')
    scene.environment = dayEnv.texture
    ;(scene.userData as { envs?: unknown }).envs = { day: dayEnv, night: nightEnv }
    return () => {
      scene.fog = null
      scene.environment = null
      dayEnv.dispose()
      nightEnv.dispose()
    }
  }, [scene, gl])
  useFrame(() => {
    const s = sun.current
    if (!s) return
    const [sx, sy, sz] = clock.sun
    const day = clock.day
    const fireK = clock.fire
    // 太陽：鏡頭跟著玩家（陰影貼圖對齊像素，不會閃）
    const texel = (ext * 2) / mapSize
    const x = Math.round(input.player.x / texel) * texel
    const z = Math.round(input.player.z / texel) * texel
    const ly = Math.max(sy, 0.08)
    s.target.position.set(x, 0, z)
    s.position.set(x + sx * 400, ly * 400, z + sz * 400)
    s.target.updateMatrixWorld()
    s.color.copy(C_SUN_DAY).lerp(C_SUN_DUSK, ss(0.4, 0.05, sy))
    s.intensity = 3.4 * day * (0.55 + 0.45 * ss(0.02, 0.3, sy))
    const hm = hemi.current
    if (hm) {
      hm.color.copy(H_SKY_N).lerp(H_SKY_D, day)
      hm.groundColor.copy(H_GND_N).lerp(H_GND_D, day)
      // 夜裡地面反彈的是火柱的暖光
      hm.groundColor.lerp(tmpC.set('#6a2c0e'), fireK * (1 - day) * 0.6)
      // 夜裡的天光比原本亮一點（帷子外側、背對火柱的帳棚不會全黑）
      hm.intensity = THREE.MathUtils.lerp(0.36, 0.75, day)
    }
    // 火柱的光：在火柱下半段，緩慢晃動
    const f = fire.current
    if (f) {
      const t = clock.time
      const cx = PILLAR.x + clock.cloudX
      f.position.set(cx + Math.sin(t * 0.9) * 2.2 + Math.sin(t * 2.3) * 0.8, 46 + clock.lift + Math.sin(t * 1.3) * 3, PILLAR.z + Math.cos(t * 0.7) * 2.2 + Math.sin(t * 1.9) * 0.7)
      const flick = 0.9 + 0.06 * Math.sin(t * 7.1) + 0.04 * Math.sin(t * 13.3 + 1)
      f.intensity = FIRE_LIGHT.intensity = 1000 * fireK * flick
      f.visible = fireK > 0.005
    }
    // 火柱很高：再加一盞在高處、不投影的補光，讓整個營地都被照到
    const fl = fill.current
    if (fl) {
      fl.position.set(PILLAR.x + clock.cloudX, 170 + clock.lift, PILLAR.z)
      fl.intensity = 420 * fireK
      fl.visible = fireK > 0.005
    }
    // 夜間的弱環境補光：從高處、偏冷的天光（不投影），讓背對火柱的面有一點層次
    const sf = skyFill.current
    if (sf) {
      sf.intensity = 0.32 * (1 - day)
      sf.visible = day < 0.98
      sf.position.set(input.player.x + 120, 300, input.player.z + 160)
      sf.target.position.set(input.player.x, 0, input.player.z)
      sf.target.updateMatrixWorld()
    }
    const fg = scene.fog as THREE.Fog | null
    if (fg) {
      fg.color.copy(FOG_N).lerp(FOG_DUSK, clock.dusk).lerp(FOG_D, day * (1 - clock.dusk * 0.8))
      fg.near = THREE.MathUtils.lerp(120, 300, day)
      fg.far = THREE.MathUtils.lerp(2600, 5200, day)
    }
    const envs = (scene.userData as { envs?: { day: THREE.WebGLRenderTarget; night: THREE.WebGLRenderTarget } }).envs
    if (envs) {
      const want = day > 0.35 ? envs.day.texture : envs.night.texture
      if (scene.environment !== want) scene.environment = want
      scene.environmentIntensity = day > 0.35 ? THREE.MathUtils.lerp(0.25, 0.8, day) : 0.12 + fireK * 0.25
    }
    // 雲柱的光照參數
    const u = pillarUniforms
    u.uSun.value.set(sx, Math.max(sy, -0.05), sz).normalize()
    u.uDay.value = Math.max(day, clock.dusk * 0.6)
    u.uFire.value = fireK
    u.uSunCol.value.copy(s.color).multiplyScalar(1.0)
    u.uSkyCol.value.copy(SKY_N).lerp(SKY_D, day)
    u.uGndCol.value.copy(GND_D).multiplyScalar(0.2 + 0.8 * day)
    if (fg) u.uFogCol.value.copy(fg.color)
    u.uFogD.value = THREE.MathUtils.lerp(0.0007, 0.00028, day)
    // 地上的陰影（白天才有；黃昏太陽很低時影子拉得很長、很淡）
    shadowUniforms.uPS.value.set(u.uSun.value.x, Math.max(u.uSun.value.y, 0.06), u.uSun.value.z, day * (1 - fireK) * 0.82)
    shadowUniforms.uPC.value.set(PILLAR.x + clock.cloudX, clock.lift, clock.cover, PILLAR.z)
  })
  return (
    <>
      <hemisphereLight ref={hemi} args={['#9fbbe6', '#a07c56', 0.7]} />
      <directionalLight
        ref={sun}
        intensity={3}
        castShadow
        shadow-mapSize={[mapSize, mapSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.05}
        shadow-camera-left={-ext}
        shadow-camera-right={ext}
        shadow-camera-top={ext}
        shadow-camera-bottom={-ext}
        shadow-camera-near={50}
        shadow-camera-far={900}
      />
      <pointLight ref={fill} color="#ff9a52" intensity={0} distance={3000} decay={1.1} />
      <directionalLight ref={skyFill} color="#8ea6d8" intensity={0} />
      <pointLight
        ref={fire}
        color="#ff8a3c"
        intensity={0}
        distance={2000}
        decay={1.35}
        castShadow={fireShadow}
        shadow-mapSize={[fireMap, fireMap]}
        shadow-bias={-0.002}
        shadow-normalBias={0.08}
        shadow-camera-near={2}
        shadow-camera-far={900}
      />
    </>
  )
}
