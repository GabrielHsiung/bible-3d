/**
 * 曠野的乾草叢與荊棘灌木（西乃的稀疏植被：偏黃、灰綠，一叢一叢）。
 *
 * 做法（每種植物只有 1 個 draw call）：
 * - 幾何只有一份（一叢草／一棵灌木），用 InstancedBufferGeometry 複製幾千份。
 * - 「跟著鏡頭的無限草地」：每個副本在 [0, S)² 有固定位置，頂點 shader 把它換到離鏡頭最近的那一格，
 *   所以只需要畫鏡頭附近 S×S 的範圍；大小、朝向、有沒有長都由世界座標雜湊決定，走動時不會跳動。
 * - 分布遮罩（DataTexture，1 m 一格）：院子、帳棚、主要走道不長草。
 * - 風：多頻率擺動＋沿風向掃過的陣風（wind.ts）。
 * - 互動：角色 uniform（即時推開）＋互動貼圖（被踩倒的方向與強度，慢慢回彈）。
 * - 材質用 MeshStandardMaterial＋onBeforeCompile（吃陽光、陰影、霧），路徑追蹤拍照時隱藏（noPathTrace）。
 */
import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { campTents } from '../World'
import { mulberry } from '../../rng'
import { useStore, type Quality } from '../../store'
import { WIND, WIND_GLSL } from './wind'
import { ACTOR_GLSL, ACTOR_U, TRAIL_U } from './actors'

const lin = (hex: string) => new THREE.Color(hex).convertSRGBToLinear()

/* ---------- 幾何：一叢乾草 ---------- */
function grassTuft(seed: number) {
  const rnd = mulberry(seed)
  const pos: number[] = []
  const uv: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const base = lin('#7a6c45')
  const mid = lin('#c2b27a')
  const tip = lin('#eee0b0')
  const green = lin('#8d935a')
  const SEG = 3
  const BL = 10
  for (let b = 0; b < BL; b++) {
    const a = rnd() * Math.PI * 2
    const r0 = Math.sqrt(rnd()) * 0.06
    const bx = Math.cos(a) * r0
    const bz = Math.sin(a) * r0
    const h = 0.25 + rnd() * 0.4
    const lean = 0.2 + rnd() * 0.6
    const la = a + (rnd() - 0.5) * 0.8
    const w = 0.008 + rnd() * 0.007
    const face = la + Math.PI / 2 + (rnd() - 0.5)
    const fx = Math.cos(face)
    const fz = Math.sin(face)
    const g = rnd() < 0.3
    const v0 = pos.length / 3
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG
      const y = h * t * (1 - 0.25 * lean * t)
      const o = lean * h * t * t
      const cx = bx + Math.cos(la) * o
      const cz = bz + Math.sin(la) * o
      const ww = w * (1 - t * 0.92)
      for (const side of [-1, 1]) {
        pos.push(cx + fx * ww * side, y, cz + fz * ww * side)
        uv.push(side * 0.5 + 0.5, t)
        const c = t < 0.5 ? base.clone().lerp(mid, t * 2) : mid.clone().lerp(tip, (t - 0.5) * 2)
        if (g) c.lerp(green, 0.55 * (1 - t * 0.5))
        col.push(c.r, c.g, c.b)
      }
    }
    for (let s = 0; s < SEG; s++) {
      const a0 = v0 + s * 2
      idx.push(a0, a0 + 2, a0 + 1, a0 + 1, a0 + 2, a0 + 3)
    }
  }
  return finish(pos, uv, col, idx)
}

