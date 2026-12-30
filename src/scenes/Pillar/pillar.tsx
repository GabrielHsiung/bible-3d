/**
 * 雲柱與火柱本體（民 9:15–16；出 13:21–22）：
 * - 體積雲：在包圍柱體裡做光線步進（raymarch），密度 = 形狀（停在帳幕上那團遮蓋的雲＋從上面升起數百公尺的柱）＋ 3D 噪聲的翻滾與侵蝕。
 *   白天：朝太陽方向再步進幾步算自我陰影（Beer 定律＋前向散射），天光與地面反光當環境光。
 *   黃昏：火光從柱的底部往上透出來；夜間：整根是火（溫度場：中心熱、外圍暗紅，內部有明暗、往上竄）。
 * - 柱子在地上的陰影：解析式（太陽光線到柱軸的最近距離、遮蓋雲用橢球求交），注入到場景裡所有 MeshStandardMaterial 的直接光
 *   （包括共用的會幕材質：只在執行時加一段 onBeforeCompile，強度是 0 時沒有任何效果）。
 * - 夜間的輻射光暈（加法混合的看板）。
 * 噪聲是程序產生的 64³ 可平鋪 3D 貼圖（不載入外部檔案）。畫質：步數 high 64／medium 46／low 30、自我陰影步進 4／3／1，
 * 畫在 0.6／0.5／0.5 倍解析度的 render target，藍噪聲抖動＋時間重投影累積（見 CloudPass）。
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
float pillarRadius(float y){ return 27.0 + max(y, 0.0) * 0.03 + 24.0 * smoothstep(420.0, 700.0, y) + 105.0 * pow(smoothstep(${(PILLAR_H - 280).toFixed(1)}, ${(PILLAR_H - 30).toFixed(1)}, y), 2.0); }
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
  float col = smoothstep(R * 1.08, R * 0.5 * wob, d) * smoothstep(16.0, 40.0, yl) * (1.0 - smoothstep(480.0, 560.0, yl));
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

/* ---------------- 藍噪聲（逐幀抖動步進起點用） ---------------- */
let blueTex: THREE.DataTexture | null = null
/** 64×64 藍噪聲：從空白開始，每次把點放進「最大的空洞」（高斯能量最小處），名次就是門檻值（void-and-cluster 的填洞階段） */
function makeBlue(): THREE.DataTexture {
  if (blueTex) return blueTex
  const N = 64
  const M = N * N
  const R = 6
  const S = 1.9
  const K = new Float32Array((2 * R + 1) ** 2)
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) K[(dy + R) * (2 * R + 1) + dx + R] = Math.exp(-(dx * dx + dy * dy) / (2 * S * S))
  const E = new Float32Array(M)
  let seed = 4242
  for (let i = 0; i < M; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    E[i] = (seed / 4294967296) * 1e-3
  }
  const on = new Uint8Array(M)
  const out = new Uint8Array(M)
  for (let r = 0; r < M; r++) {
    let best = -1
    let bv = Infinity
    for (let i = 0; i < M; i++) if (!on[i] && E[i] < bv) {
      bv = E[i]
      best = i
    }
    on[best] = 1
    out[best] = Math.floor((r / M) * 256)
    const x = best % N
    const y = (best / N) | 0
    for (let dy = -R; dy <= R; dy++) {
      const yy = ((y + dy + N) % N) * N
      for (let dx = -R; dx <= R; dx++) E[yy + ((x + dx + N) % N)] += K[(dy + R) * (2 * R + 1) + dx + R]
    }
  }
  const t = new THREE.DataTexture(out, N, N, THREE.RedFormat, THREE.UnsignedByteType)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = t.magFilter = THREE.NearestFilter
  t.unpackAlignment = 1
  t.needsUpdate = true
  blueTex = t
  return t
}

