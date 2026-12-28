/**
 * 雲柱與火柱本體（民 9:15–16；出 13:21–22）：
 * - 體積雲：在包圍柱體裡做光線步進（raymarch），密度 = 形狀（停在帳幕上那團遮蓋的雲＋從上面升起數百公尺的柱）＋ 3D 噪聲的翻滾與侵蝕。
 *   白天：朝太陽方向再步進幾步算自我陰影（Beer 定律＋前向散射），天光與地面反光當環境光。
 *   黃昏：火光從柱的底部往上透出來；夜間：整根是火（溫度場：中心熱、外圍暗紅，內部有明暗、往上竄）。
 * - 柱子在地上的陰影：解析式（太陽光線到柱軸的最近距離、遮蓋雲用橢球求交），注入到場景裡所有 MeshStandardMaterial 的直接光
 *   （包括共用的會幕材質：只在執行時加一段 onBeforeCompile，強度是 0 時沒有任何效果）。
 * - 夜間的輻射光暈（加法混合的看板）。
 * 噪聲是程序產生的 64³ 可平鋪 3D 貼圖（不載入外部檔案）。畫質：步數 high 64／medium 40／low 22，low 不做自我陰影步進。
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore, type Quality } from '../../store'
import { clock } from './state'

/** 雲柱的中心（帳幕的中央：x = −15 肘；這裡用公尺，由場景傳入 C 後設定） */
export const PILLAR = { x: -6.7, z: 0 }
/** 柱的高度（公尺，經文沒有寫；這是重建推測：要從整個營地、數公里外都看得見） */
export const PILLAR_H = 640

/* ---------------- 3D 噪聲貼圖 ---------------- */
let noiseTex: THREE.Data3DTexture | null = null
function makeNoise(): THREE.Data3DTexture {
  if (noiseTex) return noiseTex
  const N = 64
  const data = new Uint8Array(N * N * N * 2)
  let seed = 1337
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  // 可平鋪的 Worley（F 格／邊）
  const worley = (F: number) => {
    const pts = new Float32Array(F * F * F * 3)
    for (let i = 0; i < pts.length; i++) pts[i] = rnd()
    const out = new Float32Array(N * N * N)
    for (let z = 0; z < N; z++)
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const fx = (x / N) * F
          const fy = (y / N) * F
          const fz = (z / N) * F
          const cx = Math.floor(fx)
          const cy = Math.floor(fy)
          const cz = Math.floor(fz)
          let best = 9
          for (let k = -1; k <= 1; k++)
            for (let j = -1; j <= 1; j++)
              for (let i = -1; i <= 1; i++) {
                const ix = cx + i
                const iy = cy + j
                const iz = cz + k
                const wx = ((ix % F) + F) % F
                const wy = ((iy % F) + F) % F
                const wz = ((iz % F) + F) % F
                const p = ((wz * F + wy) * F + wx) * 3
                const dx = ix + pts[p] - fx
                const dy = iy + pts[p + 1] - fy
                const dz = iz + pts[p + 2] - fz
                const d = dx * dx + dy * dy + dz * dz
                if (d < best) best = d
              }
          out[(z * N + y) * N + x] = Math.min(1, Math.sqrt(best))
        }
    return out
  }
  // 可平鋪的值噪聲 fbm
  const value = (F: number) => {
    const lat = new Float32Array(F * F * F)
    for (let i = 0; i < lat.length; i++) lat[i] = rnd()
    const at = (x: number, y: number, z: number) => lat[(((z % F) + F) % F) * F * F + (((y % F) + F) % F) * F + (((x % F) + F) % F)]
    const out = new Float32Array(N * N * N)
    for (let z = 0; z < N; z++)
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const fx = (x / N) * F
          const fy = (y / N) * F
          const fz = (z / N) * F
          const ix = Math.floor(fx)
          const iy = Math.floor(fy)
          const iz = Math.floor(fz)
          let tx = fx - ix
          let ty = fy - iy
          let tz = fz - iz
          tx = tx * tx * (3 - 2 * tx)
          ty = ty * ty * (3 - 2 * ty)
          tz = tz * tz * (3 - 2 * tz)
          const l = (a: number, b: number, t: number) => a + (b - a) * t
          const v = l(
            l(l(at(ix, iy, iz), at(ix + 1, iy, iz), tx), l(at(ix, iy + 1, iz), at(ix + 1, iy + 1, iz), tx), ty),
            l(l(at(ix, iy, iz + 1), at(ix + 1, iy, iz + 1), tx), l(at(ix, iy + 1, iz + 1), at(ix + 1, iy + 1, iz + 1), tx), ty),
            tz,
          )
          out[(z * N + y) * N + x] = v
        }
    return out
  }
  const v4 = value(4)
  const v8 = value(8)
  const v16 = value(16)
  const w4 = worley(4)
  const w8 = worley(8)
  const w16 = worley(16)
  const M = N * N * N
  const R = new Float32Array(M)
  const G = new Float32Array(M)
  for (let i = 0; i < M; i++) {
    const perlin = v4[i] * 0.55 + v8[i] * 0.3 + v16[i] * 0.15
    const wf = (1 - w4[i]) * 0.625 + (1 - w8[i]) * 0.25 + (1 - w16[i]) * 0.125
    // Perlin-Worley：一團一團像花椰菜的積雲
    R[i] = perlin * 0.45 + wf * 0.55
    G[i] = (1 - w8[i]) * 0.5 + (1 - w16[i]) * 0.35 + v16[i] * 0.15
  }
  // 正規化到平均 0.5、約 ±2 個標準差落在 0–1
  const norm = (a: Float32Array, ch: number) => {
    let mu = 0
    for (let i = 0; i < M; i++) mu += a[i]
    mu /= M
    let v = 0
    for (let i = 0; i < M; i++) v += (a[i] - mu) ** 2
    const sd = Math.sqrt(v / M) + 1e-5
    for (let i = 0; i < M; i++) data[i * 2 + ch] = Math.min(255, Math.max(0, (0.5 + (a[i] - mu) / (4.2 * sd)) * 255))
  }
  norm(R, 0)
  norm(G, 1)
  const t = new THREE.Data3DTexture(data, N, N, N)
  t.format = THREE.RGFormat
  t.type = THREE.UnsignedByteType
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping
  t.minFilter = THREE.LinearFilter
  t.magFilter = THREE.LinearFilter
  t.unpackAlignment = 1
  t.needsUpdate = true
  noiseTex = t
  return t
}

