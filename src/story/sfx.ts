/**
 * 故事音效（Web Audio 程序合成，不載入音檔）：羊角號、步驟完成的鐘聲、火焰騰起、流水、小鈴、章節完成。
 * 音量跟著設定的「音效音量」；音訊尚未啟動或靜音時什麼都不做。
 */
import { audio } from '../audio'
import { midiHz, noiseBuffer, pluckBuffer } from '../audio/dsp'
import { useStore } from '../store'
import { useShell } from '../game/shell'
import type { SfxId } from './types'

let bus: GainNode | null = null
let busCtx: AudioContext | null = null
let noise: AudioBuffer | null = null
const plucks = new Map<number, AudioBuffer>()

function ctxReady(): AudioContext | null {
  const ctx = audio.ctx
  if (!ctx || ctx.state !== 'running' || useStore.getState().muted) return null
  if (busCtx !== ctx) {
    busCtx = ctx
    bus = ctx.createGain()
    // 簡單的空間感：一道回授延遲
    const dl = ctx.createDelay(1)
    dl.delayTime.value = 0.23
    const fb = ctx.createGain()
    fb.gain.value = 0.28
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 1800
    bus.connect(ctx.destination)
    bus.connect(dl)
    dl.connect(lp).connect(fb).connect(dl)
    fb.connect(ctx.destination)
    noise = noiseBuffer(ctx, 3, 'pink')
  }
  bus!.gain.value = useShell.getState().save.settings.sfx
  return ctx
}

function pluck(ctx: AudioContext, m: number) {
  let b = plucks.get(m)
  if (!b) plucks.set(m, (b = pluckBuffer(ctx, midiHz(m), { bright: 0.5, t60: 2.4 })))
  return b
}

function notes(ctx: AudioContext, list: [midi: number, delay: number, vel: number][]) {
  const t = ctx.currentTime + 0.01
  for (const [m, d, v] of list) {
    const s = ctx.createBufferSource()
    s.buffer = pluck(ctx, m)
    const g = ctx.createGain()
    g.gain.value = v
    s.connect(g).connect(bus!)
    s.start(t + d)
  }
}

/** 羊角號：低音滑上五度、長音（tekiah），再三聲短音 */
function shofar(ctx: AudioContext) {
  const t0 = ctx.currentTime + 0.05
  const blow = (start: number, len: number, f0: number, f1: number, vel: number) => {
    const o = ctx.createOscillator()
    o.type = 'sawtooth'
    const o2 = ctx.createOscillator()
    o2.type = 'square'
    o.frequency.setValueAtTime(f0, start)
    o.frequency.exponentialRampToValueAtTime(f1, start + Math.min(0.35, len * 0.3))
    o.frequency.setValueAtTime(f1, start + len * 0.85)
    o.frequency.exponentialRampToValueAtTime(f1 * 0.94, start + len)
    o2.frequency.setValueAtTime(f0 * 2.003, start)
    o2.frequency.exponentialRampToValueAtTime(f1 * 2.003, start + Math.min(0.35, len * 0.3))
    const vib = ctx.createOscillator()
    vib.frequency.value = 5.2
    const vg = ctx.createGain()
    vg.gain.value = f1 * 0.008
    vib.connect(vg).connect(o.frequency)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 900
    bp.Q.value = 0.8
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(600, start)
    lp.frequency.linearRampToValueAtTime(2600, start + 0.3)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, start)
    g.gain.linearRampToValueAtTime(vel, start + 0.09)
    g.gain.setValueAtTime(vel * 0.85, start + len * 0.8)
    g.gain.linearRampToValueAtTime(0, start + len)
    const g2 = ctx.createGain()
    g2.gain.value = 0.18
    o.connect(bp)
    o2.connect(g2).connect(bp)
    bp.connect(lp).connect(g).connect(bus!)
    for (const n of [o, o2, vib]) {
      n.start(start)
      n.stop(start + len + 0.05)
    }
  }
  blow(t0, 2.8, 196, 293, 0.32)
  blow(t0 + 3.2, 0.5, 220, 293, 0.26)
  blow(t0 + 3.8, 0.5, 220, 293, 0.26)
  blow(t0 + 4.4, 1.9, 196, 293, 0.3)
}

/** 噪聲掃頻：火焰騰起（低）／流水（高） */
function swoosh(ctx: AudioContext, kind: 'fire' | 'water') {
  const t = ctx.currentTime + 0.02
  const s = ctx.createBufferSource()
  s.buffer = noise
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.Q.value = kind === 'fire' ? 0.7 : 1.6
  const g = ctx.createGain()
  if (kind === 'fire') {
    f.frequency.setValueAtTime(180, t)
    f.frequency.exponentialRampToValueAtTime(900, t + 1.2)
    f.frequency.exponentialRampToValueAtTime(260, t + 2.8)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.9, t + 0.5)
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.9)
  } else {
    f.frequency.setValueAtTime(2400, t)
    f.frequency.linearRampToValueAtTime(1500, t + 1.4)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.35, t + 0.15)
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.6)
  }
  s.connect(f).connect(g).connect(bus!)
  s.start(t)
  s.stop(t + 3)
}

export function sfx(id: SfxId) {
  const ctx = ctxReady()
  if (!ctx) return
  switch (id) {
    case 'shofar':
      return shofar(ctx)
    case 'whoosh':
      return swoosh(ctx, 'fire')
    case 'water':
      swoosh(ctx, 'water')
      return notes(ctx, [[74, 0.4, 0.12], [81, 0.5, 0.1]])
    case 'bell':
      return notes(ctx, [[86, 0, 0.12], [93, 0.08, 0.1], [86, 0.3, 0.07]])
    case 'chime':
      return notes(ctx, [[62, 0, 0.16], [69, 0.1, 0.13], [74, 0.2, 0.12]])
    case 'done':
      return notes(ctx, [[50, 0, 0.2], [57, 0.12, 0.17], [62, 0.24, 0.15], [66, 0.36, 0.14], [69, 0.48, 0.14], [74, 0.7, 0.16]])
  }
}
