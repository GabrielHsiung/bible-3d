/**
 * 以色列的營地（民 2–3 章）：黑山羊毛帳棚（InstancedMesh）、各支派的纛與旗號、營火與火光、仰望火柱的百姓、
 * 拔營時帳棚收起、百姓按次序起行（民 10:14–28）、蒙著藍色毯子的約櫃在雲下前頭（民 10:33；4:5–6）、吹銀號的祭司（民 10:2–8）。
 * 每一類是一個 draw call；位置在 CPU 更新（只在拔營動畫的時候）。
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { goatMaps } from '../../pbr'
import { useStore } from '../../store'
import { Person, STYLES, type Action } from '../../components/Person'
import { HERO_FIRE, campLayout, court, type Layout } from './layout'
import { MARCH_D, MARCH_W, clock, usePillar } from './state'
import { PILLAR } from './pillar'

const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** 梯形速度曲線：前後 8% 加減速、中間等速（等速時腿的擺動頻率固定，看起來是在走路，不是在滑） */
function travel(u: number) {
  if (u <= 0) return 0
  if (u >= 1) return 1
  const a = 0.08
  const v = 1 / (1 - a)
  if (u < a) return (0.5 * v * u * u) / a
  if (u > 1 - a) return 1 - (0.5 * v * (1 - u) * (1 - u)) / a
  return v * (u - a / 2)
}
/** 第 i 個人（或帳棚）在行進中的進度 0–1（次序越後面越晚出發） */
export function marchProg(order: number, delay: number) {
  return travel((clock.march - order * 3.1 - delay * 2.6) / MARCH_W)
}

/* ---------------- 帳棚 ---------------- */
function tentGeometry() {
  const g = new THREE.PlaneGeometry(2, 1.6, 8, 5)
  g.rotateX(-Math.PI / 2)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const u = (z + 0.8) / 1.6
    const prof = u < 0.55 ? 0.03 + 0.75 * Math.sin(((u / 0.55) * Math.PI) / 2) : 0.78 - ((u - 0.55) / 0.45) * 0.2
    const peak = Math.cos((x * Math.PI) / 0.66) ** 2
    const sag = (1 - peak) * 0.1 * Math.min(1, u * 2)
    const side = 1 - sm(0.8, 1, Math.abs(x)) * 0.95
    const wr = Math.sin(x * 23 + z * 9) * 0.012
    pos.setY(i, Math.max(0.01, (prof - sag + wr) * side))
  }
  g.computeVertexNormals()
  const parts: THREE.BufferGeometry[] = [g]
  for (const px of [-0.66, 0, 0.66]) {
    const pole = new THREE.CylinderGeometry(0.012, 0.014, 0.58, 4, 1, true)
    pole.translate(px, 0.29, 0.8)
    parts.push(pole)
  }
  return mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!
}

const m4 = new THREE.Matrix4()
const q4 = new THREE.Quaternion()
const v3 = new THREE.Vector3()
const s3 = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

function Tents({ L }: { L: Layout }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geo = useMemo(tentGeometry, [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ ...goatMaps([3, 2]), roughness: 1, side: THREE.DoubleSide }), [])
  const last = useRef(-1)
  const write = (fold: number, hidden: boolean) => {
    const m = ref.current
    if (!m) return
    L.tents.forEach((t, i) => {
      const f = sm(0, 1, fold * 1.7 - t.delay * 0.7)
      const k = hidden ? 0 : 1
      s3.set(t.s * (1 - 0.62 * f) * k, 2.3 * (1 - 0.86 * f) * k + 1e-4, t.s * (1 - 0.55 * f) * k)
      m4.compose(v3.set(t.x, 0, t.z), q4.setFromAxisAngle(UP, t.r), s3)
      m.setMatrixAt(i, m4)
    })
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }
  useEffect(() => {
    const m = ref.current
    if (!m) return
    const c = new THREE.Color()
    L.tents.forEach((t, i) => {
      // 黑山羊毛：深淺不一，少數是褪色的褐色；利未人的帳棚稍淺
      const lv = t.g >= 12
      c.setRGB(1, 1, 1).multiplyScalar(lv ? 1.25 + t.dark * 0.2 : 0.8 + t.dark * 0.45)
      if (t.dark > 0.82) c.setRGB(1.5, 1.25, 1.0)
      m.setColorAt(i, c)
    })
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    last.current = -1
  }, [L])
  useFrame(() => {
    const j = usePillar.getState().journey
    const hidden = j === 'march' || j === 'stop'
    const key = hidden ? 2 : clock.fold
    if (key === last.current) return
    last.current = key
    write(clock.fold, hidden)
  })
  return <instancedMesh ref={ref} args={[geo, mat, L.tents.length]} castShadow receiveShadow frustumCulled={false} />
}