/* ---------------- 共用：柱子的半徑與陰影（GLSL） ---------------- */
const RADIUS_GLSL = /* glsl */ `
float pillarRadius(float y){ return 27.0 + max(y, 0.0) * 0.03 + 24.0 * smoothstep(420.0, 700.0, y); }
`
/** 陰影：uPS = (太陽方向, 強度)；uPC = (中心 x, 升高, 遮蓋, 中心 z) */
export const SHADOW_GLSL = /* glsl */ `
uniform vec4 uPS;
uniform vec4 uPC;
${RADIUS_GLSL}
float pillarShadow(vec3 wp){
  if (uPS.w < 0.001) return 1.0;
  vec3 L = uPS.xyz;
  vec2 c = vec2(uPC.x, uPC.w);
  vec2 g = wp.xz - c;
  float lxz2 = max(dot(L.xz, L.xz), 1e-4);
  float s = max(-dot(g, L.xz) / lxz2, 0.0);
  float yl = wp.y + s * L.y - uPC.y;
  float d = length(g + s * L.xz);
  float R = pillarRadius(yl);
  float wob = 0.82 + 0.18 * sin(yl * 0.045 + wp.x * 0.02) * sin(yl * 0.031 - wp.z * 0.025);
  float col = smoothstep(R * 1.08, R * 0.5 * wob, d) * smoothstep(16.0, 40.0, yl) * (1.0 - smoothstep(560.0, 690.0, yl));
  vec3 rs = vec3(44.0, 19.0, 34.0);
  vec3 o = (wp - vec3(c.x, 25.0 + uPC.y, c.y)) / rs;
  vec3 dd = L / rs;
  float A = dot(dd, dd);
  float B = dot(o, dd);
  float Cc = dot(o, o) - 1.0;
  float disc = B * B - A * Cc;
  float cov = 0.0;
  if (disc > 0.0 && -B + sqrt(disc) > 0.0) cov = smoothstep(0.0, 0.35, disc / (A * A)) * uPC.z;
  float sh = max(col * 0.92, cov * 0.88);
  return 1.0 - sh * uPS.w;
}
`
export const shadowUniforms = { uPS: { value: new THREE.Vector4(0, 1, 0, 0) }, uPC: { value: new THREE.Vector4(-6.7, 0, 1, 0) } }

