/**
 * 程序音效（Web Audio，不載入音檔）：
 * - 兩枝銀號（民 10:2）：直管自然號的泛音列；先一聲長音（招聚），再一串短促的「大聲」（民 10:5–6，叫眾營起行）。
 * - 火柱的低沉轟鳴：夜裡越靠近越大聲。
 * 音量跟著設定的音效音量；音訊沒啟動或靜音時什麼都不做。
 */
import { audio } from '../../audio'
import { impulseResponse, noiseBuffer } from '../../audio/dsp'
import { useStore } from '../../store'
import { useShell } from '../../game/shell'

let ctxRef: AudioContext | null = null
let out: GainNode | null = null
let rev: GainNode | null = null
let roar: { g: GainNode; f: BiquadFilterNode } | null = null

function ready(): AudioContext | null {
  const ctx = audio.ctx
  if (!ctx || ctx.state !== 'running' || useStore.getState().muted) return null
  if (ctxRef !== ctx) {
    ctxRef = ctx
    out = ctx.createGain()
    out.connect(ctx.destination)
    const conv = ctx.createConvolver()
    conv.buffer = impulseResponse(ctx, 3.6, 2.2, { predelay: 0.06, damp: 0.6 })
    rev = ctx.createGain()
    rev.gain.value = 0.55
    rev.connect(conv).connect(out)
    // 火的轟鳴：棕噪聲 → 低通，循環播放
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer(ctx, 4, 'brown')
    src.loop = true
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 220
    const g = ctx.createGain()
    g.gain.value = 0
    src.connect(f).connect(g).connect(out)
    g.connect(rev)
    src.start()
    roar = { g, f }
  }
  out!.gain.value = useShell.getState().save.settings.sfx
  return ctx
}

/** 一枝號吹一個音（自然號：鋸齒＋方波，濾波器隨氣息打開，帶一點顫音與氣聲） */
function blow(ctx: AudioContext, t: number, hz: number, dur: number, gain: number, detune: number, pan: number) {
  const o1 = ctx.createOscillator()
  const o2 = ctx.createOscillator()
  o1.type = 'sawtooth'
  o2.type = 'square'
  o1.frequency.value = hz
  o2.frequency.value = hz * 2
  o1.detune.value = detune
  o2.detune.value = detune + 4
  // 吹奏開始時音高從下方滑上來
  o1.frequency.setValueAtTime(hz * 0.94, t)
  o1.frequency.exponentialRampToValueAtTime(hz, t + 0.07)
  const vib = ctx.createOscillator()
  vib.frequency.value = 5.2
  const vg = ctx.createGain()
  vg.gain.value = 0
  vg.gain.setValueAtTime(0, t)
  vg.gain.linearRampToValueAtTime(dur > 0.6 ? 6 : 0, t + Math.min(dur, 0.8))
  vib.connect(vg).connect(o1.detune)
  const m2 = ctx.createGain()
  m2.gain.value = 0.22
  const f = ctx.createBiquadFilter()
  f.type = 'lowpass'
  f.Q.value = 1.2
  f.frequency.setValueAtTime(500, t)
  f.frequency.exponentialRampToValueAtTime(3600, t + 0.06)
  f.frequency.exponentialRampToValueAtTime(2400, t + Math.max(0.1, dur))
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.035)
  g.gain.setValueAtTime(gain, t + Math.max(0.04, dur - 0.06))
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05)
  const p = ctx.createStereoPanner()
  p.pan.value = pan
  o1.connect(f)
  o2.connect(m2).connect(f)
  f.connect(g).connect(p)
  p.connect(out!)
  p.connect(rev!)
  // 氣聲
  const nb = ctx.createBufferSource()
  nb.buffer = noiseBuffer(ctx, Math.min(1.5, dur + 0.1), 'white')
  const nf = ctx.createBiquadFilter()
  nf.type = 'bandpass'
  nf.frequency.value = hz * 3
  nf.Q.value = 2
  const ng = ctx.createGain()
  ng.gain.setValueAtTime(gain * 0.25, t)
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.12)
  nb.connect(nf).connect(ng).connect(p)
  for (const o of [o1, o2, vib]) {
    o.start(t)
    o.stop(t + dur + 0.1)
  }
  nb.start(t)
}

/** 長音（tekiah）：兩枝號齊吹 */
export function trumpetCall() {
  const ctx = ready()
  if (!ctx) return
  const t = ctx.currentTime + 0.05
  const G = 392
  for (const [d, pan] of [
    [-5, -0.35],
    [6, 0.35],
  ] as const) {
    blow(ctx, t, G / 1.5, 0.35, 0.09, d, pan)
    blow(ctx, t + 0.38, G, 2.6, 0.12, d, pan)
  }
}

/** 「吹出大聲」（teruah）：一串短促的音，最後一個長音 */
export function trumpetAlarm() {
  const ctx = ready()
  if (!ctx) return
  const t0 = ctx.currentTime + 0.05
  const G = 392
  const seq = [G, G * 1.25, G, G * 1.25, G, G * 1.25, G, G * 1.25, G * 1.5]
  seq.forEach((hz, i) => {
    const last = i === seq.length - 1
    for (const [d, pan] of [
      [-5, -0.35],
      [6, 0.35],
    ] as const)
      blow(ctx, t0 + i * 0.16, hz, last ? 1.4 : 0.11, 0.1, d, pan)
  })
}

/** 每幀：火柱的轟鳴音量（fire 0–1、離火柱的距離） */
export function updateRoar(fire: number, dist: number) {
  const ctx = ready()
  if (!ctx || !roar) return
  const k = fire * Math.min(1, 160 / Math.max(dist, 40))
  roar.g.gain.setTargetAtTime(k * 0.22, ctx.currentTime, 0.4)
  roar.f.frequency.setTargetAtTime(140 + k * 220, ctx.currentTime, 0.4)
}

export function stopRoar() {
  if (roar && ctxRef) roar.g.gain.setTargetAtTime(0, ctxRef.currentTime, 0.2)
}
