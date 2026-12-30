/**
 * 獻殿的聲音（代下 5:12–14），全部程序合成：
 * - 一百二十個祭司吹號：每個號角信號用 6 支微走音、微時差的銀號（鋸齒波＋濾波器開口）齊奏，只吹自然泛音（主音、五度、八度）。
 * - 鈸：高通雜訊＋不和諧的金屬泛音，長餘響；瑟與琴：撥弦（三角波＋快速衰減）琶音。
 * - 合唱「耶和華本為善，他的慈愛永遠長存」（希伯來文 Hodu l'Adonai ki tov, ki le'olam chasdo）：
 *   十多個鋸齒波人聲（微走音、各自的顫音）→ 三個共振峰帶通，依每個音節的母音移動共振峰、音節開頭短暫收音（子音）；
 *   領唱一句、眾人應一句，重複三次；另一組高八度的聲部同唱。
 * - 雲彩充滿殿：低沉的轟鳴與明亮的長音和聲慢慢升起。
 * 時間軸由 dedication-timeline.ts 的 DED 定義；這裡在開始時一次排程到未來。
 */
import { DED } from './dedication-timeline'

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
const rand = (a: number, b: number) => a + Math.random() * (b - a)

/** D 米索利地亞（D E F♯ G A B C） */
const SCALE = [0, 2, 4, 5, 7, 9, 10]
const ROOT = 50 // D3
const deg = (d: number) => {
  const o = Math.floor(d / 7)
  return ROOT + o * 12 + SCALE[((d % 7) + 7) % 7]
}

const FORMANT: Record<string, [number, number, number]> = {
  a: [730, 1090, 2440],
  e: [530, 1840, 2480],
  i: [300, 2200, 2950],
  o: [570, 840, 2410],
  u: [320, 870, 2240],
}

/** 一句：音節（母音、音級、拍數） */
type Syl = [string, number, number]
const CALL: Syl[] = [
  ['o', 0, 1], // ho
  ['u', 1, 1], // du
  ['a', 2, 1], // la
  ['o', 3, 1], // do
  ['a', 4, 2.5], // nai
  ['i', 3, 1], // ki
  ['o', 2, 3], // tov
]
const RESPONSE: Syl[] = [
  ['i', 4, 1], // ki
  ['e', 4, 1], // le
  ['o', 5, 1], // o
  ['a', 4, 1.5], // lam
  ['a', 3, 1], // chas
  ['o', 0, 3.5], // do
]

export class DedicationSound {
  private ctx: AudioContext
  private out: GainNode
  private verb: ConvolverNode
  private noise: AudioBuffer
  private nodes: AudioScheduledSourceNode[] = []