const patched = new WeakSet<THREE.Material>()
/** 把柱子的陰影注入一個標準材質（只加一次；強度 0 時等於沒有） */
export function patchShadow(m: THREE.Material) {
  if (patched.has(m)) return
  patched.add(m)
  const std = m as THREE.MeshStandardMaterial
  if (!(std.isMeshStandardMaterial || (m as THREE.MeshLambertMaterial).isMeshLambertMaterial || (m as THREE.MeshPhongMaterial).isMeshPhongMaterial)) return
  const prev = m.onBeforeCompile
  const prevKey = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r)
    if (!sh.fragmentShader.includes('#include <lights_fragment_end>') || !sh.vertexShader.includes('#include <project_vertex>')) return
    sh.uniforms.uPS = shadowUniforms.uPS
    sh.uniforms.uPC = shadowUniforms.uPC
    sh.vertexShader =
      'varying vec3 vPSW;\n' +
      sh.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
{ vec4 psw = vec4(transformed, 1.0);
#ifdef USE_BATCHING
  psw = batchingMatrix * psw;
#endif
#ifdef USE_INSTANCING
  psw = instanceMatrix * psw;
#endif
  vPSW = (modelMatrix * psw).xyz; }`,
      )
    sh.fragmentShader =
      'varying vec3 vPSW;\n' +
      SHADOW_GLSL +
      sh.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
{ float psf = pillarShadow(vPSW); reflectedLight.directDiffuse *= psf; reflectedLight.directSpecular *= psf; }`,
      )
  }
  m.customProgramCacheKey = () => prevKey() + '|pillarPS'
  m.needsUpdate = true
}

/** 每兩秒掃一次場景，把新的標準材質都加上柱子的陰影 */
export function ShadowPatcher() {
  const scene = useThree((s) => s.scene)
  const t = useRef(1.5)
  useFrame((_, dt) => {
    t.current += dt
    if (t.current < 2) return
    t.current = 0
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || mesh.userData.noPillarShadow) return
      const mm = mesh.material
      if (Array.isArray(mm)) mm.forEach(patchShadow)
      else if (mm) patchShadow(mm)
    })
  })
  useEffect(() => () => void (shadowUniforms.uPS.value.w = 0), [])
  return null
}

/* ---------------- 體積雲（光線步進） ---------------- */
const vert = /* glsl */ `
varying vec3 vWorld;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`