function TentColliders({ L }: { L: Layout }) {
  // 拔營、行進時帳棚收起來了：碰撞也拿掉（跟著隊伍走的時候不會撞到看不見的牆）
  const j = usePillar((s) => s.journey)
  if (j === 'march' || j === 'stop') return null
  return (
    <RigidBody type="fixed" colliders={false}>
      {L.tents.map((t, i) => (
        <CuboidCollider key={i} args={[t.s * 0.95, 1, t.s * 0.75]} position={[t.x, 1, t.z]} rotation={[0, t.r, 0]} />
      ))}
    </RigidBody>
  )
}

/* ---------------- 纛與旗號 ---------------- */
function flagMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFT = flagTime
    sh.vertexShader = 'uniform float uFT;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
float ph = float(gl_InstanceID) * 1.7;
float w = sin(position.x * 4.5 - uFT * 3.2 + ph) * 0.11 + sin(position.x * 9.0 - uFT * 5.1 + ph) * 0.035;
transformed.z += w * position.x;
transformed.y -= position.x * position.x * 0.05;`,
    )
  }
  m.customProgramCacheKey = () => 'pillarFlag'
  return m
}
const flagTime = { value: 0 }

function Banners({ L }: { L: Layout }) {
  const flags = useRef<THREE.InstancedMesh>(null)
  const poles = useRef<THREE.InstancedMesh>(null)
  const flagGeo = useMemo(() => new THREE.PlaneGeometry(1, 0.66, 8, 2).translate(0.5, 0, 0), [])
  const poleGeo = useMemo(() => new THREE.CylinderGeometry(0.035, 0.045, 1, 5).translate(0, 0.5, 0), [])
  const fMat = useMemo(flagMaterial, [])
  const pMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#5a4630', roughness: 0.9 }), [])
  const all = useMemo(
    () => [
      ...L.banners.map((b) => ({ x: b.x, z: b.z, r: b.r, color: b.color, h: b.big ? 10 : 6.5, w: b.big ? 3.6 : 2.4 })),
      ...L.pennants.map((p) => ({ x: p.x, z: p.z, r: p.r, color: p.color, h: 3.2, w: 0.95 })),
    ],
    [L],
  )
  const last = useRef(-1)
  useEffect(() => {
    const c = new THREE.Color()
    all.forEach((b, i) => {
      c.set(b.color)
      flags.current?.setColorAt(i, c)
    })
    if (flags.current?.instanceColor) flags.current.instanceColor.needsUpdate = true
    last.current = -1
  }, [all])
  useFrame(() => {
    flagTime.value = clock.time
    const j = usePillar.getState().journey
    // 拔營時旗號跟著各支派走（纛在每一營的前頭）
    const moving = j === 'march' || j === 'stop'
    const key = moving ? clock.march : -2
    if (key === last.current) return
    last.current = key
    const f = flags.current
    const p = poles.current
    if (!f || !p) return
    all.forEach((b, i) => {
      const g = i < L.banners.length ? L.banners[i].g : -1
      const order = g >= 0 ? (g < 12 ? [0, 0, 0, 2, 2, 2, 4, 4, 4, 5, 5, 5][g] : 1) : 0
      const dx = moving && g >= 0 ? MARCH_D * marchProg(order, 0) : 0
      const k = moving && g < 0 ? 0 : 1
      m4.compose(v3.set(b.x + dx, 0, b.z), q4.setFromAxisAngle(UP, b.r), s3.set(k, b.h * k + 1e-4, k))
      p.setMatrixAt(i, m4)
      m4.compose(v3.set(b.x + dx, (b.h - b.w * 0.33) * k, b.z), q4.setFromAxisAngle(UP, b.r), s3.set(b.w * k + 1e-4, b.w * k + 1e-4, b.w * k + 1e-4))
      f.setMatrixAt(i, m4)
    })
    f.instanceMatrix.needsUpdate = true
    p.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <instancedMesh ref={flags} args={[flagGeo, fMat, all.length]} castShadow frustumCulled={false} />
      <instancedMesh ref={poles} args={[poleGeo, pMat, all.length]} castShadow frustumCulled={false} />
    </>
  )
}

/* ---------------- 營火（shader 火焰看板＋地上的火光） ---------------- */
const flameVert = /* glsl */ `
varying vec2 vUv; varying float vPh;
void main(){
  vUv = uv;
  vPh = float(gl_InstanceID) * 3.17;
  vec3 c = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float s = length(instanceMatrix[0].xyz);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  right = normalize(vec3(right.x, 0.0, right.z));
  vec3 wp = c + right * position.x * s + vec3(0.0, position.y * s, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`
const flameFrag = /* glsl */ `
uniform float uT, uI;
varying vec2 vUv; varying float vPh;
float hh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float vn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec2 uv = vUv;
  float n = vn(vec2(uv.x * 4.0 + vPh, uv.y * 3.0 - uT * 3.4 + vPh)) * 0.6 + vn(vec2(uv.x * 9.0 - vPh, uv.y * 7.0 - uT * 6.0)) * 0.4;
  float w = abs(uv.x - 0.5) * (1.0 + uv.y * 2.2) + (n - 0.5) * 0.28 * uv.y;
  float body = smoothstep(0.42, 0.02, w) * smoothstep(1.0, 0.25, uv.y + (n - 0.5) * 0.35) * smoothstep(0.0, 0.08, uv.y);
  float core = smoothstep(0.2, 0.0, w) * smoothstep(0.65, 0.05, uv.y);
  vec3 c = mix(vec3(1.4, 0.32, 0.04), vec3(3.2, 1.7, 0.5), core);
  gl_FragColor = vec4(c * body * uI, 1.0);
}`
const glowFrag = /* glsl */ `
uniform float uT, uI;
varying vec2 vUv; varying float vPh;
void main(){
  float r = length(vUv - 0.5) * 2.0;
  float fl = 0.85 + 0.15 * sin(uT * 9.0 + vPh) * sin(uT * 5.3 + vPh * 2.0);
  float g = exp(-r * r * 5.0) * (1.0 - smoothstep(0.85, 1.0, r));
  gl_FragColor = vec4(vec3(1.0, 0.42, 0.12) * g * uI * fl, 1.0);
}`
const glowVert = /* glsl */ `
varying vec2 vUv; varying float vPh;
void main(){ vUv = uv; vPh = float(gl_InstanceID) * 3.17; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`

function CampFires({ L }: { L: Layout }) {
  const fl = useRef<THREE.InstancedMesh>(null)
  const gw = useRef<THREE.InstancedMesh>(null)
  const logs = useRef<THREE.InstancedMesh>(null)
  const flameGeo = useMemo(() => new THREE.PlaneGeometry(0.7, 1.3).translate(0, 0.62, 0), [])
  const glowGeo = useMemo(() => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0.04, 0), [])
  const logGeo = useMemo(() => {
    const parts = [0, 1, 2].map((i) => new THREE.CylinderGeometry(0.05, 0.06, 0.7, 4).rotateZ(Math.PI / 2 - 0.25).rotateY((i * Math.PI * 2) / 3).translate(0, 0.08, 0).toNonIndexed())
    const ring = new THREE.TorusGeometry(0.42, 0.09, 3, 8).rotateX(Math.PI / 2).toNonIndexed()
    return mergeGeometries([...parts, ring])!
  }, [])
  const u = useMemo(() => ({ uT: { value: 0 }, uI: { value: 1 } }), [])
  const fMat = useMemo(() => new THREE.ShaderMaterial({ vertexShader: flameVert, fragmentShader: flameFrag, uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }), [u])
  const gu = useMemo(() => ({ uT: u.uT, uI: { value: 1 } }), [u])
  const gMat = useMemo(() => new THREE.ShaderMaterial({ vertexShader: glowVert, fragmentShader: glowFrag, uniforms: gu, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }), [gu])
  const lMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3a2a20', roughness: 1, emissive: '#ff4a10', emissiveIntensity: 0.2 }), [])
  useEffect(() => {
    L.fires.forEach((f, i) => {
      m4.compose(v3.set(f.x, 0, f.z), q4.identity(), s3.set(f.s, f.s, f.s))
      fl.current?.setMatrixAt(i, m4)
      logs.current?.setMatrixAt(i, m4)
      m4.compose(v3.set(f.x, 0, f.z), q4.identity(), s3.set(7 * f.s, 1, 7 * f.s))
      gw.current?.setMatrixAt(i, m4)
    })
    for (const r of [fl, gw, logs]) {
      if (!r.current) continue
      r.current.instanceMatrix.needsUpdate = true
      r.current.computeBoundingSphere()
    }
  }, [L])
  useFrame(() => {
    const j = usePillar.getState().journey
    // 黃昏生火、夜裡最旺、清早只剩炭火；拔營時熄掉
    const lit = j === 'camped' || j === 'lift' ? Math.max(0.12, 1 - clock.day * 0.85) : j === 'pitch' ? 0.12 : 0
    u.uT.value = clock.time
    u.uI.value = lit * 1.15
    gu.uI.value = lit * 0.55 * (1 - clock.day * 0.9)
    lMat.emissiveIntensity = lit * 0.6
    if (fl.current) fl.current.visible = lit > 0.01
    if (gw.current) gw.current.visible = lit > 0.01 && clock.day < 0.9
    if (logs.current) logs.current.visible = j !== 'march' && j !== 'stop'
  })
  return (
    <>
      <instancedMesh ref={logs} args={[logGeo, lMat, L.fires.length]} receiveShadow frustumCulled={false} />
      <instancedMesh ref={gw} args={[glowGeo, gMat, L.fires.length]} renderOrder={2} frustumCulled={false} userData={{ noPathTrace: true }} />
      <instancedMesh ref={fl} args={[flameGeo, fMat, L.fires.length]} renderOrder={3} frustumCulled={false} userData={{ noPathTrace: true }} />
    </>
  )
}

/* ---------------- 百姓（InstancedMesh，兩級 LOD） ---------------- */
/**
 * 人形分部位（頂點屬性 aPart）：0 身體與袍子（下襬走路時前後擺）、±1 左右腿（繞髖擺）、±2 左右手臂（繞肩擺、或舉手）、3 頭與頭巾（繞頸後仰）。
 * 每個實例的 aAnim = (走路幅度, 步伐相位, 抬頭仰望, 舉手)：走路的相位在 CPU 依實際移動距離累積（步幅 1.4 m 一個循環），
 * 所以速度快的時候腿也擺得快，不會滑行；頂點 shader 依相位擺動。
 * 近處（high 75 m／medium 60 m／low 40 m 以內、數量有上限）用細的模型；其餘用粗的模型。
 */
type Part = [THREE.BufferGeometry, number, [number, number, number], number]
function finishParts(parts: Part[]) {
  for (const [g, skin, col, part] of parts) {
    const n = g.attributes.position.count
    const c = new Float32Array(n * 3)
    const k = new Float32Array(n)
    const pa = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      c[i * 3] = col[0]
      c[i * 3 + 1] = col[1]
      c[i * 3 + 2] = col[2]
      k[i] = skin
      pa[i] = part
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    g.setAttribute('aSkin', new THREE.BufferAttribute(k, 1))
    g.setAttribute('aPart', new THREE.BufferAttribute(pa, 1))
    g.deleteAttribute('uv')
    if (g.index) throw new Error('indexed')
  }
  const m = mergeGeometries(parts.map((p) => p[0]))!
  m.computeVertexNormals()
  return m
}
const ni = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g)

function figureGeo(fine: boolean) {
  const seg = fine ? 14 : 7
  // 袍子到小腿中段（看得到走路時的腿與涼鞋）
  const prof: [number, number][] = fine
    ? [
        [0.001, 0.3],
        [0.27, 0.31],
        [0.255, 0.5],
        [0.235, 0.78],
        [0.2, 0.96],
        [0.215, 1.02],
        [0.205, 1.08],
        [0.225, 1.22],
        [0.235, 1.3],
        [0.2, 1.38],
        [0.11, 1.44],
        [0.05, 1.47],
        [0.001, 1.47],
      ]
    : [
        [0.001, 0.3],
        [0.27, 0.31],
        [0.24, 0.7],
        [0.205, 1.06],
        [0.225, 1.3],
        [0.13, 1.43],
        [0.001, 1.47],
      ]
  const robe = ni(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), seg))
  robe.scale(1, 1, 0.74)
  const parts: Part[] = [[robe, 0, [1, 1, 1], 0]]
  if (fine) {
    // 腰帶
    const belt = ni(new THREE.TorusGeometry(0.205, 0.022, 3, 12).rotateX(Math.PI / 2).scale(1, 1, 0.74).translate(0, 1.0, 0))
    parts.push([belt, 0.5, [0.45, 0.32, 0.2], 0])
  }
  for (const sd of [-1, 1]) {
    // 腿（藏在袍子裡，只露出小腿）與涼鞋
    const leg = ni(new THREE.CylinderGeometry(0.06, 0.05, 0.82, fine ? 6 : 3).translate(sd * 0.1, 0.41, 0))
    parts.push([leg, 1, [0.69, 0.48, 0.33], sd])
    const foot = ni(new THREE.BoxGeometry(0.09, 0.05, 0.24, 1, 1, 1).translate(sd * 0.1, 0.025, 0.05))
    parts.push([foot, 0.35, [0.38, 0.27, 0.18], sd])
    // 手臂（袖子）與手
    const arm = ni(new THREE.CylinderGeometry(0.058, 0.075, 0.62, fine ? 6 : 4).translate(0, -0.31, 0).rotateZ(sd * 0.12).translate(sd * 0.235, 1.34, 0.02))
    parts.push([arm, 0, [0.85, 0.85, 0.85], sd * 2])
    if (fine) {
      const hand = ni(new THREE.SphereGeometry(0.045, 5, 4).translate(sd * 0.235 + sd * 0.075, 0.71, 0.02))
      parts.push([hand, 1, [0.69, 0.48, 0.33], sd * 2])
    }
  }
  const head = ni(new THREE.SphereGeometry(0.1, fine ? 10 : 5, fine ? 7 : 4).scale(0.95, 1.12, 1).translate(0, 1.56, 0.015))
  parts.push([head, 1, [0.69, 0.48, 0.33], 3])
  const hood = ni(new THREE.SphereGeometry(0.13, fine ? 10 : 6, fine ? 5 : 3, 0, Math.PI * 2, 0, Math.PI * 0.6).translate(0, 1.57, -0.02))
  parts.push([hood, 0.6, [0.86, 0.8, 0.68], 3])
  if (fine) {
    // 頭巾垂到肩後
    const drape = ni(new THREE.CylinderGeometry(0.13, 0.19, 0.26, 10, 1, true, Math.PI * 0.35, Math.PI * 1.3).translate(0, 1.42, -0.02))
    parts.push([drape, 0.6, [0.86, 0.8, 0.68], 3])
    // 鬍子（只是一塊深色）
    const beard = ni(new THREE.SphereGeometry(0.065, 6, 4).scale(1, 1.1, 0.6).translate(0, 1.48, 0.075))
    parts.push([beard, 0.25, [0.16, 0.12, 0.1], 3])
  }
  return finishParts(parts)
}

const crowdTime = { value: 0 }
function crowdMaterial(key: string) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'attribute float aSkin;\nattribute float aPart;\nattribute vec4 aAnim;\n' +
      sh.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
  float cwS = sin(aAnim.y);
  float cwSide = sign(aPart);
  float cwAp = abs(aPart);
  float cwAng = 0.0;
  vec3 cwPiv = vec3(0.0);
  if (cwAp > 0.5 && cwAp < 1.5) { cwPiv = vec3(0.0, 0.84, 0.0); cwAng = cwSide * cwS * 0.5 * aAnim.x; }
  else if (cwAp > 1.5 && cwAp < 2.5) { cwPiv = vec3(cwSide * 0.235, 1.34, 0.02); cwAng = -cwSide * cwS * 0.42 * aAnim.x - 2.55 * aAnim.w; }
  else if (cwAp > 2.5) { cwPiv = vec3(0.0, 1.43, 0.0); cwAng = -0.55 * aAnim.z; }
  float cwC = cos(cwAng), cwN = sin(cwAng);
  objectNormal = vec3(objectNormal.x, objectNormal.y * cwC - objectNormal.z * cwN, objectNormal.y * cwN + objectNormal.z * cwC);`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
  if (cwAp < 0.5) {
    // 袍子下襬：左右兩邊跟著腿前後擺
    float hk = clamp((0.8 - transformed.y) / 0.5, 0.0, 1.0);
    transformed.z += cwS * clamp(transformed.x * 6.0, -1.0, 1.0) * 0.08 * aAnim.x * hk;
  }
  {
    vec3 cwD = transformed - cwPiv;
    transformed = cwPiv + vec3(cwD.x, cwD.y * cwC - cwD.z * cwN, cwD.y * cwN + cwD.z * cwC);
  }`,
        )
        .replace(
          '#include <color_vertex>',
          `#include <color_vertex>
#ifdef USE_INSTANCING_COLOR
  vColor.rgb = mix(vColor.rgb, color.rgb, aSkin);
#endif`,
        )
  }
  m.customProgramCacheKey = () => 'pillarCrowd2' + key
  return m
}

