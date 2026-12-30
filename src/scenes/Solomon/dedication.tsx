/**
 * 獻殿的演出（代下 5:11–14；王上 8:10–11）：按 HUD 的「獻殿」或 G 鍵觸發。
 * - DedicationDriver（Canvas 內）：排程聲音（dedication-audio.ts）、到時候讓雲彩充滿殿、提供樂手動作的強度（dedLive）。
 * - GloryCloud：殿裡的雲（程序點雲：柔邊、白中帶金、緩慢翻湧），從至聖所往東漸漸充滿聖所與前廊，再從殿門湧到院子。
 * - DedicationSubs（DOM）：字幕（和合本，verses.json）。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { audio } from '../../audio'
import { input, useStore } from '../../store'
import { useShell } from '../../game/shell'
import { ALTAR, T, TY, cx, cz } from './data'
import { useS } from './state'
import { DED, DED_LINES, dedTime } from './dedication-timeline'
import { DedicationSound } from './dedication-audio'
import verses from './verses.json'

/** 每一格的演出狀態（樂手動作用） */
export const dedLive = {
  t: -1,
  /** 號舉起（0 放下、1 吹） */
  horn: 0,
  /** 鈸、琴的演奏強度 */
  play: 0,
  /** 雲彩充滿的程度 0–1 */
  fill: 0,
}

const inWin = (t: number, a: number, b: number, ramp = 0.6) => Math.max(0, Math.min(1, (t - a) / ramp, (b - t) / ramp))

export function DedicationDriver() {
  const ded = useS((s) => s.ded)
  const snd = useRef<DedicationSound | null>(null)
  const cloudSet = useRef(false)
  useEffect(() => {
    cloudSet.current = false
    if (!ded) return
    const ctx = audio.started ? audio.ctx : null
    if (ctx) {
      const s = new DedicationSound(ctx)
      // 演出的起點換成 AudioContext 的時間
      s.play(ctx.currentTime - (performance.now() / 1000 - ded) + 0.05)
      snd.current = s
    }
    audio.setDuck(0.22, 1.5)
    return () => {
      snd.current?.dispose()
      snd.current = null
      audio.setDuck(1, 3)
    }
  }, [ded])
  useEffect(() => () => {
    dedLive.t = -1
    dedLive.horn = dedLive.play = dedLive.fill = 0
  }, [])
  useFrame((_, dt) => {
    const st = useS.getState()
    const t = dedTime(st.ded)
    dedLive.t = t
    // 號：三次齊奏與合唱期間舉起
    const horn = t < 0 ? 0 : Math.max(inWin(t, DED.fanfare[0] - 0.8, DED.fanfare[2] + 2.6), inWin(t, DED.choir + 4, DED.choir + 31))
    dedLive.horn += (horn - dedLive.horn) * Math.min(1, dt * 4)
    dedLive.play = t < 0 ? 0 : inWin(t, DED.fanfare[0], DED.choir + 31, 1)
    // 雲彩
    if (t >= DED.cloud && !cloudSet.current) {
      cloudSet.current = true
      st.setCloud(true)
    }
    const want = st.cloud ? (t < 0 ? 1 : Math.min(1, Math.max(0, (t - DED.cloud) / DED.fill))) : 0
    dedLive.fill += (want - dedLive.fill) * Math.min(1, dt * 1.5)
    if (t > DED.end + 2 && st.ded) st.endDed()
    // 音量：離院子越遠越小
    if (snd.current) {
      const p = input.player
      const d = Math.hypot(p.x - cx(ALTAR.u), p.z)
      const sfx = useShell.getState().save.settings.sfx ?? 0.8
      const muted = useStore.getState().muted
      snd.current.setVolume(muted ? 0 : sfx * Math.max(0.22, Math.min(1, 1.2 - d / 240)))
    }
  })
  return null
}