const frag = /* glsl */ `
precision highp float;
precision highp sampler3D;
uniform sampler3D uNoise;
uniform float uTime, uFire, uDay, uLift, uCover, uFireI, uFogD;
uniform vec3 uSun, uSunCol, uSkyCol, uGndCol, uCenter, uFogCol, uBoxMin, uBoxMax;
uniform vec2 uRes;
varying vec3 vWorld;
#define H ${PILLAR_H.toFixed(1)}
#define RB 96.0
${RADIUS_GLSL}

float lo0, hi0;
float dens(vec3 p, out float core){
  vec3 rp = p - uCenter;
  float y = rp.y - uLift;
  float r = length(rp.xz);
  float Ry = pillarRadius(y);
  float colB = 1.0 - r / Ry;
  colB -= (1.0 - smoothstep(16.0, 42.0, y)) * 1.3 + smoothstep(590.0, H, y) * 1.3;
  vec3 q = (rp - vec3(0.0, 25.0 + uLift, 0.0)) / vec3(44.0, 19.0, 34.0);
  float covB = (1.0 - length(q)) * 1.35 - (1.0 - uCover) * 1.8;
  float b = max(colB, covB);
  core = b;
  if (b < -0.5) return 0.0;
  // 翻滾：繞柱軸慢慢轉、整團往上升（火的時候升得快）
  float a = uTime * 0.025 + y * 0.0012;
  float ca = cos(a), sa = sin(a);
  vec3 np = vec3(ca * rp.x - sa * rp.z, y - uTime * (1.1 + 5.0 * uFire), sa * rp.x + ca * rp.z);
  lo0 = texture(uNoise, np * (1.0 / 165.0)).r * 0.65 + texture(uNoise, np * (1.0 / 70.0) + vec3(0.37, 0.11, 0.73)).r * 0.35;
  float d = b + (lo0 - 0.5) * 1.3;
  if (d <= 0.0) return 0.0;
#ifdef DETAIL
  hi0 = texture(uNoise, np * (1.0 / 31.0) + vec3(0.0, uTime * 0.012, 0.0)).g;
  d -= (1.0 - hi0) * 0.36 * (1.0 - clamp(d * 2.0, 0.0, 1.0));
#else
  hi0 = 0.5;
#endif
  return clamp(d * 3.0, 0.0, 1.0);
}

vec3 fireRamp(float T){
  vec3 c = mix(vec3(0.02, 0.004, 0.002), vec3(0.9, 0.12, 0.01), smoothstep(0.12, 0.42, T));
  c = mix(c, vec3(3.0, 0.75, 0.06), smoothstep(0.38, 0.68, T));
  c = mix(c, vec3(5.5, 2.6, 0.55), smoothstep(0.64, 0.88, T));
  c = mix(c, vec3(7.0, 5.2, 2.6), smoothstep(0.88, 1.0, T));
  return c;
}

float ign(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main(){
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vWorld - ro);
  // 包圍柱體
  vec2 oc = ro.xz - uCenter.xz;
  vec2 d2 = rd.xz;
  float A = max(dot(d2, d2), 1e-6);
  float B = dot(oc, d2);
  float Cc = dot(oc, oc) - RB * RB;
  float disc = B * B - A * Cc;
  if (disc < 0.0) discard;
  float sq = sqrt(disc);
  float t0 = (-B - sq) / A;
  float t1 = (-B + sq) / A;
  float top = H + uLift + 60.0;
  float iy = 1.0 / (abs(rd.y) < 1e-5 ? 1e-5 : rd.y);
  float ty0 = (0.0 - ro.y) * iy;
  float ty1 = (top - ro.y) * iy;
  t0 = max(t0, min(ty0, ty1));
  t1 = min(t1, max(ty0, ty1));
  t0 = max(t0, 0.0);
  // 帳幕本身（不在帳幕後面畫雲）
  vec3 ib = 1.0 / rd;
  vec3 b0 = (uBoxMin - ro) * ib;
  vec3 b1 = (uBoxMax - ro) * ib;
  vec3 bn = min(b0, b1);
  vec3 bx = max(b0, b1);
  float tn = max(max(bn.x, bn.y), bn.z);
  float tx = min(min(bx.x, bx.y), bx.z);
  if (tx > max(tn, 0.0) && tn > 0.0) t1 = min(t1, tn);
  if (t1 <= t0) discard;

  float len = t1 - t0;
  float dt = len / float(STEPS);
  float jit = ign(gl_FragCoord.xy);
  float t = t0 + dt * jit;
  float cosT = dot(rd, uSun);
  float g = 0.55;
  float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosT, 1.5);
  float phase = mix(0.75, hg, 0.55);
  float lvl = pow(uFire, 1.7) * (H * 1.3);
  vec3 col = vec3(0.0);
  float trans = 1.0;
  float tFirst = -1.0;
  for (int i = 0; i < STEPS * 2; i++){
    if (t > t1) break;
    vec3 p = ro + rd * t;
    float core;
    float d = dens(p, core);
    if (d > 0.002){
      if (tFirst < 0.0) tFirst = t;
      float lo = lo0, hi = hi0;
      float yAbs = p.y;
      float fm = smoothstep(lvl + 30.0, lvl - 110.0, yAbs - uLift);
      float sigma = d * mix(0.075, 0.06, fm);
      // ---- 白天：太陽與天光 ----
      vec3 S = vec3(0.0);
      if (uDay > 0.001 && fm < 0.999){
        float sumL = 0.0;
#if LSTEPS > 0
        for (int j = 0; j < LSTEPS; j++){
          float cj;
          sumL += dens(p + uSun * (12.0 + 22.0 * float(j)), cj);
        }
        float sh = exp(-sumL * 22.0 * 0.1);
        sh = mix(sh, sh * (1.0 - exp(-d * 3.0)) * 1.6, 0.35);
#else
        float sh = clamp(0.25 + 0.75 * (1.0 - clamp(core, 0.0, 1.0)) + (lo - 0.5) * 0.5, 0.05, 1.0);
#endif
        float up = clamp(0.5 + (lo - 0.5) * 0.8 + (hi - 0.5) * 0.4 + (1.0 - d) * 0.25, 0.0, 1.0);
        vec3 amb = mix(uGndCol, uSkyCol, up) * (0.36 + 0.3 * (1.0 - d));
#ifdef AMBOCC
        float ca2;
        amb *= 1.0 - 0.55 * dens(p + vec3(0.0, 20.0, 0.0), ca2);
#endif
        S = (uSunCol * sh * phase * 2.5 + amb) * uDay;
        // 黃昏：上面還是雲的地方被下面的火照亮
        S += vec3(1.4, 0.55, 0.16) * uFire * 0.9 * exp(-max(yAbs - uLift - lvl, 0.0) / 160.0) * (0.4 + 0.6 * (1.0 - d));
      }
      // ---- 火：溫度場（中心熱、外圍暗紅），內部有明暗，往上竄 ----
      if (fm > 0.001){
        // 溫度：中心熱；噪聲讓內部有亮的火舌與暗的煙道
        float T = clamp(core * 0.9 + (lo - 0.5) * 1.9 + (hi - 0.5) * 0.8 + 0.06, 0.0, 1.0);
        T = T * T * (3.0 - 2.0 * T);
        float flick = 0.8 + 0.2 * sin(uTime * 3.1 + yAbs * 0.05 + lo * 6.0);
        vec3 E = fireRamp(T) * uFireI * flick * sqrt(d);
        S = mix(S, E, fm);
      }
      float Tr = exp(-sigma * dt);
      col += trans * (1.0 - Tr) * S;
      trans *= Tr;
      if (trans < 0.02) break;
      t += dt * 0.6;
    } else {
      t += dt * (core < -0.15 ? 2.2 : 1.2);
    }
  }
  if (tFirst < 0.0) discard;
  float alpha = 1.0 - trans;
  // 空氣透視：遠的時候帶一點霧色
  float fogF = 1.0 - exp(-max(tFirst - 60.0, 0.0) * uFogD);
  fogF *= 1.0 - uFire * 0.75;
  col = col * (1.0 - fogF) + uFogCol * alpha * fogF;
  gl_FragColor = vec4(col, alpha);
}`