const NEAR_D: Record<string, number> = { high: 75, medium: 60, low: 40 }
const NEAR_MAX: Record<string, number> = { high: 420, medium: 280, low: 130 }
const STRIDE = 1.4
const camV = new THREE.Vector3()

function Crowd({ L }: { L: Layout }) {
  const quality = useStore((s) => s.quality)
  const near = useRef<THREE.InstancedMesh>(null)
  const far = useRef<THREE.InstancedMesh>(null)
  const N = L.people.length
  const nearMax = Math.min(N, NEAR_MAX[quality])
  const geoN = useMemo(() => {
    const g = figureGeo(true)
    g.setAttribute('aAnim', new THREE.InstancedBufferAttribute(new Float32Array(nearMax * 4), 4))
    return g
  }, [nearMax])
  const geoF = useMemo(() => {
    const g = figureGeo(false)
    g.setAttribute('aAnim', new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4))
    return g
  }, [N])
  const matN = useMemo(() => crowdMaterial('n'), [])
  const matF = useMemo(() => crowdMaterial('f'), [])
  const st = useMemo(
    () => ({
      px: new Float32Array(N),
      pz: new Float32Array(N),
      ph: new Float32Array(N),
      wk: new Float32Array(N),
      // 夜裡的姿勢：多數抬頭仰望火柱，約四分之一舉手
      look: Float32Array.from(L.people, (_, i) => (((i * 2654435761) >>> 0) % 100 < 82 ? 0.75 + ((i * 7) % 10) * 0.025 : 0.15)),
      arms: Float32Array.from(L.people, (_, i) => (((i * 40503) >>> 0) % 100 < 24 ? 0.85 + ((i * 3) % 5) * 0.03 : 0)),
      init: false,
      camX: 1e9,
      camZ: 1e9,
      key: -99,
    }),
    [N, L],
  )
  const { hx, hz } = court(0.445)
  useEffect(() => {
    // 兩個網格的實例顏色在每次分配時才寫（實例的編號會變）
    st.init = false
    st.key = -99
  }, [L, st])
  useFrame(({ camera }, rawDt) => {
    const mN = near.current
    const mF = far.current
    if (!mN || !mF) return
    const dt = Math.max(1e-3, Math.min(rawDt, 0.1))
    crowdTime.value = clock.time
    const j = usePillar.getState().journey
    const moving = j === 'march' || j === 'stop'
    const night = THREE.MathUtils.smoothstep(clock.fire, 0.35, 0.7) * (j === 'camped' || j === 'pitch' ? 1 : 0)
    camera.getWorldPosition(camV)
    const camMoved = Math.hypot(camV.x - st.camX, camV.z - st.camZ) > 3
    const key = Math.round(night * 20)
    if (!moving && !camMoved && key === st.key && st.init) return
    st.key = key
    st.camX = camV.x
    st.camZ = camV.z
    const nd2 = NEAR_D[quality] ** 2
    const aN = geoN.attributes.aAnim as THREE.InstancedBufferAttribute
    const aF = geoF.attributes.aAnim as THREE.InstancedBufferAttribute
    const bN = aN.array as Float32Array
    const bF = aF.array as Float32Array
    let iN = 0
    let iF = 0
    const col = new THREE.Color()
    for (let i = 0; i < N; i++) {
      const p = L.people[i]
      let x = p.x
      let z = p.z
      let r = p.r
      if (moving) {
        const pr = marchProg(p.order, p.delay)
        x += MARCH_D * pr
        if (pr > 0 && pr < 1) r = Math.PI / 2 + Math.sin(i) * 0.12
        // 經過會幕原來的位置時往兩邊讓開（平滑地讓）
        if (Math.abs(z) < hz + 4) {
          const k = 1 - sm(hx, hx + 10, Math.abs(x))
          z += (z >= 0 ? 1 : -1) * (hz + 5 - Math.abs(z)) * k
        }
      }
      // 走路的相位：依實際走過的距離累積
      if (st.init) {
        const d = Math.hypot(x - st.px[i], z - st.pz[i])
        const v = d / dt
        st.ph[i] = (st.ph[i] + (d / STRIDE) * Math.PI * 2) % (Math.PI * 200)
        st.wk[i] += (Math.min(1, v / 0.9) - st.wk[i]) * Math.min(1, dt * 6)
      }
      st.px[i] = x
      st.pz[i] = z
      const wk = moving ? st.wk[i] : 0
      const y = Math.abs(Math.sin(st.ph[i])) * 0.035 * wk
      q4.setFromAxisAngle(UP, r)
      if (night > 0) q4.multiply(LEAN_S[Math.min(4, Math.round(night * 4))])
      m4.compose(v3.set(x, y, z), q4, s3.set(p.h, p.h, p.h))
      const dx = x - camV.x
      const dz = z - camV.z
      const isNear = iN < nearMax && dx * dx + dz * dz < nd2
      const look = night * st.look[i]
      const arms = night * st.arms[i]
      col.setHex(p.color)
      if (isNear) {
        mN.setMatrixAt(iN, m4)
        mN.setColorAt(iN, col)
        bN[iN * 4] = wk
        bN[iN * 4 + 1] = st.ph[i]
        bN[iN * 4 + 2] = look
        bN[iN * 4 + 3] = arms
        iN++
      } else {
        mF.setMatrixAt(iF, m4)
        mF.setColorAt(iF, col)
        bF[iF * 4] = wk
        bF[iF * 4 + 1] = st.ph[i]
        bF[iF * 4 + 2] = look
        bF[iF * 4 + 3] = arms
        iF++
      }
    }
    st.init = true
    mN.count = iN
    mF.count = iF
    for (const [m, a] of [
      [mN, aN],
      [mF, aF],
    ] as const) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
      a.needsUpdate = true
    }
  })
  return (
    <>
      <instancedMesh ref={near} args={[geoN, matN, nearMax]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={far} args={[geoF, matF, N]} castShadow receiveShadow frustumCulled={false} />
    </>
  )
}