  constructor(ctx: AudioContext) {
    this.ctx = ctx
    this.out = ctx.createGain()
    this.out.gain.value = 0
    this.out.connect(ctx.destination)
    // 院子裡的回響：短的殘響（石牆）
    this.verb = ctx.createConvolver()
    const sr = ctx.sampleRate
    const len = Math.floor(sr * 2.4)
    const ir = ctx.createBuffer(2, len, sr)
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2)
    }
    this.verb.buffer = ir
    const wet = ctx.createGain()
    wet.gain.value = 0.32
    this.verb.connect(wet).connect(this.out)
    const n = Math.floor(sr * 2)
    this.noise = ctx.createBuffer(1, n, sr)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
  }

  /** 總音量（依玩家離院子的距離、音效音量設定） */
  setVolume(v: number) {
    this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.4)
  }

  private bus(gain: number, pan = 0) {
    const g = this.ctx.createGain()
    g.gain.value = gain
    let last: AudioNode = g
    if ('createStereoPanner' in this.ctx) {
      const p = this.ctx.createStereoPanner()
      p.pan.value = pan
      g.connect(p)
      last = p
    }
    last.connect(this.out)
    last.connect(this.verb)
    return g
  }

  private track<T extends AudioScheduledSourceNode>(n: T) {
    this.nodes.push(n)
    return n
  }

  /** 一支號吹一個音 */
  private trumpet(t: number, midi: number, dur: number, vel: number, dest: AudioNode) {
    const ctx = this.ctx
    const f = midiHz(midi)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = 2
    lp.frequency.setValueAtTime(f * 1.3, t)
    lp.frequency.linearRampToValueAtTime(f * 8, t + 0.06)
    lp.frequency.setTargetAtTime(f * 4.5, t + 0.09, 0.25)
    lp.frequency.setTargetAtTime(f * 1.4, t + dur, 0.05)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(0.05 * vel, t + 0.045)
    env.gain.setTargetAtTime(0.036 * vel, t + 0.05, 0.18)
    env.gain.setTargetAtTime(0.0001, t + dur, 0.06)
    lp.connect(env).connect(dest)
    const o = this.track(ctx.createOscillator())
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(f * 0.96, t)
    o.frequency.exponentialRampToValueAtTime(f, t + 0.05)
    o.detune.value = rand(-14, 14)
    o.connect(lp)
    o.start(t)
    o.stop(t + dur + 0.4)
  }

  /** 號角信號：6 支號齊奏（代表一百二十個祭司），結尾鈸 */
  private fanfare(t: number, call: number[][]) {
    const beat = 0.3
    for (let k = 0; k < 6; k++) {
      const dest = this.bus(1, [-0.6, -0.35, -0.1, 0.1, 0.35, 0.6][k])
      let at = t + k * 0.011 + rand(0, 0.012)
      for (const [iv, len] of call) {
        this.trumpet(at, ROOT + iv, len * beat * 0.93, k === 0 ? 1 : 0.7, dest)
        at += len * beat
      }
    }
    const total = call.reduce((a, c) => a + c[1], 0) * beat
    this.cymbal(t + total - 2.5 * beat, 1)
    this.cymbal(t + total + 0.1, 0.8)
    return total
  }

  private cymbal(t: number, vel: number) {
    const ctx = this.ctx
    const dest = this.bus(1, rand(-0.3, 0.3))
    const n = this.track(ctx.createBufferSource())
    n.buffer = this.noise
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 4200
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.12 * vel, t + 0.003)
    g.gain.exponentialRampToValueAtTime(0.0005, t + 2.2)
    n.connect(hp).connect(g).connect(dest)
    n.start(t, Math.random())
    n.stop(t + 2.3)
    for (const fr of [3170, 4420, 5930, 7610]) {
      const o = this.track(ctx.createOscillator())
      o.type = 'square'
      o.frequency.value = fr * rand(0.97, 1.03)
      const og = ctx.createGain()
      og.gain.setValueAtTime(0.008 * vel, t)
      og.gain.exponentialRampToValueAtTime(0.0002, t + 1.3)
      o.connect(og).connect(hp)
      o.start(t)
      o.stop(t + 1.4)
    }
  }

  /** 瑟與琴的一個撥弦 */
  private pluck(t: number, midi: number, vel: number, dest: AudioNode) {
    const ctx = this.ctx
    const o = this.track(ctx.createOscillator())
    o.type = 'triangle'
    o.frequency.value = midiHz(midi)
    const o2 = this.track(ctx.createOscillator())
    o2.type = 'sawtooth'
    o2.frequency.value = midiHz(midi) * 1.002
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(midiHz(midi) * 6, t)
    lp.frequency.exponentialRampToValueAtTime(midiHz(midi) * 1.5, t + 0.6)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.05 * vel, t + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0003, t + 1.6)
    const g2 = ctx.createGain()
    g2.gain.value = 0.25
    o.connect(g)
    o2.connect(g2).connect(g)
    g.connect(lp).connect(dest)
    for (const x of [o, o2]) {
      x.start(t)
      x.stop(t + 1.7)
    }
  }

  /** 合唱：voices 個人聲，octave 是整體移調（半音） */
  private choir(t: number, lines: Syl[][], beat: number, voices: number, octave: number, gain: number, pan: number) {
    const ctx = this.ctx
    const dest = this.bus(gain, pan)
    const mixIn = ctx.createGain()
    mixIn.gain.value = 0
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 110
    mixIn.connect(hp)
    const bps = [0, 1, 2].map((i) => {
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.Q.value = [6, 8, 10][i]
      const g = ctx.createGain()
      g.gain.value = [1, 0.7, 0.35][i]
      hp.connect(bp).connect(g).connect(dest)
      return bp
    })
    const oscs: OscillatorNode[] = []
    for (let v = 0; v < voices; v++) {
      const o = this.track(ctx.createOscillator())
      o.type = 'sawtooth'
      o.detune.value = rand(-18, 18)
      // 各自的顫音
      const lfo = this.track(ctx.createOscillator())
      lfo.frequency.value = rand(4.2, 5.6)
      const la = ctx.createGain()
      la.gain.value = rand(6, 14)
      lfo.connect(la).connect(o.detune)
      const g = ctx.createGain()
      g.gain.value = 1 / voices
      o.connect(g).connect(mixIn)
      oscs.push(o)
      lfo.start(t)
    }
    let at = t
    for (const line of lines) {
      for (const [vow, d, len] of line) {
        const f = midiHz(deg(d) + octave)
        for (const o of oscs) {
          o.frequency.setTargetAtTime(f * rand(0.997, 1.003), at + rand(0, 0.03), 0.03)
        }
        const F = FORMANT[vow]
        bps.forEach((bp, i) => bp.frequency.setTargetAtTime(F[i] * (octave > 6 ? 1.08 : 1), at, 0.05))
        // 子音：音節開頭短暫收音
        mixIn.gain.setTargetAtTime(0.35, at, 0.015)
        mixIn.gain.setTargetAtTime(1, at + 0.06, 0.04)
        at += len * beat
      }
      // 句尾換氣
      mixIn.gain.setTargetAtTime(0.0001, at - 0.18, 0.08)
      at += beat * 1.2
      mixIn.gain.setTargetAtTime(1, at - 0.05, 0.05)
    }
    mixIn.gain.setTargetAtTime(0.0001, at - beat, 0.3)
    for (const o of oscs) {
      o.start(t)
      o.stop(at + 1.5)
    }
    return at - t
  }

  /** 雲彩：低沉的轟鳴＋明亮的長音和聲 */
  private glory(t: number, dur: number) {
    const ctx = this.ctx
    const dest = this.bus(1, 0)
    const n = this.track(ctx.createBufferSource())
    n.buffer = this.noise
    n.loop = true
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 140
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.35, t + 6)
    g.gain.setTargetAtTime(0.0001, t + dur - 4, 1.6)
    n.connect(lp).connect(g).connect(dest)
    n.start(t)
    n.stop(t + dur + 2)
    for (const [d, oct] of [
      [0, 12],
      [4, 12],
      [7, 12],
      [9, 24],
      [11, 24],
    ]) {
      const o = this.track(ctx.createOscillator())
      o.type = 'sine'
      o.frequency.value = midiHz(ROOT + oct + d)
      const og = ctx.createGain()
      og.gain.setValueAtTime(0, t)
      og.gain.linearRampToValueAtTime(0.018, t + 9)
      og.gain.setTargetAtTime(0.0001, t + dur - 3, 1.8)
      o.connect(og).connect(dest)
      o.start(t)
      o.stop(t + dur + 2)
    }
  }

  /** 從現在起播放整段（start = 演出開始的 ctx 時間，可在過去：只排程還沒到的部分） */
  play(start: number) {
    const now = this.ctx.currentTime
    const at = (s: number) => start + s
    const ok = (s: number) => at(s) >= now - 0.05
    const C1 = [[0, 1], [0, 0.5], [7, 0.5], [12, 2.5]]
    const C2 = [[7, 1], [12, 1], [7, 0.5], [12, 3]]
    const C3 = [[0, 0.5], [0, 0.5], [0, 0.5], [7, 1.5], [12, 1], [7, 0.5], [12, 3.5]]
    for (const [s, c] of [
      [DED.fanfare[0], C1],
      [DED.fanfare[1], C2],
      [DED.fanfare[2], C3],
    ] as const)
      if (ok(s)) this.fanfare(at(s), c as unknown as number[][])
    // 合唱（三遍），瑟與琴伴奏、句尾號角與鈸
    const beat = 0.46
    if (ok(DED.choir)) {
      const lines = [CALL, RESPONSE, CALL, RESPONSE, CALL, RESPONSE]
      this.choir(at(DED.choir), lines, beat, 14, 0, 0.55, -0.15)
      // 高八度的聲部（較小聲）
      this.choir(at(DED.choir), lines, beat, 8, 12, 0.2, 0.2)
      const lineLen = (l: Syl[]) => (l.reduce((a, s) => a + s[2], 0) + 1.2) * beat
      let tt = at(DED.choir)
      const harp = this.bus(1, 0.35)
      for (const l of lines) {
        const L = lineLen(l)
        // 琴：每拍一個和弦音（主音和弦琶音）
        for (let b = 0; b < L / beat - 1; b++) this.pluck(tt + b * beat, deg([0, 4, 7, 9][b % 4] - 7), b % 4 === 0 ? 1 : 0.6, harp)
        if (l === RESPONSE) {
          // 應答句尾：號角長音與鈸
          for (let k = 0; k < 4; k++) this.trumpet(tt + L - beat * 4.6 + k * 0.012, ROOT + 12, beat * 3.2, 0.7, this.bus(1, (k - 1.5) * 0.3))
          this.cymbal(tt + L - beat * 4.6, 0.9)
        }
        tt += L
      }
    }
    if (ok(DED.cloud)) this.glory(at(DED.cloud), DED.end - DED.cloud)
  }

  /** 停止並釋放 */
  dispose() {
    const t = this.ctx.currentTime
    this.out.gain.setTargetAtTime(0, t, 0.3)
    setTimeout(() => {
      for (const n of this.nodes)
        try {
          n.stop()
        } catch {
          /* 已停止 */
        }
      this.out.disconnect()
    }, 1500)
  }
}