const STEPS: Record<Quality, number> = { high: 72, medium: 48, low: 26 }
const LSTEPS: Record<Quality, number> = { high: 4, medium: 2, low: 0 }

export const pillarUniforms = {
  uNoise: { value: null as THREE.Data3DTexture | null },
  uTime: { value: 0 },
  uFire: { value: 0 },
  uDay: { value: 1 },
  uLift: { value: 0 },
  uCover: { value: 1 },
  uFireI: { value: 0.7 },
  uFogD: { value: 0.0004 },
  uSun: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uSkyCol: { value: new THREE.Color(0.5, 0.6, 0.8) },
  uGndCol: { value: new THREE.Color(0.4, 0.3, 0.2) },
  uCenter: { value: new THREE.Vector3(-6.7, 0, 0) },
  uFogCol: { value: new THREE.Color(0.6, 0.65, 0.7) },
  uBoxMin: { value: new THREE.Vector3() },
  uBoxMax: { value: new THREE.Vector3() },
  uRes: { value: new THREE.Vector2(1, 1) },
}

/** 包圍網格：底窄上寬的圓錐台（覆蓋所有可能有雲的地方） */
const BOUND_H = PILLAR_H + 120
function boundGeo() {
  const g = new THREE.CylinderGeometry(96, 62, BOUND_H, 28, 1, false)
  g.translate(0, BOUND_H / 2, 0)
  return g
}