/** 夜裡仰望火柱：身體微微後仰（分 5 級，跟著火柱的程度） */
const LEAN_S = [0, 0.25, 0.5, 0.75, 1].map((k) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.07 * k))

/* ---------------- 近處的人物（程序蒙皮人物） ---------------- */
const HEROES: { at: [number, number]; style: keyof typeof STYLES; seed: number; day: Action; night: Action }[] = [
  { at: [-1.6, -0.6], style: 'israelite1', seed: 811, day: 'talk', night: 'pray' },
  { at: [-1.2, 1.2], style: 'woman', seed: 813, day: 'idle', night: 'pray' },
  { at: [0.2, 1.7], style: 'child', seed: 815, day: 'idle', night: 'idle' },
  { at: [1.5, 0.9], style: 'elder', seed: 817, day: 'staff', night: 'pray' },
  { at: [1.4, -1.1], style: 'israelite3', seed: 819, day: 'talk', night: 'kneel' },
  { at: [-0.2, -1.7], style: 'woman2', seed: 821, day: 'sit', night: 'pray' },
]
function Hero({ i }: { i: number }) {
  const h = HEROES[i]
  const g = useRef<THREE.Group>(null)
  const speed = useRef(0)
  const act = useRef<Action>(h.day)
  const x = HERO_FIRE[0] + h.at[0]
  const z = HERO_FIRE[1] + h.at[1]
  // 面向西邊的火柱（夜間）、白天面向營火
  const yaw = Math.atan2(PILLAR.x - x, PILLAR.z - z)
  const lastX = useRef(x)
  useFrame((_, rawDt) => {
    const dt = Math.max(1e-3, Math.min(rawDt, 0.1))
    const j = usePillar.getState().journey
    const m = g.current
    if (!m) return
    if (j === 'march' || j === 'stop') {
      // 起行：出生點營火旁的這一家人也跟著猶大營走（跟著隊伍走時就在玩家旁邊）
      const nx = x + MARCH_D * marchProg(0, 0.15 + i * 0.12)
      speed.current = Math.min(4.5, Math.abs(nx - lastX.current) / dt)
      lastX.current = nx
      m.position.set(nx, 0, z)
      m.rotation.y = speed.current > 0.05 ? Math.PI / 2 : m.rotation.y
      act.current = speed.current > 0.05 ? 'walk' : 'idle'
      return
    }
    speed.current = 0
    lastX.current = x
    m.position.set(x, 0, z)
    m.rotation.y = yaw
    act.current = j === 'lift' || j === 'strike' ? 'idle' : clock.fire > 0.45 ? h.night : h.day
  })
  return (
    <group ref={g} position={[x, 0, z]} rotation={[0, yaw, 0]}>
      <Person style={STYLES[h.style]} seed={h.seed} speedRef={speed} actionRef={act} detail="auto" />
    </group>
  )
}