/* ---------------- 體積雲（光線步進） ---------------- */
/**
 * 畫法（為了近看沒有顆粒）：
 * 1. 光線步進畫到「半解析度」的 render target（HalfFloat RGBA，預乘 alpha），步進起點用藍噪聲＋每幀黃金比例位移抖動；
 * 2. 同一個 shader 裡做時間重投影：用這條光線的「加權平均深度」算出世界座標，投影到上一幀的畫面取歷史值，
 *    寬鬆夾值後指數混合（白天 0.08、火柱 0.12；畫面移動大時提高目前幀的比重；鏡頭跳動或首幀時不用歷史）；
 * 3. 主場景裡的包圍網格只負責合成：以 4 點平滑上採樣到全解析度（場景的深度測試仍是全解析度，人與帳棚的邊是銳利的）。
 */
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
uniform sampler2D uBlue, uHist;
uniform float uTime, uFire, uDay, uLift, uCover, uFireI, uFogD, uFrame, uHistOK, uBlend;
uniform vec3 uSun, uSunCol, uSkyCol, uGndCol, uCenter, uFogCol, uBoxMin, uBoxMax;
uniform vec2 uRes;
uniform mat4 uPrevVP;
varying vec3 vWorld;
#define H ${PILLAR_H.toFixed(1)}
${RADIUS_GLSL}

float lo0, hi0, fl0, anv;
float dens(vec3 p, out float core){
  vec3 rp = p - uCenter;
  float y = rp.y - uLift;
  float r = length(rp.xz);
  float Ry = pillarRadius(y);
  float colB = 1.0 - r / Ry;
  // 底部收窄；頂部是一片寬而扁的雲砧（上緣平）
  colB -= (1.0 - smoothstep(16.0, 42.0, y)) * 1.3 + smoothstep(H - 40.0, H + 22.0, y) * 1.6;
  // 雲砧：比柱身厚實（不要變成一片稀疏的碎雲）
  anv = smoothstep(H - 170.0, H - 90.0, y);
  colB += anv * 0.2 * clamp(colB + 0.4, 0.0, 1.0);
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
  fl0 = 0.5;
  if (uFire > 0.02) {
    // 火舌：垂直拉長、快速往上竄的高頻噪聲（兩層不同速度）
    vec3 fp = vec3(rp.x, y, rp.z);
    fl0 = texture(uNoise, vec3(fp.x / 19.0, (fp.y - uTime * 26.0) / 62.0, fp.z / 19.0)).g * 0.6
        + texture(uNoise, vec3(fp.x / 12.0 + 0.31, (fp.y - uTime * 40.0) / 30.0, fp.z / 12.0 + 0.57)).r * 0.25 + 0.075;
    // 邊緣被火舌撕開
    d += (fl0 - 0.5) * 0.5 * uFire * (1.0 - clamp(b * 2.2, 0.0, 1.0));
  }
  if (d <= 0.0) return 0.0;
#ifdef DETAIL
  hi0 = texture(uNoise, np * (1.0 / 31.0) + vec3(0.0, uTime * 0.012, 0.0)).g;
  d -= (1.0 - hi0) * 0.36 * (1.0 - 0.7 * anv) * (1.0 - clamp(d * 2.0, 0.0, 1.0));
#else
  hi0 = 0.5;
#endif
  return clamp(d * 3.0, 0.0, 1.0);
}

vec3 fireRamp(float T){
  vec3 c = mix(vec3(0.02, 0.004, 0.002), vec3(0.8, 0.09, 0.008), smoothstep(0.08, 0.34, T));
  c = mix(c, vec3(2.1, 0.42, 0.03), smoothstep(0.3, 0.58, T));
  c = mix(c, vec3(3.6, 1.45, 0.22), smoothstep(0.55, 0.8, T));
  c = mix(c, vec3(9.0, 7.0, 3.8), smoothstep(0.82, 0.98, T));
  return c;
}

vec2 cyl(vec3 ro, vec3 rd, float R, float y0, float y1){
  vec2 oc = ro.xz - uCenter.xz;
  float A = max(dot(rd.xz, rd.xz), 1e-6);
  float B = dot(oc, rd.xz);
  float Cc = dot(oc, oc) - R * R;
  float disc = B * B - A * Cc;
  if (disc < 0.0) return vec2(1e9, -1e9);
  float sq = sqrt(disc);
  float t0 = (-B - sq) / A;
  float t1 = (-B + sq) / A;
  float iy = 1.0 / (abs(rd.y) < 1e-5 ? 1e-5 : rd.y);
  float ty0 = (y0 - ro.y) * iy;
  float ty1 = (y1 - ro.y) * iy;
  t0 = max(max(t0, min(ty0, ty1)), 0.0);
  t1 = min(t1, max(ty0, ty1));
  return t1 > t0 ? vec2(t0, t1) : vec2(1e9, -1e9);
}

