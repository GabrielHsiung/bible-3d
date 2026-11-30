/**
 * 沙地腳印與揚塵。
 * - 腳印：一個 InstancedMesh（最多 320 個，循環使用），貼在地面上方幾公分的貼花。
 *   fragment shader 用兩個橢圓組成涼鞋腳印的凹痕高度場（中間凹、外圈被擠出的沙堆），
 *   由高度場的梯度算出法線，依陽光方向算出明暗，再用「2× 乘法」混合疊在地面上
 *   （不改 World.tsx 的地面材質）。約 30 秒慢慢淡掉。
 * - 揚塵：跑步時腳下揚起的沙（Points，CPU 模擬 160 顆，被風吹走）。
 * 兩者都是自訂 shader，拍照時隱藏（noPathTrace）。
 */
import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { SUN } from '../World'
import { actors } from './actors'
import { WIND, gustAt } from './wind'

const MAX = 320
const FW = 0.2
const FL = 0.36

const printVert = /* glsl */ `
attribute vec4 aP;   // x, y, z, yaw
attribute vec4 aB;   // 出生時間, 左右 (-1/1), 深度, 大小
uniform float uTime;
varying vec2 vL;
varying float vFade;
varying float vSide;
varying float vDepth;
varying float vYaw;
void main() {
  float age = uTime - aB.x;
  vFade = (1.0 - smoothstep(12.0, 32.0, age)) * smoothstep(0.0, 0.15, age) * step(0.0, aB.x);
  vSide = aB.y;
  vDepth = aB.z;
  vYaw = aP.w;
  vec2 q = position.xz * aB.w;
  vL = q;
  float c = cos(aP.w), s = sin(aP.w);
  vec3 w = vec3(aP.x + q.x * c + q.y * s, aP.y, aP.z - q.x * s + q.y * c);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  if (vFade <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`
const printFrag = /* glsl */ `
uniform vec3 uSun;
varying vec2 vL;
varying float vFade;
varying float vSide;
varying float vDepth;
varying float vYaw;
float ell(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; return length(d); }
float hgt(vec2 p) {
  p.x *= vSide;
  // 腳跟＋前掌（涼鞋，前掌略往外偏）
  float e = min(ell(p, vec2(0.0, -0.085), vec2(0.040, 0.050)), ell(p, vec2(0.008, 0.035), vec2(0.048, 0.080)));
  float mid = ell(p, vec2(0.004, -0.03), vec2(0.036, 0.07));
  e = min(e, mid * 1.05);
  float dent = 1.0 - smoothstep(0.55, 1.0, e);
  // 被擠出去的一圈沙
  float rim = smoothstep(0.9, 1.15, e) * (1.0 - smoothstep(1.15, 1.75, e));
  // 腳尖踢起的沙（往前偏）
  float toe = smoothstep(0.03, 0.15, p.y) * rim;
  return -dent + rim * 0.35 + toe * 0.25;
}
void main() {
  float h = hgt(vL);
  float eps = 0.006;
  float hx = (hgt(vL + vec2(eps, 0.0)) - h) / eps;
  float hy = (hgt(vL + vec2(0.0, eps)) - h) / eps;
  float k = vDepth * 0.035;
  vec3 nl = normalize(vec3(-hx * k, 1.0, -hy * k));
  float c = cos(vYaw), s = sin(vYaw);
  vec3 n = vec3(nl.x * c + nl.z * s, nl.y, -nl.x * s + nl.z * c);
  float flat_ = max(uSun.y, 0.05);
  float lit = max(dot(n, uSun), 0.0) / flat_;
  // 凹處的沙被壓實，稍微暗一點
  float f = mix(1.0, lit, 0.85) * (1.0 - max(-h, 0.0) * 0.18 * vDepth);
  f = mix(1.0, f, vFade);
  // 邊緣淡出（不要看到方框）
  float edge = smoothstep(0.5, 0.4, abs(vL.x) / ${FW.toFixed(2)}) * smoothstep(0.5, 0.42, abs(vL.y) / ${FL.toFixed(2)});
  f = mix(1.0, f, edge);
  gl_FragColor = vec4(vec3(0.5 * clamp(f, 0.0, 1.9)), 1.0);
}
`