/* ---------- 幾何：荊棘灌木（圓頂狀、灰綠小葉、枯枝） ---------- */
function shrub(seed: number) {
  const rnd = mulberry(seed)
  const pos: number[] = []
  const uv: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const bark = lin('#5b4a3a')
  const leafA = lin('#7d8268')
  const leafB = lin('#a3a184')
  const dry = lin('#9a7f5a')
  const H = 0.75
  const quad = (p: THREE.Vector3[], c: THREE.Color[], h: number[]) => {
    const v0 = pos.length / 3
    p.forEach((q, i) => {
      pos.push(q.x, q.y, q.z)
      uv.push(i & 1, Math.min(1, h[i] / H))
      col.push(c[i].r, c[i].g, c[i].b)
    })
    idx.push(v0, v0 + 1, v0 + 2, v0 + 2, v0 + 1, v0 + 3)
  }
  const TW = 18
  for (let i = 0; i < TW; i++) {
    const az = rnd() * Math.PI * 2
    const el = 0.35 + rnd() * 1.0
    const len = 0.35 + rnd() * 0.3
    const dir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el))
    const start = new THREE.Vector3(Math.cos(az) * 0.04, 0, Math.sin(az) * 0.04)
    const end = start.clone().addScaledVector(dir, len)
    end.y = Math.min(end.y, H)
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(0.008)
    quad(
      [start.clone().sub(side), start.clone().add(side), end.clone().sub(side.clone().multiplyScalar(0.3)), end.clone().add(side.clone().multiplyScalar(0.3))],
      [bark, bark, bark, bark],
      [start.y, start.y, end.y, end.y],
    )
    const isDry = rnd() < 0.2
    const LV = 10
    for (let k = 0; k < LV; k++) {
      const t = 0.35 + 0.65 * rnd()
      const c = start.clone().lerp(end, t).add(new THREE.Vector3((rnd() - 0.5) * 0.09, (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.09))
      const s = 0.016 + rnd() * 0.014
      const u = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(s)
      const v = new THREE.Vector3(rnd() - 0.5, rnd() * 0.5, rnd() - 0.5).cross(u).normalize().multiplyScalar(s * 0.6)
      const lc = isDry ? dry : leafA.clone().lerp(leafB, rnd())
      const shade = 0.7 + 0.3 * t
      const cc = lc.clone().multiplyScalar(shade)
      const pts = [c.clone().sub(u).sub(v), c.clone().add(u).sub(v), c.clone().sub(u).add(v), c.clone().add(u).add(v)]
      quad(pts, [cc, cc, cc, cc], pts.map((p) => p.y))
    }
  }
  return finish(pos, uv, col, idx)
}

function finish(pos: number[], uv: number[], col: number[], idx: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** 幾何 → InstancedBufferGeometry：每個副本一個 aInst（[0,S) 的 x、z、亂數） */
function instanced(base: THREE.BufferGeometry, count: number, field: number, seed: number) {
  const g = new THREE.InstancedBufferGeometry()
  g.index = base.index
  for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k])
  const rnd = mulberry(seed)
  const side = Math.ceil(Math.sqrt(count))
  const cell = field / side
  const a = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const gx = i % side
    const gz = Math.floor(i / side)
    a[i * 3] = (gx + rnd()) * cell
    a[i * 3 + 1] = (gz + rnd()) * cell
    a[i * 3 + 2] = rnd()
  }
  g.setAttribute('aInst', new THREE.InstancedBufferAttribute(a, 3))
  g.instanceCount = count
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
  return g
}

/* ---------- 分布遮罩：院子、帳棚、走道不長 ---------- */
const MASK_N = 512
const MASK_SIZE = 512
function densityMask(C: number) {
  const d = new Uint8Array(MASK_N * MASK_N * 4)
  const cell = MASK_SIZE / MASK_N
  const x0 = -MASK_SIZE / 2
  const hx = 50 * C + 1.8
  const hz = 25 * C + 1.8
  for (let j = 0; j < MASK_N; j++)
    for (let i = 0; i < MASK_N; i++) {
      const x = x0 + (i + 0.5) * cell
      const z = x0 + (j + 0.5) * cell
      // 離院子越近越稀（人常走動的地方）
      const dc = Math.max(Math.abs(x) - hx, Math.abs(z) - hz)
      let v = dc < 0 ? 0 : Math.min(1, 0.25 + dc / 6)
      // 往門口的走道
      if (x > 0 && Math.abs(z) < 4.5) v *= Math.min(1, 0.1 + Math.max(0, Math.abs(z) - 1.5) / 3)
      d[(j * MASK_N + i) * 4] = v * 255
    }
  for (const t of campTents(C)) {
    const R = t.s * 1.25 + 0.6
    const i0 = Math.max(0, Math.floor((t.x - R - x0) / cell))
    const i1 = Math.min(MASK_N - 1, Math.ceil((t.x + R - x0) / cell))
    const j0 = Math.max(0, Math.floor((t.z - R - x0) / cell))
    const j1 = Math.min(MASK_N - 1, Math.ceil((t.z + R - x0) / cell))
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = x0 + (i + 0.5) * cell
        const z = x0 + (j + 0.5) * cell
        const r = Math.hypot(x - t.x, z - t.z) / R
        const k = (j * MASK_N + i) * 4
        // 帳棚邊緣反而有一圈被踩剩的草
        d[k] = Math.min(d[k], r < 0.8 ? 0 : Math.min(255, (r - 0.8) * 5 * 255))
      }
  }
  const tex = new THREE.DataTexture(d, MASK_N, MASK_N, THREE.RGBAFormat)
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

