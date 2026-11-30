/**
 * 逾越節的人群聲（程序合成）：多聲部的人聲嗡嗡（帶通噪聲＋隨機起伏）、偶爾的羊叫、鴿子咕咕、錢幣叮噹、遠處的號角。
 * 掛在共用的 AudioContext（src/audio）上；音量跟著玩家離人群、市集的距離變化。
 */
import { audio } from '../../audio'

type V3 = { x: number; y: number; z: number }

export class CrowdSound {
  private ctx: AudioContext
  private out: GainNode
  private babble: GainNode[] = []
  private srcs: AudioScheduledSourceNode[] = []
  private next = { sheep: 2, dove: 1, coin: 1.5, horn: 25 }
  private noise: AudioBuffer

  constructor(ctx: AudioContext) {
    this.ctx = ctx
    this.out = ctx.createGain()
    this.out.gain.value = 0
    this.out.connect(ctx.destination)
    const len = ctx.sampleRate * 3
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    // 粉紅噪聲
    let b0 = 0
    let b1 = 0
    let b2 = 0
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1
      b0 = 0.997 * b0 + w * 0.029
      b1 = 0.985 * b1 + w * 0.032
      b2 = 0.95 * b2 + w * 0.048
      d[i] = (b0 + b1 + b2 + w * 0.02) * 2.2
    }
    // 人聲共振峰附近的四條帶通
    for (const [f, q] of [
      [420, 3],
      [900, 4],
      [1500, 5],
      [2500, 6],
    ]) {
      const src = ctx.createBufferSource()
      src.buffer = this.noise
      src.loop = true
      src.playbackRate.value = 0.9 + Math.random() * 0.2
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = f
      bp.Q.value = q
      const g = ctx.createGain()
      g.gain.value = 0.2
      src.connect(bp).connect(g).connect(this.out)
      src.start(ctx.currentTime + Math.random() * 0.5, Math.random() * 2)
      this.srcs.push(src)
      this.babble.push(g)
    }
  }

  private env(g: GainNode, t: number, a: number, peak: number, r: number) {
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(peak, t + a)
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + r)
  }

  private panned(pos: V3, gain: number) {
    const p = this.ctx.createPanner()
    p.panningModel = 'equalpower'
    p.distanceModel = 'inverse'
    p.refDistance = 4
    p.rolloffFactor = 1.2
    p.positionX.value = pos.x
    p.positionY.value = pos.y
    p.positionZ.value = pos.z
    const g = this.ctx.createGain()
    g.gain.value = gain
    g.connect(p).connect(this.out)
    return g
  }

  private sheep(t: number, pos: V3) {
    const o = this.ctx.createOscillator()
    o.type = 'sawtooth'
    const base = 260 + Math.random() * 120
    o.frequency.setValueAtTime(base, t)
    o.frequency.linearRampToValueAtTime(base * 0.86, t + 0.7)
    const lfo = this.ctx.createOscillator()
    lfo.frequency.value = 7 + Math.random() * 3
    const lg = this.ctx.createGain()
    lg.gain.value = base * 0.05
    lfo.connect(lg).connect(o.frequency)
    const f = this.ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = 1100
    f.Q.value = 2
    const g = this.ctx.createGain()
    this.env(g, t, 0.06, 0.35, 0.75)
    o.connect(f).connect(g).connect(this.panned(pos, 0.5))
    o.start(t)
    lfo.start(t)
    o.stop(t + 0.9)
    lfo.stop(t + 0.9)
  }

  private dove(t: number, pos: V3) {
    for (let k = 0; k < 3; k++) {
      const o = this.ctx.createOscillator()
      o.type = 'sine'
      const t0 = t + k * 0.42
      o.frequency.setValueAtTime(430, t0)
      o.frequency.exponentialRampToValueAtTime(340, t0 + 0.32)
      const g = this.ctx.createGain()
      this.env(g, t0, 0.05, 0.12, 0.3)
      o.connect(g).connect(this.panned(pos, 0.6))
      o.start(t0)
      o.stop(t0 + 0.4)
    }
  }

  private coin(t: number, pos: V3) {
    const n = 2 + Math.floor(Math.random() * 4)
    for (let k = 0; k < n; k++) {
      const o = this.ctx.createOscillator()
      o.type = 'sine'
      const t0 = t + k * (0.05 + Math.random() * 0.08)
      o.frequency.value = 3200 + Math.random() * 2200
      const g = this.ctx.createGain()
      this.env(g, t0, 0.002, 0.06, 0.18)
      o.connect(g).connect(this.panned(pos, 0.5))
      o.start(t0)
      o.stop(t0 + 0.25)
    }
  }

  /** 遠處祭司吹的號（銀號；米示拿〈住棚節〉5:5 說殿中每天吹號）——低調的長音 */
  private horn(t: number, pos: V3) {
    for (const [f, d] of [
      [466, 0],
      [466, 1.4],
      [622, 2.2],
    ]) {
      const o = this.ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = f
      const lp = this.ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 1800
      const g = this.ctx.createGain()
      this.env(g, t + d, 0.12, 0.08, 1.1)
      o.connect(lp).connect(g).connect(this.panned(pos, 0.7))
      o.start(t + d)
      o.stop(t + d + 1.4)
    }
  }

  /** 每幀：density 0–1 是附近的人群密度、market 0–1 是離市集多近 */
  update(dt: number, player: V3, density: number, inTunnel: boolean, volume: number) {
    const t = this.ctx.currentTime
    this.out.gain.setTargetAtTime(volume * (0.35 + density * 0.65), t, 0.6)
    for (const g of this.babble) if (Math.random() < dt * 2) g.gain.setTargetAtTime(0.08 + Math.random() * 0.25 * (inTunnel ? 1.4 : 1), t, 0.25)
    const n = this.next
    n.sheep -= dt
    n.dove -= dt
    n.coin -= dt
    n.horn -= dt
    const market = Math.max(0, 1 - Math.hypot(player.x - 60, player.z - 160) / 90)
    if (n.sheep < 0) {
      n.sheep = 2 + Math.random() * 6
      this.sheep(t + 0.05, { x: 80 + Math.random() * 25, y: 0.6, z: 154 + Math.random() * 10 })
    }
    if (n.dove < 0) {
      n.dove = 2 + Math.random() * 5
      this.dove(t + 0.05, { x: 56 + Math.random() * 8, y: 1, z: 160 })
    }
    if (n.coin < 0) {
      n.coin = market > 0.3 ? 0.8 + Math.random() * 2 : 4
      this.coin(t + 0.05, { x: 24 + Math.random() * 16, y: 0.7, z: 166.5 })
    }
    if (n.horn < 0) {
      n.horn = 45 + Math.random() * 40
      this.horn(t + 0.1, { x: 40, y: 12, z: 0 })
    }
  }

  dispose() {
    for (const s of this.srcs) {
      try {
        s.stop()
      } catch {
        /* 已停止 */
      }
    }
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2)
    setTimeout(() => this.out.disconnect(), 800)
  }
}

/** 共用音效引擎啟動後才建立 */
export function crowdContext() {
  return audio.started ? audio.ctx : null
}