export function PillarCloud({ C }: { C: number }) {
  const quality = useStore((s) => s.quality)
  const geo = useMemo(boundGeo, [])
  const mesh = useRef<THREE.Mesh>(null)
  const mat = useMemo(() => {
    pillarUniforms.uNoise.value = makeNoise()
    return new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: pillarUniforms,
      defines: { STEPS: STEPS[quality], LSTEPS: LSTEPS[quality], DETAIL: 1, ...(quality !== 'low' ? { AMBOCC: 1 } : {}) },
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      fog: false,
    })
  }, [quality])
  useEffect(() => () => mat.dispose(), [mat])
  useEffect(() => {
    // 帳幕（30×10×10 肘）
    pillarUniforms.uBoxMin.value.set(-30 * C - 0.4, -1, -5 * C - 0.4)
    pillarUniforms.uBoxMax.value.set(0.4, 10 * C + 0.3, 5 * C + 0.4)
    PILLAR.x = -15 * C
  }, [C])
  useFrame(({ camera }) => {
    const m = mesh.current
    if (!m) return
    const cx = PILLAR.x + clock.cloudX
    m.position.set(cx, clock.lift, PILLAR.z)
    pillarUniforms.uCenter.value.set(cx, 0, PILLAR.z)
    pillarUniforms.uLift.value = clock.lift
    pillarUniforms.uCover.value = clock.cover
    pillarUniforms.uTime.value = clock.time
    // 鏡頭在包圍網格裡面：畫背面
    const dy = camera.position.y - clock.lift
    const rr = 62 + (96 - 62) * Math.min(1, Math.max(0, dy / BOUND_H))
    const inside = dy > -1 && dy < BOUND_H && Math.hypot(camera.position.x - cx, camera.position.z - PILLAR.z) < rr + 2
    mat.side = inside ? THREE.BackSide : THREE.FrontSide
  })
  return <mesh ref={mesh} geometry={geo} material={mat} renderOrder={5} frustumCulled={false} userData={{ noPathTrace: true, noPillarShadow: true }} />
}

/* ---------------- 夜間的輻射光暈 ---------------- */
const haloFrag = /* glsl */ `
uniform float uA; uniform float uTime;
varying vec2 vUv;
void main(){
  vec2 p = vUv * 2.0 - 1.0;
  p.x *= 1.0;
  float r = length(p * vec2(1.9, 1.0));
  float g = exp(-r * r * 3.2) * 0.55 + exp(-r * 7.0) * 0.45;
  float fl = 0.92 + 0.08 * sin(uTime * 2.3) * sin(uTime * 1.7 + 1.0);
  vec3 c = mix(vec3(1.0, 0.36, 0.08), vec3(1.0, 0.7, 0.35), exp(-r * 4.0));
  gl_FragColor = vec4(c * g * uA * fl, 1.0);
}`
export function Halo() {
  const ref = useRef<THREE.Mesh>(null)
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: haloFrag,
        uniforms: { uA: { value: 0 }, uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        toneMapped: false,
      }),
    [],
  )
  useFrame(({ camera }) => {
    const m = ref.current
    if (!m) return
    const f = clock.fire
    m.visible = f > 0.01
    m.position.set(PILLAR.x + clock.cloudX, 250 + clock.lift, PILLAR.z)
    m.quaternion.copy(camera.quaternion)
    // 光暈的大小跟距離有關：近的時候不要整個畫面發白
    const d = camera.position.distanceTo(m.position)
    m.scale.set(520, 820, 1)
    mat.uniforms.uA.value = f * 0.22 * Math.min(1, d / 600)
    mat.uniforms.uTime.value = clock.time
  })
  return (
    <mesh ref={ref} material={mat} renderOrder={6} frustumCulled={false} userData={{ noPathTrace: true, noPillarShadow: true }}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  )
}