/* ---------- shader ---------- */
interface VegOpts {
  field: number
  /** 硬度：越大越不容易被風吹、被推倒 */
  stiff: number
  /** 大小倍數、出現的門檻（越大越稀） */
  scale: number
  thresh: number
  /** 叢聚雜訊的頻率 */
  patchFreq: number
  /** 植物最大高度（公尺，推彎的力臂） */
  height: number
}

const VEG_COMMON = /* glsl */ `
attribute vec3 aInst;
uniform vec2 uCenter;
uniform float uField;
uniform sampler2D uMask;
uniform vec4 uMaskRect;
uniform float uStiff;
uniform float uScaleK;
uniform float uThresh;
uniform float uPatchF;
uniform float uHgt;
${WIND_GLSL}
${ACTOR_GLSL}
vec2 gIp; float gScale; float gCy; float gSy; float gR1; float gR2;
float vh21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vvn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(vh21(i), vh21(i + vec2(1.0, 0.0)), f.x), mix(vh21(i + vec2(0.0, 1.0)), vh21(i + vec2(1.0, 1.0)), f.x), f.y);
}
void vegSetup() {
  vec2 tile = floor((uCenter - aInst.xy) / uField + 0.5);
  gIp = aInst.xy + uField * tile;
  gR1 = vh21(tile * 17.31 + aInst.z * 91.7);
  gR2 = fract(gR1 * 13.7 + aInst.z * 3.1);
  float yaw = gR1 * 6.2831;
  gCy = cos(yaw); gSy = sin(yaw);
  float mask = texture2D(uMask, (gIp - uMaskRect.xy) * uMaskRect.z).r;
  float pch = vvn(gIp * uPatchF) * 0.75 + vvn(gIp * uPatchF * 4.1 + 3.7) * 0.35;
  float keep = mask * smoothstep(uThresh, uThresh + 0.18, pch + gR2 * 0.2);
  vec2 dc = abs(gIp - uCenter);
  float edge = smoothstep(uField * 0.5, uField * 0.5 - 5.0, max(dc.x, dc.y));
  gScale = keep * edge * (0.55 + 0.9 * gR2 * gR2) * uScaleK;
  if (gScale < 0.08 * uScaleK) gScale = 0.0;
}
vec3 vegBend(vec3 lp, float w) {
  // 風：整體往下風處倒＋側向的抖動
  float g = wGust(gIp);
  float fl = sin(uWTime * 2.7 + gIp.x * 1.3 + gIp.y * 0.7 + gR1 * 6.0) * 0.6 + sin(uWTime * 5.9 + gR2 * 9.0 + lp.x * 6.0) * 0.4;
  vec2 bend = uWDir * (0.12 + 0.62 * g) + (vec2(-uWDir.y, uWDir.x) * 0.35 + uWDir * 0.25) * fl * (0.25 + 0.6 * g);
  bend /= uStiff;
  // 角色：被身體推開＋被踩倒（互動貼圖，慢慢回彈）
  vec3 tr = trailAt(gIp);
  vec2 push = actorPush(gIp + lp.xz) * 1.6 + tr.xy * tr.z * 2.2;
  bend += push / sqrt(uStiff);
  float bl = length(bend);
  if (bl > 1.25) { bend *= 1.25 / bl; bl = 1.25; }
  float h = lp.y;
  float k = w * w;
  lp.xz += bend * h * k * 1.1;
  lp.y *= 1.0 - 0.45 * min(1.0, bl * bl) * k;
  return lp;
}
`