/** 吹銀號的兩個祭司（民 10:8：亞倫子孫作祭司的要吹這號），站在院子門口 */
function Trumpeter({ C, side }: { C: number; side: 1 | -1 }) {
  const g = useRef<THREE.Group>(null)
  const speed = useRef(0)
  const act = useRef<Action>('idle')
  useFrame(() => {
    const st = usePillar.getState()
    if (g.current) g.current.visible = st.journey !== 'march' && st.journey !== 'stop'
    act.current = st.journey === 'lift' || (st.journey === 'strike' && clock.jt < 6) ? 'trumpet' : 'idle'
  })
  return (
    <group ref={g} position={[50 * C + 3.2, 0, side * 2.2]} rotation={[0, Math.PI / 2, 0]}>
      <Person style={STYLES.priest} seed={side > 0 ? 31 : 37} speedRef={speed} actionRef={act} detail="high" />
    </group>
  )
}

/** 約櫃蒙著藍色毯子、穿上槓，由四個哥轄人抬著，走在雲下的前頭（民 4:5–6、15；10:33） */
function ArkBearers({ C }: { C: number }) {
  const g = useRef<THREE.Group>(null)
  const speeds = useRef([0, 0, 0, 0].map(() => ({ current: 0 })))
  const acts = useRef([0, 0, 0, 0].map(() => ({ current: 'walk' as Action })))
  const blue = useMemo(() => new THREE.MeshStandardMaterial({ color: '#21468c', roughness: 0.9 }), [])
  const pole = useMemo(() => new THREE.MeshStandardMaterial({ color: '#9a7a3a', roughness: 0.6, metalness: 0.4 }), [])
  const L = 2.5 * C
  const W = 1.5 * C
  useFrame((_, dt) => {
    const j = usePillar.getState().journey
    const on = j === 'march' || j === 'stop'
    if (!g.current) return
    g.current.visible = on
    if (!on) return
    const pr = marchProg(0, 0)
    const x = -25 * C + 30 + (MARCH_D - 30 + 25 * C - 12) * pr
    // 速度用實際移動的距離（時間壓縮時腳步也跟著快，不會滑）
    const v = Math.min(4.5, Math.abs(x - g.current.position.x) / Math.max(1e-3, Math.min(dt, 0.1)))
    g.current.position.set(x, 0, 0)
    speeds.current.forEach((s) => (s.current = v))
    acts.current.forEach((a) => (a.current = v > 0 ? 'walk' : 'idle'))
  })
  return (
    <group ref={g} visible={false}>
      <group position={[0, 1.08, 0]}>
        <mesh material={blue} castShadow position={[0, 0.02, 0]}>
          <boxGeometry args={[L + 0.08, W * 1.05, W + 0.1]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} material={pole} position={[0, -W * 0.3, s * (W / 2 + 0.06)]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.025, 0.025, L + 2.2, 6]} />
          </mesh>
        ))}
      </group>
      {[
        [-(L / 2 + 0.75), -1],
        [-(L / 2 + 0.75), 1],
        [L / 2 + 0.75, -1],
        [L / 2 + 0.75, 1],
      ].map(([px, s], i) => (
        <group key={i} position={[px, 0, s * (W / 2 + 0.06)]} rotation={[0, Math.PI / 2, 0]}>
          <Person style={STYLES.levite} seed={41 + i} speedRef={speeds.current[i]} actionRef={acts.current[i]} detail="auto" />
        </group>
      ))}
    </group>
  )
}