/* ---------------- 雲彩 ---------------- */
const VERT = /* glsl */ `
attribute vec4 aSeed; // xyz 抖動相位, w 出現的順序（0 = 至聖所最深處）
uniform float uTime, uFill, uScale;
varying float vA;
varying float vSeed;
void main() {
  vec3 p = position;
  float t = uTime * 0.12;
  p += vec3(sin(t + aSeed.x * 6.28) * 0.9, sin(t * 0.7 + aSeed.y * 6.28) * 0.5 + uTime * 0.0, cos(t * 0.8 + aSeed.z * 6.28) * 0.9);
  // 依順序浮現（雲彩從至聖所往外湧出）
  float on = smoothstep(aSeed.w - 0.08, aSeed.w + 0.04, uFill * 1.08);
  vA = on;
  vSeed = aSeed.x;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = (3.0 + aSeed.y * 3.5) * (0.4 + 0.6 * on);
  gl_PointSize = size * uScale / max(0.5, -mv.z);
}
`
const FRAG = /* glsl */ `
uniform float uTime;
varying float vA;
varying float vSeed;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r = dot(q, q);
  if (r > 1.0 || vA < 0.01) discard;
  // 柔邊＋一點點翻湧的紋理
  float n = 0.5 + 0.5 * sin(q.x * 5.0 + vSeed * 20.0 + uTime * 0.3) * sin(q.y * 4.0 - vSeed * 13.0);
  float a = pow(1.0 - r, 1.6) * (0.55 + 0.45 * n) * vA;
  vec3 col = mix(vec3(1.0, 0.95, 0.84), vec3(1.0, 0.99, 0.96), n) * 1.35;
  gl_FragColor = vec4(col, a * 0.32);
}
`

export function GloryCloud() {
  const quality = useStore((s) => s.quality)
  const n = quality === 'low' ? 520 : 1100
  const { geo, mat } = useMemo(() => {
    let sd = 77
    const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296)
    const pos: number[] = []
    const seed: number[] = []
    const x0 = cx(T.devir[0])
    const x1 = cx(T.porch[1])
    for (let i = 0; i < n; i++) {
      let x: number
      let y: number
      let z: number
      let order: number
      if (i < n * 0.78) {
        // 殿內：至聖所 → 聖所 → 前廊
        x = x0 + r() * (x1 - x0)
        const inDevir = x < cx(0)
        const hh = inDevir ? cz(T.devirH) : cz(T.H)
        y = TY + 0.6 + r() * (hh - 1)
        z = (r() * 2 - 1) * (cz(T.half) - 0.8)
        order = ((x - x0) / (x1 - x0)) * 0.8
      } else {
        // 從殿門湧出到院子：往東、往下擴散
        const k = r()
        x = x1 + k * 22
        y = TY + 0.5 + r() * (cz(T.doorH) * (1 - k * 0.6))
        z = (r() * 2 - 1) * (cz(T.doorHalf) + k * 14)
        order = 0.8 + k * 0.2
      }
      pos.push(x, y, z)
      seed.push(r(), r(), r(), order)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, TY + 8, 0), 70)
    const m = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uTime: { value: 0 }, uFill: { value: 0 }, uScale: { value: 400 } },
      transparent: true,
      depthWrite: false,
    })
    return { geo: g, mat: m }
  }, [n])
  const light = useRef<THREE.PointLight>(null)
  const pts = useRef<THREE.Points>(null)
  useFrame((state) => {
    mat.uniforms.uTime.value = state.clock.elapsedTime
    mat.uniforms.uFill.value = dedLive.fill
    mat.uniforms.uScale.value = state.size.height * 0.9
    if (pts.current) pts.current.visible = dedLive.fill > 0.005
    // 榮光：殿裡跟著亮起來
    if (light.current) light.current.intensity = dedLive.fill * 90
  })
  return (
    <>
      <points ref={pts} geometry={geo} material={mat} frustumCulled={false} renderOrder={5} userData={{ noPathTrace: true }} />
      <pointLight ref={light} position={[cx(20), TY + 8, 0]} color="#fff1d6" intensity={0} distance={60} decay={1.4} />
    </>
  )
}

/* ---------------- 字幕 ---------------- */
const V = verses as Record<string, string>

export function DedicationSubs() {
  const ded = useS((s) => s.ded)
  const [t, setT] = useState(-1)
  useEffect(() => {
    if (!ded) {
      setT(-1)
      return
    }
    const id = setInterval(() => setT(dedTime(useS.getState().ded)), 250)
    return () => clearInterval(id)
  }, [ded])
  if (!ded || t < 0) return null
  let cur = DED_LINES[0]
  for (const l of DED_LINES) if (t >= l.t) cur = l
  const text = cur.text ?? (cur.refs ?? []).map((r) => V[r] ?? '').join('')
  const ref = cur.refs ? `代下 ${cur.refs[0].slice(2)}${cur.refs.length > 1 ? '–' + cur.refs[cur.refs.length - 1].split(':')[1] : ''}` : cur.big ? '代下 5:13' : ''
  return (
    <div key={cur.t} className={`ui sl-ded${cur.big ? ' big' : ''}`}>
      <div className="sl-ded-text">{text}</div>
      {ref && <div className="sl-ded-ref">{ref}</div>}
    </div>
  )
}