function vegMaterial(o: VegOpts, mask: THREE.Texture, center: { value: THREE.Vector2 }) {
  const uniforms = {
    ...WIND,
    ...ACTOR_U,
    ...TRAIL_U,
    uCenter: center,
    uField: { value: o.field },
    uMask: { value: mask },
    uMaskRect: { value: new THREE.Vector4(-MASK_SIZE / 2, -MASK_SIZE / 2, 1 / MASK_SIZE, 0) },
    uStiff: { value: o.stiff },
    uScaleK: { value: o.scale },
    uThresh: { value: o.thresh },
    uPatchF: { value: o.patchFreq },
    uHgt: { value: o.height },
  }
  const transform = /* glsl */ `
  vec3 transformed = position * gScale;
  transformed = vec3(gCy * transformed.x + gSy * transformed.z, transformed.y, -gSy * transformed.x + gCy * transformed.z);
  transformed = vegBend(transformed, uv.y);
  transformed.xz += gIp;
`
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.92, metalness: 0 })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + VEG_COMMON)
      .replace('#include <color_vertex>', '#include <color_vertex>\n vegSetup();\n vColor.rgb *= 0.82 + 0.36 * gR2;')
      .replace(
        '#include <beginnormal_vertex>',
        `vec3 objectNormal = vec3(gCy * normal.x + gSy * normal.z, normal.y, -gSy * normal.x + gCy * normal.z);
  objectNormal = normalize(mix(objectNormal, vec3(0.0, 1.0, 0.0), 0.55));
  #ifdef USE_TANGENT
  vec3 objectTangent = vec3( tangent.xyz );
  #endif`,
      )
      .replace('#include <begin_vertex>', transform)
  }
  m.customProgramCacheKey = () => 'veg-main'
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide })
  depth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VEG_COMMON).replace('#include <begin_vertex>', 'vegSetup();\n' + transform)
  }
  depth.customProgramCacheKey = () => 'veg-depth'
  return { m, depth }
}

const COUNTS: Record<Quality, { grass: number; gField: number; shrub: number; sField: number }> = {
  high: { grass: 4000, gField: 72, shrub: 300, sField: 110 },
  medium: { grass: 3200, gField: 60, shrub: 220, sField: 90 },
  low: { grass: 1600, gField: 44, shrub: 120, sField: 70 },
}

export function Vegetation({ C }: { C: number }) {
  const quality = useStore((s) => s.quality)
  const q = COUNTS[quality]
  const mask = useMemo(() => densityMask(C), [C])
  const center = useMemo(() => ({ value: new THREE.Vector2() }), [])
  const grass = useMemo(() => {
    const geo = instanced(grassTuft(5), q.grass, q.gField, 11)
    const mat = vegMaterial({ field: q.gField, stiff: 1, scale: 1.5, thresh: 0.4, patchFreq: 0.09, height: 0.6 }, mask, center)
    return { geo, ...mat }
  }, [q.grass, q.gField, mask, center])
  const shrubs = useMemo(() => {
    const geo = instanced(shrub(9), q.shrub, q.sField, 23)
    const mat = vegMaterial({ field: q.sField, stiff: 3.2, scale: 1.5, thresh: 0.5, patchFreq: 0.05, height: 0.75 }, mask, center)
    return { geo, ...mat }
  }, [q.shrub, q.sField, mask, center])

  const fwd = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera }) => {
    camera.getWorldDirection(fwd)
    const l = Math.hypot(fwd.x, fwd.z) || 1
    // 草地中心往鏡頭前方偏，畫面裡的草比較多
    center.value.set(camera.position.x + (fwd.x / l) * q.gField * 0.28, camera.position.z + (fwd.z / l) * q.gField * 0.28)
  })

  return (
    <group userData={{ noPathTrace: true }}>
      <mesh geometry={grass.geo} material={grass.m} customDepthMaterial={grass.depth} frustumCulled={false} receiveShadow userData={{ noPathTrace: true }} />
      <mesh
        geometry={shrubs.geo}
        material={shrubs.m}
        customDepthMaterial={shrubs.depth}
        frustumCulled={false}
        castShadow={quality === 'high'}
        receiveShadow
        userData={{ noPathTrace: true }}
      />
    </group>
  )
}