/* ---------------- 掛載 ---------------- */
export function Camp({ C }: { C: number }) {
  const quality = useStore((s) => s.quality)
  const L = useMemo(() => campLayout(C, quality), [C, quality])
  return (
    <group>
      <Tents L={L} />
      <TentColliders L={L} />
      <Banners L={L} />
      <CampFires L={L} />
      <Crowd L={L} />
      {HEROES.map((_, i) => (
        <Hero key={i} i={i} />
      ))}
      <HeroFire />
      <Trumpeter C={C} side={1} />
      <Trumpeter C={C} side={-1} />
      <ArkBearers C={C} />
    </group>
  )
}

/** 出生點旁的營火：真的點光源（近景才看得到火光在人身上晃） */
function HeroFire() {
  const light = useRef<THREE.PointLight>(null)
  const fl = useRef<THREE.Mesh>(null)
  const u = useMemo(() => ({ uT: { value: 0 }, uI: { value: 1 } }), [])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: `varying vec2 vUv; varying float vPh; void main(){ vUv = uv; vPh = 1.3; vec3 c = (modelMatrix * vec4(0.0,0.0,0.0,1.0)).xyz; vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); vec3 wp = c + right * position.x * 1.4 + vec3(0.0, position.y * 1.4 + 0.85, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); }`,
        fragmentShader: flameFrag,
        uniforms: u,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        toneMapped: false,
      }),
    [u],
  )
  useFrame(() => {
    const j = usePillar.getState().journey
    const lit = j === 'march' || j === 'stop' ? 0 : Math.max(0.15, 1 - clock.day * 0.85)
    const t = clock.time
    u.uT.value = t
    u.uI.value = lit * 1.2
    if (light.current) {
      light.current.intensity = lit * 9 * (0.85 + 0.15 * Math.sin(t * 11) * Math.sin(t * 7.3))
      light.current.position.set(HERO_FIRE[0] + Math.sin(t * 5) * 0.05, 0.9, HERO_FIRE[1])
    }
    if (fl.current) fl.current.visible = lit > 0.01
  })
  return (
    <>
      <mesh ref={fl} position={[HERO_FIRE[0], 0, HERO_FIRE[1]]} material={mat} frustumCulled={false} renderOrder={3} userData={{ noPathTrace: true, noPillarShadow: true }}>
        <planeGeometry args={[0.7, 1.3]} />
      </mesh>
      <pointLight ref={light} color="#ff8a3a" intensity={0} distance={14} decay={2} />
    </>
  )
}