void main(){
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vWorld - ro);
  // 包圍：下段窄柱＋上段雲砧的寬柱
  vec2 ca = cyl(ro, rd, 100.0, 0.0, uLift + H - 110.0);
  vec2 cb = cyl(ro, rd, 172.0, uLift + H - 130.0, uLift + H + 40.0);
  float t0 = min(ca.x, cb.x);
  float t1 = max(ca.y, cb.y);
  // 帳幕本身（不在帳幕後面畫雲）
  vec3 ib = 1.0 / rd;
  vec3 b0 = (uBoxMin - ro) * ib;
  vec3 b1 = (uBoxMax - ro) * ib;
  vec3 bn = min(b0, b1);
  vec3 bx = max(b0, b1);
  float tn = max(max(bn.x, bn.y), bn.z);
  float tx = min(min(bx.x, bx.y), bx.z);
  if (tx > max(tn, 0.0) && tn > 0.0) t1 = min(t1, tn);
  if (t1 <= t0) { gl_FragColor = vec4(0.0); return; }

  float len = t1 - t0;
  float dt = len / float(STEPS);
  // 藍噪聲＋每幀以黃金比例位移（時間累積後等於多倍步數）
  float jit = fract(texture2D(uBlue, gl_FragCoord.xy / 64.0).r + uFrame * 0.61803398875);
  float t = t0 + dt * jit;
  float cosT = dot(rd, uSun);
  float g = 0.55;
  float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosT, 1.5);
  float phase = mix(0.75, hg, 0.55);
  float lvl = pow(uFire, 1.7) * (H * 1.3);
  // 黃昏：火的前緣（往上爬的一圈亮帶）
  float frontK = smoothstep(0.02, 0.22, uFire) * (1.0 - smoothstep(0.7, 0.98, uFire));
  vec3 col = vec3(0.0);
  float trans = 1.0;
  float tSum = 0.0;
  float wSum = 0.0;
  for (int i = 0; i < STEPS * 2; i++){
    if (t > t1) break;
    vec3 p = ro + rd * t;
    float core;
    float d = dens(p, core);
    if (d > 0.002){
      float lo = lo0, hi = hi0, fl = fl0;
      float yAbs = p.y;
      float yRel = yAbs - uLift;
      float fm = smoothstep(lvl + 30.0, lvl - 110.0, yRel);
      // 火裡面比較透（看得到裡面白黃的核心）
      float sigma = d * mix(0.075, 0.058, fm);
      // ---- 白天：太陽與天光 ----
      vec3 S = vec3(0.0);
      if (uDay > 0.001 && fm < 0.999){
        float sumL = 0.0;
#if LSTEPS > 0
        for (int j = 0; j < LSTEPS; j++){
          float cj;
          sumL += dens(p + uSun * (10.0 + 24.0 * float(j)), cj) * (4.0 / float(LSTEPS));
        }
        float sh = exp(-sumL * 1.25);
        sh = mix(sh, sh * (1.0 - exp(-d * 3.0)) * 1.6, 0.35);
#else
        float sh = clamp(0.2 + 0.8 * (1.0 - clamp(core, 0.0, 1.0)) + (lo - 0.5) * 0.5, 0.04, 1.0);
#endif
        float up = clamp(0.5 + (lo - 0.5) * 0.8 + (hi - 0.5) * 0.4 + (1.0 - d) * 0.25, 0.0, 1.0);
        vec3 amb = mix(uGndCol, uSkyCol, up) * (0.24 + 0.24 * (1.0 - d));
#ifdef AMBOCC
        float ca2;
        amb *= 1.0 - 0.6 * dens(p + vec3(0.0, 20.0, 0.0), ca2);
#endif
        // 底部陰影：柱腳與遮蓋雲的下面比較暗
        float base = smoothstep(uLift + 6.0, uLift + 80.0, yAbs);
        amb *= mix(0.38, 1.0, base);
        // 銀邊：迎著太陽時，薄的邊緣被前向散射照亮
        float silver = pow(max(cosT, 0.0), 5.0) * (1.0 - smoothstep(0.0, 0.45, d)) * (0.3 + 0.7 * sh);
        S = (uSunCol * (sh * phase * 3.0 + silver * 4.0) + amb) * uDay;
        // 黃昏：上面還是雲的地方被下面的火照亮
        S += vec3(1.6, 0.5, 0.12) * uFire * 0.6 * exp(-max(yRel - lvl, 0.0) / 90.0) * (0.4 + 0.6 * (1.0 - d));
        // 前緣的亮帶
        S += vec3(2.6, 0.7, 0.1) * frontK * exp(-pow((yRel - lvl + 40.0) / 28.0, 2.0)) * (0.3 + 0.7 * fl);
      }
      // ---- 火：溫度場（中心白黃、外圍暗紅），內部有往上竄的火舌與暗的煙道 ----
      if (fm > 0.001){
        float T = clamp(core * 0.6 + (lo - 0.5) * 1.5 + (fl - 0.5) * 2.0 + (hi - 0.5) * 0.5 - 0.1, 0.0, 1.0);
        T = T * T * (3.0 - 2.0 * T);
        // 核心：中心一條更熱的白黃色
        T = max(T, smoothstep(0.78, 1.0, core + (fl - 0.5) * 0.4));
        float flick = 0.82 + 0.18 * sin(uTime * 3.1 + yAbs * 0.05 + lo * 6.0) * (0.6 + 0.4 * sin(uTime * 7.7 + fl * 9.0));
        vec3 E = fireRamp(T) * uFireI * flick * (0.15 + 0.85 * d);
        S = mix(S, E, fm);
      }
      float Tr = exp(-sigma * dt);
      float w = trans * (1.0 - Tr);
      col += w * S;
      tSum += w * t;
      wSum += w;
      trans *= Tr;
      if (trans < 0.02) break;
      t += dt * 0.6;
    } else {
      t += dt * (core < -0.15 ? 2.2 : 1.2);
    }
  }
  float alpha = 1.0 - trans;
  vec4 cur = vec4(0.0);
  float tm = wSum > 1e-4 ? tSum / wSum : t1;
  if (wSum > 1e-4) {
    // 空氣透視：遠的時候帶一點霧色
    float fogF = 1.0 - exp(-max(tm - 60.0, 0.0) * uFogD);
    fogF *= 1.0 - uFire * 0.75;
    cur = vec4(col * (1.0 - fogF) + uFogCol * alpha * fogF, alpha);
  }
  // ---- 時間重投影 ----
  vec2 uv = gl_FragCoord.xy / uRes;
  vec4 pc = uPrevVP * vec4(ro + rd * tm, 1.0);
  vec2 puv = pc.xy / pc.w * 0.5 + 0.5;
  float w = 1.0;
  if (uHistOK > 0.5 && pc.w > 0.0 && puv.x > 0.0 && puv.x < 1.0 && puv.y > 0.0 && puv.y < 1.0) {
    vec4 h = texture2D(uHist, puv);
    // 只做寬鬆的夾值（不能夾在單一像素的目前值附近：火舌命中／沒命中是二元的雜訊，夾太緊就累積不起來）
    h = clamp(h, vec4(0.0), max(cur * 3.0, vec4(0.25 + 2.0 * uFire, 0.25 + 2.0 * uFire, 0.25 + 2.0 * uFire, 1.0)));
    float motion = length((puv - uv) * uRes);
    w = clamp(uBlend + 0.3 * smoothstep(3.0, 24.0, motion), 0.0, 1.0);
    cur = mix(h, cur, w);
  }
  gl_FragColor = cur;
}`

/** 合成：把半解析度的雲平滑上採樣到全解析度（4 點，預乘 alpha） */
const compFrag = /* glsl */ `
uniform sampler2D uCloud; uniform vec2 uFull, uLow;
void main(){
  vec2 uv = gl_FragCoord.xy / uFull;
  vec2 o = 0.5 / uLow;
  vec4 c = texture2D(uCloud, uv + vec2(-o.x, -o.y)) + texture2D(uCloud, uv + vec2(o.x, -o.y))
         + texture2D(uCloud, uv + vec2(-o.x, o.y)) + texture2D(uCloud, uv + vec2(o.x, o.y));
  c = c * 0.125 + texture2D(uCloud, uv) * 0.5;
  gl_FragColor = c;
}`

const STEPS: Record<Quality, number> = { high: 64, medium: 46, low: 30 }
const LSTEPS: Record<Quality, number> = { high: 4, medium: 3, low: 1 }
/** render target 相對畫面的解析度 */
const RT_SCALE: Record<Quality, number> = { high: 0.6, medium: 0.5, low: 0.5 }

export const pillarUniforms = {
  uNoise: { value: null as THREE.Data3DTexture | null },
  uBlue: { value: null as THREE.DataTexture | null },
  uHist: { value: null as THREE.Texture | null },
  uPrevVP: { value: new THREE.Matrix4() },
  uFrame: { value: 0 },
  uHistOK: { value: 0 },
  uBlend: { value: 0.1 },
  uTime: { value: 0 },
  uFire: { value: 0 },
  uDay: { value: 1 },
  uLift: { value: 0 },
  uCover: { value: 1 },
  uFireI: { value: 0.5 },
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

/** 包圍網格：下段的柱＋上面的雲砧（覆蓋所有可能有雲的地方） */
const BOUND_H = PILLAR_H + 60
const BOUND_PROF: [number, number][] = [
  [64, 0],
  [72, 260],
  [100, PILLAR_H - 150],
  [174, PILLAR_H - 110],
  [174, BOUND_H],
]
function boundR(y: number) {
  for (let i = 1; i < BOUND_PROF.length; i++) {
    const [r1, y1] = BOUND_PROF[i]
    const [r0, y0] = BOUND_PROF[i - 1]
    if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / Math.max(1e-3, y1 - y0)
  }
  return 174
}
function boundGeo() {
  const pts = [new THREE.Vector2(0.01, 0), ...BOUND_PROF.map(([r, y]) => new THREE.Vector2(r, y)), new THREE.Vector2(0.01, BOUND_H)]
  return new THREE.LatheGeometry(pts, 28)
}

/** 雲的 render target 與每幀的狀態（PillarCloud 建立；CloudPass 在鏡頭更新之後畫） */
const pass = {
  scene: null as THREE.Scene | null,
  mesh: null as THREE.Mesh | null,
  rts: [] as THREE.WebGLRenderTarget[],
  idx: 0,
  frame: 0,
  scale: 0.5,
  comp: null as THREE.ShaderMaterial | null,
  prevPos: new THREE.Vector3(1e9, 0, 0),
}

export function PillarCloud({ C }: { C: number }) {
  const quality = useStore((s) => s.quality)
  const geo = useMemo(boundGeo, [])
  const mesh = useRef<THREE.Mesh>(null)
  const mat = useMemo(() => {
    pillarUniforms.uNoise.value = makeNoise()
    pillarUniforms.uBlue.value = makeBlue()
    return new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: pillarUniforms,
      defines: { STEPS: STEPS[quality], LSTEPS: LSTEPS[quality], DETAIL: 1, ...(quality !== 'low' ? { AMBOCC: 1 } : {}) },
      transparent: false,
      depthWrite: false,
      depthTest: false,
      blending: THREE.NoBlending,
      fog: false,
    })
  }, [quality])
  const comp = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: compFrag,
        uniforms: { uCloud: { value: null }, uFull: { value: new THREE.Vector2(1, 1) }, uLow: { value: new THREE.Vector2(1, 1) } },
        transparent: true,
        depthWrite: false,
        premultipliedAlpha: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        fog: false,
      }),
    [],
  )
  useEffect(() => {
    const sc = new THREE.Scene()
    const m = new THREE.Mesh(geo, mat)
    m.frustumCulled = false
    sc.add(m)
    const mk = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
    pass.scene = sc
    pass.mesh = m
    pass.rts = [mk(), mk()]
    pass.scale = RT_SCALE[quality]
    pass.comp = comp
    pillarUniforms.uHistOK.value = 0
    return () => {
      pass.rts.forEach((r) => r.dispose())
      pass.rts = []
      pass.scene = null
      pass.mesh = null
      pass.comp = null
      mat.dispose()
    }
  }, [geo, mat, comp, quality])
  useEffect(() => () => comp.dispose(), [comp])
  useEffect(() => {
    // 帳幕（30×10×10 肘）
    pillarUniforms.uBoxMin.value.set(-30 * C - 0.4, -1, -5 * C - 0.4)
    pillarUniforms.uBoxMax.value.set(0.4, 10 * C + 0.3, 5 * C + 0.4)
    PILLAR.x = -15 * C
  }, [C])
  useFrame(() => {
    const m = mesh.current
    if (!m) return
    const cx = PILLAR.x + clock.cloudX
    m.position.set(cx, clock.lift, PILLAR.z)
    pass.mesh?.position.copy(m.position)
    pillarUniforms.uCenter.value.set(cx, 0, PILLAR.z)
    pillarUniforms.uLift.value = clock.lift
    pillarUniforms.uCover.value = clock.cover
    pillarUniforms.uTime.value = clock.time
  })
  return <mesh ref={mesh} geometry={geo} material={comp} renderOrder={5} frustumCulled={false} userData={{ noPathTrace: true, noPillarShadow: true }} />
}

const vp = new THREE.Matrix4()
const sz = new THREE.Vector2()
/** 在鏡頭更新之後（掛在 CineCam 後面）把雲畫到半解析度的 render target，並做時間累積 */
export function CloudPass() {
  const gl = useThree((s) => s.gl)
  const clear = useMemo(() => new THREE.Color(), [])
  useFrame(({ camera }) => {
    const sc = pass.scene
    const m = pass.mesh
    if (!sc || !m || pass.rts.length < 2 || !pass.comp) return
    gl.getDrawingBufferSize(sz)
    const w = Math.max(4, Math.round(sz.x * pass.scale))
    const h = Math.max(4, Math.round(sz.y * pass.scale))
    const [a, b] = [pass.rts[pass.idx], pass.rts[1 - pass.idx]]
    if (a.width !== w || a.height !== h) {
      a.setSize(w, h)
      b.setSize(w, h)
      pillarUniforms.uHistOK.value = 0
    }
    camera.updateMatrixWorld()
    // 鏡頭在包圍網格裡面：畫背面
    const cx = m.position.x
    const dy = camera.position.y - clock.lift
    const inside = dy > -1 && dy < BOUND_H && Math.hypot(camera.position.x - cx, camera.position.z - PILLAR.z) < boundR(Math.max(0, dy)) + 2
    const side = inside ? THREE.BackSide : THREE.FrontSide
    ;(m.material as THREE.Material).side = side
    pass.comp.side = side
    // 鏡頭跳動（再安營挪回原點、截圖鏡頭）就不用歷史
    if (camera.position.distanceTo(pass.prevPos) > 25) pillarUniforms.uHistOK.value = 0
    pass.prevPos.copy(camera.position)
    pillarUniforms.uRes.value.set(w, h)
    pillarUniforms.uHist.value = b.texture
    pillarUniforms.uFrame.value = pass.frame++ % 4096
    pillarUniforms.uBlend.value = THREE.MathUtils.lerp(0.08, 0.12, clock.fire)
    const prevTarget = gl.getRenderTarget()
    const prevAuto = gl.autoClear
    gl.getClearColor(clear)
    const prevAlpha = gl.getClearAlpha()
    gl.setRenderTarget(a)
    gl.setClearColor(0x000000, 0)
    gl.clear(true, false, false)
    gl.autoClear = false
    gl.render(sc, camera)
    gl.autoClear = prevAuto
    gl.setRenderTarget(prevTarget)
    gl.setClearColor(clear, prevAlpha)
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    pillarUniforms.uPrevVP.value.copy(vp)
    pillarUniforms.uHistOK.value = 1
    const cu = pass.comp.uniforms
    cu.uCloud.value = a.texture
    ;(cu.uFull.value as THREE.Vector2).copy(sz)
    ;(cu.uLow.value as THREE.Vector2).set(w, h)
    pass.idx = 1 - pass.idx
  })
  return null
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