const dustVert = /* glsl */ `
attribute float aLife;
attribute float aSize;
uniform float uPx;
varying float vA;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float l = clamp(aLife, 0.0, 1.0);
  vA = l * (1.0 - l) * 4.0;
  gl_PointSize = aSize * (0.6 + (1.0 - l) * 1.4) * uPx / max(-mv.z, 0.1);
  if (aLife <= 0.0) gl_PointSize = 0.0;
}
`
const dustFrag = /* glsl */ `
uniform vec3 uColor;
varying float vA;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  float a = pow(1.0 - smoothstep(0.0, 1.0, r), 1.5) * vA * 0.6;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor, a);
}
`

interface Gait {
  dist: number
  side: number
  px: number
  pz: number
  init: boolean
}

const DUST = 160

export function Footprints({ C }: { C: number }) {
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  const prints = useMemo(() => {
    const base = new THREE.PlaneGeometry(FW, FL)
    base.rotateX(-Math.PI / 2)
    const g = new THREE.InstancedBufferGeometry()
    g.index = base.index
    g.setAttribute('position', base.attributes.position)
    const aP = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)
    const aB = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4).fill(-1), 4)
    aP.setUsage(THREE.DynamicDrawUsage)
    aB.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('aP', aP)
    g.setAttribute('aB', aB)
    g.instanceCount = MAX
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
    const s = SUN.clone().normalize()
    const mat = new THREE.ShaderMaterial({
      vertexShader: printVert,
      fragmentShader: printFrag,
      uniforms: { uTime: { value: 0 }, uSun: { value: s } },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.DstColorFactor,
      blendDst: THREE.SrcColorFactor,
      blendEquation: THREE.AddEquation,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      fog: false,
    })
    return { g, aP, aB, mat, next: 0 }
  }, [])

  const dust = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new THREE.BufferAttribute(new Float32Array(DUST * 3), 3)
    const life = new THREE.BufferAttribute(new Float32Array(DUST), 1)
    const sz = new THREE.BufferAttribute(new Float32Array(DUST), 1)
    pos.setUsage(THREE.DynamicDrawUsage)
    life.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', pos)
    g.setAttribute('aLife', life)
    g.setAttribute('aSize', sz)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
    const mat = new THREE.ShaderMaterial({
      vertexShader: dustVert,
      fragmentShader: dustFrag,
      uniforms: { uPx: { value: 400 }, uColor: { value: new THREE.Color('#e3d0ad').convertSRGBToLinear().multiplyScalar(1.9) } },
      transparent: true,
      depthWrite: false,
    })
    const vel = new Float32Array(DUST * 3)
    const age = new Float32Array(DUST)
    const span = new Float32Array(DUST)
    return { g, pos, life, sz, mat, vel, age, span, next: 0 }
  }, [])

  const gaits = useMemo(() => new Map<string, Gait>(), [])

  useFrame(({ clock, camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = clock.elapsedTime
    prints.mat.uniforms.uTime.value = t
    dust.mat.uniforms.uPx.value = size.height * dpr * 0.5 * (camera as THREE.PerspectiveCamera).projectionMatrix.elements[5]

    const inCourt = (x: number, z: number) => Math.abs(x) < 50 * C && Math.abs(z) < 25 * C
    const emit = (x: number, z: number, vx: number, vz: number, n: number, strength: number) => {
      for (let k = 0; k < n; k++) {
        const i = dust.next
        dust.next = (dust.next + 1) % DUST
        dust.pos.setXYZ(i, x + (Math.random() - 0.5) * 0.15, 0.04 + Math.random() * 0.05, z + (Math.random() - 0.5) * 0.15)
        const up = (0.35 + Math.random() * 0.6) * strength
        dust.vel[i * 3] = -vx * 0.18 + (Math.random() - 0.5) * 0.6 * strength
        dust.vel[i * 3 + 1] = up
        dust.vel[i * 3 + 2] = -vz * 0.18 + (Math.random() - 0.5) * 0.6 * strength
        dust.age[i] = 0
        dust.span[i] = 2.0 + Math.random() * 2.2
        dust.sz.setX(i, (0.2 + Math.random() * 0.3) * (0.6 + strength * 0.6))
      }
    }

    const seen = new Set<string>()
    for (const a of actors) {
      seen.add(a.id)
      let gt = gaits.get(a.id)
      if (!gt) {
        gt = { dist: 0, side: 1, px: a.x, pz: a.z, init: true }
        gaits.set(a.id, gt)
      }
      const d = Math.hypot(a.x - gt.px, a.z - gt.pz)
      // 瞬間移動（傳送）就重來
      if (d > 2) {
        gt.px = a.x
        gt.pz = a.z
        continue
      }
      gt.dist += d
      gt.px = a.x
      gt.pz = a.z
      const running = a.speed > 3.4
      const stride = running ? 0.95 : 0.68
      if (gt.dist >= stride && a.speed > 0.4) {
        gt.dist = 0
        gt.side = -gt.side
        const l = Math.hypot(a.vx, a.vz) || 1
        const fx = a.vx / l
        const fz = a.vz / l
        // 腳在身體左右約 0.1 m
        const x = a.x + -fz * 0.1 * gt.side + fx * 0.15
        const z = a.z + fx * 0.1 * gt.side + fz * 0.15
        const inTent = x > -30 * C && x < 0 && Math.abs(z) < 5 * C
        const y = inCourt(x, z) ? (inTent ? 0.045 : 0.085) : 0.018
        const i = prints.next
        prints.next = (prints.next + 1) % MAX
        prints.aP.setXYZW(i, x, y, z, Math.atan2(fx, fz))
        prints.aB.setXYZW(i, t, gt.side, running ? 1.3 : 1, a.player ? 1 : 0.95 + Math.random() * 0.1)
        prints.aP.needsUpdate = true
        prints.aB.needsUpdate = true
        if (running) emit(x, z, a.vx, a.vz, 9, 1)
        else if (a.player && Math.random() < 0.5) emit(x, z, a.vx, a.vz, 1, 0.35)
      }
    }
    for (const k of gaits.keys()) if (!seen.has(k)) gaits.delete(k)

    // 揚塵：被風吹走、慢慢落下
    const w = WIND.uWDir.value
    const p = dust.pos.array as Float32Array
    for (let i = 0; i < DUST; i++) {
      if (dust.age[i] >= dust.span[i]) {
        dust.life.setX(i, 0)
        continue
      }
      dust.age[i] += dt
      const g = gustAt(p[i * 3], p[i * 3 + 2], t)
      const drag = Math.exp(-dt * 2.2)
      dust.vel[i * 3] = dust.vel[i * 3] * drag + w.x * g * 1.6 * dt
      dust.vel[i * 3 + 2] = dust.vel[i * 3 + 2] * drag + w.y * g * 1.6 * dt
      dust.vel[i * 3 + 1] = dust.vel[i * 3 + 1] * drag - 0.35 * dt
      p[i * 3] += dust.vel[i * 3] * dt
      p[i * 3 + 1] = Math.max(0.02, p[i * 3 + 1] + dust.vel[i * 3 + 1] * dt)
      p[i * 3 + 2] += dust.vel[i * 3 + 2] * dt
      dust.life.setX(i, 1 - dust.age[i] / dust.span[i])
    }
    dust.pos.needsUpdate = true
    dust.life.needsUpdate = true
    dust.sz.needsUpdate = true
  })

  return (
    <group>
      <mesh geometry={prints.g} material={prints.mat} frustumCulled={false} renderOrder={1} userData={{ noPathTrace: true }} />
      <points geometry={dust.g} material={dust.mat} frustumCulled={false} renderOrder={4} userData={{ noPathTrace: true }} />
    </group>
  )
}
