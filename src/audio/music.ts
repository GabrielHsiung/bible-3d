import { midiHz, pick, pluckBuffer, rand, noiseBuffer } from './dsp'
import { THEMES, type Theme, type ThemeId } from './themes'

/**
 * 古代近東風格的生成式配樂（完全程序合成）。
 *
 * - 調式：D 弗里吉亞屬音階（Phrygian dominant / Hijaz）：D E♭ F♯ G A B♭ C
 * - 低音持續音（drone）：D 與 A／G 交替，濾波緩慢呼吸
 * - 基尼琴（kinnor）：Karplus-Strong 撥弦，隨機漫步的旋律片段、和弦掃弦、裝飾音
 * - 笛：正弦＋三角波＋帶通的氣聲雜訊，有滑音和延遲顫音
 * - 聖所：只剩像人聲合唱的 pad（鋸齒波 → 共振峰濾波），更內斂
 *
 * D-3：主題（src/audio/themes.ts）換調式與配器——第 1、2、3 章、加利利、耶路撒冷各有一套；
 *      setTheme() 淡出 → 換調 → 淡入；setCine() 是過場時的合唱鋪底；setDuck() 是載入畫面的淡出。
 *
 * 所有事件都用「排程到未來」的方式（tick(now, ahead)），
 * 所以同一份程式碼可以在 OfflineAudioContext 裡跑來驗證輸出。
 */

const SCALE = [0, 1, 4, 5, 7, 8, 10] // Phrygian dominant
const ROOT = 50 // D3

/** 第 deg 個音級（可跨八度、可為負）→ MIDI */
export function degree(deg: number, root = ROOT, scale: readonly number[] = SCALE) {
  const n = scale.length
  const o = Math.floor(deg / n)
  const i = ((deg % n) + n) % n
  return root + o * 12 + scale[i]
}

/** 聖所 pad 的和弦（音級） */
const PAD_CHORDS = [
  [-7, -3, 0, 2], // D A D F♯
  [-7, -2, 1, 3], // D B♭ E♭ G（♭II 色彩，壓在 D 上）
  [-7, -3, 0, 4], // D A D A
  [-4, -2, 1, 3], // G B♭ E♭ G
  [-7, -3, -1, 2], // D A C F♯
]

const FORMANTS = {
  ah: [700, 1150, 2600],
  oh: [450, 800, 2500],
  oo: [325, 700, 2400],
}

export class Music {
  private ctx: BaseAudioContext
  readonly out: GainNode
  private send: AudioNode
  private kinnorBus: GainNode
  private fluteBus: GainNode
  private padBus: GainNode
  private droneBus: GainNode
  private droneFilter: BiquadFilterNode
  private droneFifth: OscillatorNode[] = []
  private padOsc: OscillatorNode[][] = []
  private padFormants: BiquadFilterNode[] = []
  private noise: AudioBuffer
  private plucks = new Map<number, AudioBuffer>()
  private sacred = 0
  private th: Theme = THEMES.camp
  private cine = 0
  /** 主題轉換的推子、載入畫面的推子 */
  private fader: GainNode
  private duckG: GainNode
  private kTone: BiquadFilterNode
  private droneLow: OscillatorNode[] = []
  private droneSub: OscillatorNode | null = null
  private drumBus: GainNode
  private nextDrum = 6
  private nextTrumpet = 12
  private brassBus: GainNode
  private drumLeft = 0
  /** 換主題時，新調式的音符從這個時間之後才排程 */
  private holdUntil = 0
  // 排程狀態
  private nextKinnor = 1.2
  private nextFlute = 14
  private nextDrone = 30
  private nextPad = 0
  private padIndex = 0
  private melodyPos = 7
  private lastPhraseWasFlute = false

  constructor(ctx: BaseAudioContext, dest: AudioNode, reverbSend: AudioNode) {
    this.ctx = ctx
    this.out = ctx.createGain()
    this.out.gain.value = 0.9
    this.out.connect(dest)
    this.send = ctx.createGain()
    ;(this.send as GainNode).gain.value = 0.55
    this.out.connect(this.send)
    this.send.connect(reverbSend)

    this.noise = noiseBuffer(ctx, 3, 'white')

    // 樂器 → 主題推子 → 載入推子 → out
    this.fader = ctx.createGain()
    this.fader.gain.value = 1
    this.duckG = ctx.createGain()
    this.duckG.gain.value = 1
    this.fader.connect(this.duckG).connect(this.out)

    // 基尼琴的琴身：一點低頻共鳴、去掉刺耳的高頻
    const body = ctx.createBiquadFilter()
    body.type = 'peaking'
    body.frequency.value = 240
    body.Q.value = 1.2
    body.gain.value = 4
    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = 3800
    this.kTone = tone
    this.kinnorBus = ctx.createGain()
    this.kinnorBus.gain.value = 1
    this.kinnorBus.connect(body).connect(tone).connect(this.fader)

    this.fluteBus = ctx.createGain()
    this.fluteBus.gain.value = 1
    this.fluteBus.connect(this.fader)

    // 手鼓（tof）：低頻的「咚」＋皮面的沙沙聲
    this.drumBus = ctx.createGain()
    this.drumBus.gain.value = 0
    this.drumBus.connect(this.fader)

    // 銀號與鈸（只有主題的 trumpet／cymbal > 0 時才排程）
    this.brassBus = ctx.createGain()
    this.brassBus.gain.value = 1
    this.brassBus.connect(this.fader)

    // ---- 低音持續音 ----
    this.droneBus = ctx.createGain()
    this.droneBus.gain.value = 0.0001
    this.droneBus.gain.setTargetAtTime(0.11, ctx.currentTime + 0.1, 3)
    this.droneFilter = ctx.createBiquadFilter()
    this.droneFilter.type = 'lowpass'
    this.droneFilter.frequency.value = 420
    this.droneFilter.Q.value = 0.8
    this.droneFilter.connect(this.droneBus).connect(this.fader)
    // 濾波器緩慢呼吸
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.045
    const lfoAmt = ctx.createGain()
    lfoAmt.gain.value = 140
    lfo.connect(lfoAmt).connect(this.droneFilter.frequency)
    lfo.start()
    const mk = (type: OscillatorType, midi: number, detune: number, gain: number) => {
      const o = ctx.createOscillator()
      o.type = type
      o.frequency.value = midiHz(midi)
      o.detune.value = detune
      const g = ctx.createGain()
      g.gain.value = gain
      o.connect(g).connect(this.droneFilter)
      o.start()
      return o
    }
    this.droneLow = [mk('sawtooth', 38, -4, 0.35), mk('sawtooth', 38, 5, 0.35)] // D2
    this.droneSub = mk('sine', 26, 0, 0.9) // D1 的低沉基底
    this.droneFifth = [mk('triangle', 45, -3, 0.45), mk('sawtooth', 45, 6, 0.18)] // A2

    // ---- 聖所的「人聲」pad ----
    this.padBus = ctx.createGain()
    this.padBus.gain.value = 0
    const padIn = ctx.createGain()
    padIn.gain.value = 0.22
    const padHp = ctx.createBiquadFilter()
    padHp.type = 'highpass'
    padHp.frequency.value = 120
    padIn.connect(padHp)
    for (const f of FORMANTS.ah) {
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = f
      bp.Q.value = 5
      padHp.connect(bp).connect(this.padBus)
      this.padFormants.push(bp)
    }
    this.padBus.connect(this.fader)
    // 合唱般的顫音
    const vib = ctx.createOscillator()
    vib.frequency.value = 4.6
    const vibAmt = ctx.createGain()
    vibAmt.gain.value = 9
    vib.connect(vibAmt)
    vib.start()
    const chord = PAD_CHORDS[0]
    for (const d of chord) {
      const voice: OscillatorNode[] = []
      for (const det of [-9, 0, 8]) {
        const o = ctx.createOscillator()
        o.type = 'sawtooth'
        o.frequency.value = midiHz(degree(d))
        o.detune.value = det
        vibAmt.connect(o.detune)
        o.connect(padIn)
        o.start()
        voice.push(o)
      }
      this.padOsc.push(voice)
    }
  }

  /** 0 = 院子／營地（完整配樂），1 = 聖所（只剩 pad） */
  setSacred(v: number, t: number) {
    if (Math.abs(v - this.sacred) < 0.01) return
    this.sacred = v
    this.applyLevels(t, 1.8)
  }

  /** 過場（故事運鏡）時：琴與笛退後，合唱鋪底升起 */
  setCine(on: boolean, t: number) {
    const v = on ? 1 : 0
    if (v === this.cine) return
    this.cine = v
    this.applyLevels(t, on ? 1.6 : 2.4)
  }

  /** 載入畫面：整體淡出（0）／淡入（1） */
  setDuck(v: number, t: number, secs = 1.2) {
    this.duckG.gain.cancelScheduledValues(t)
    this.duckG.gain.setTargetAtTime(Math.max(0.0001, v), t, secs / 3)
  }

  get theme(): ThemeId {
    return this.th.id
  }

  /**
   * 換主題：先淡出（fade 秒），在靜音點換調與重新調音，再淡入。
   * instant = true 時直接換（開機、離線測試）。
   */
  setTheme(id: ThemeId, t: number, instant = false, fade = 1.8) {
    const th = THEMES[id]
    if (!th || th === this.th) return
    const g = this.fader.gain
    g.cancelScheduledValues(t)
    const at = instant ? t : t + fade
    if (!instant) {
      g.setValueAtTime(g.value, t)
      g.linearRampToValueAtTime(0.0001, at)
    }
    this.th = th
    // 新調式的音符在靜音點之後才開始
    this.holdUntil = at + 0.15
    this.nextKinnor = Math.max(this.nextKinnor, at + 0.6)
    this.nextFlute = at + rand(4, 9) * th.tempo
    this.nextPad = at
    this.nextDrum = at + 1.5
    this.drumLeft = 0
    this.nextTrumpet = at + rand(3, 6)
    this.melodyPos = 7
    // 持續音換到新的主音
    for (const o of this.droneLow) o.frequency.setValueAtTime(midiHz(th.root - 12), at)
    this.droneSub?.frequency.setValueAtTime(midiHz(th.root - 24), at)
    for (const o of this.droneFifth) o.frequency.setValueAtTime(midiHz(th.root - 5), at)
    this.applyLevels(at, instant ? 0.05 : 0.8)
    if (instant) g.setValueAtTime(1, t)
    else g.linearRampToValueAtTime(1, at + 3.2)
  }

  /** 依主題、聖所、過場算出各樂器的音量 */
  private applyLevels(t: number, tc: number) {
    const th = this.th
    const v = this.sacred
    const c = this.cine
    const k = th.kinnor * (1 - v * 0.8) * (1 - c * 0.55)
    const f = th.flute * (1 - v) * (1 - c * 0.7)
    const p = Math.min(1.2, Math.max(th.pad, v, c * 0.55))
    const d = th.drone * (0.11 - v * 0.05) * (1 + c * 0.25)
    this.kinnorBus.gain.setTargetAtTime(k, t, tc)
    this.fluteBus.gain.setTargetAtTime(f, t, tc)
    this.padBus.gain.setTargetAtTime(p, t, tc * 1.4)
    this.droneBus.gain.setTargetAtTime(d, t, tc)
    this.drumBus.gain.setTargetAtTime(th.drum * (1 - v) * (1 - c * 0.8), t, tc)
    this.brassBus.gain.setTargetAtTime((1 - v * 0.7) * (1 - c * 0.5), t, tc)
    this.droneFilter.frequency.setTargetAtTime(Math.max(160, th.droneCut - v * 180 + c * 120), t, tc)
    this.kTone.frequency.setTargetAtTime(th.bright, t, tc)
  }

  /** 主題調式的第 d 個音級 → MIDI */
  private deg(d: number) {
    return degree(d, this.th.root, this.th.scale)
  }

  /** 手鼓一擊 */
  playDrum(t: number, vel: number) {
    const ctx = this.ctx
    // 低頻的咚
    const o = ctx.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(vel > 0.7 ? 118 : 165, t)
    o.frequency.exponentialRampToValueAtTime(vel > 0.7 ? 62 : 96, t + 0.12)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.32 * vel, t + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.32)
    o.connect(g).connect(this.drumBus)
    o.start(t)
    o.stop(t + 0.36)
    // 皮面與鈴片的沙沙聲
    const n = ctx.createBufferSource()
    n.buffer = this.noise
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = vel > 0.7 ? 1800 : 3600
    bp.Q.value = 1.4
    const ng = ctx.createGain()
    ng.gain.setValueAtTime(0, t)
    ng.gain.linearRampToValueAtTime(0.09 * vel, t + 0.003)
    ng.gain.exponentialRampToValueAtTime(0.0005, t + (vel > 0.7 ? 0.16 : 0.09))
    n.connect(bp).connect(ng).connect(this.drumBus)
    n.start(t, Math.random() * 2)
    n.stop(t + 0.2)
    o.onended = () => g.disconnect()
  }

  private pluck(midi: number) {
    let b = this.plucks.get(midi)
    if (!b) {
      b = pluckBuffer(this.ctx, midiHz(midi), { bright: midi > 64 ? 0.45 : 0.6 })
      this.plucks.set(midi, b)
    }
    return b
  }

  private panned(pan: number): AudioNode {
    const ctx = this.ctx
    if (!('createStereoPanner' in ctx)) return this.kinnorBus
    const p = ctx.createStereoPanner()
    p.pan.value = pan
    p.connect(this.kinnorBus)
    return p
  }

  playKinnor(t: number, midi: number, vel: number, pan = 0) {
    const src = this.ctx.createBufferSource()
    src.buffer = this.pluck(midi)
    const g = this.ctx.createGain()
    g.gain.value = vel * 0.55
    src.connect(g).connect(this.panned(pan))
    src.start(t)
    src.onended = () => g.disconnect()
  }

  /** 笛：起音有氣聲、延遲出現的顫音、從上方鄰音滑入 */
  playFlute(t: number, midi: number, dur: number, from?: number, vel = 1) {
    const ctx = this.ctx
    const f = midiHz(midi)
    const env = ctx.createGain()
    env.gain.value = 0
    const peak = 0.075 * vel
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(peak, t + 0.28)
    env.gain.setValueAtTime(peak, t + dur - 0.1)
    env.gain.linearRampToValueAtTime(peak * 0.85, t + dur)
    env.gain.setTargetAtTime(0, t + dur, 0.22)
    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = 2600
    env.connect(tone).connect(this.fluteBus)

    const o1 = ctx.createOscillator()
    o1.type = 'sine'
    const o2 = ctx.createOscillator()
    o2.type = 'triangle'
    const g2 = ctx.createGain()
    g2.gain.value = 0.18
    for (const o of [o1, o2]) {
      const mul = o === o2 ? 2 : 1
      if (from !== undefined) {
        o.frequency.setValueAtTime(midiHz(from) * mul, t)
        o.frequency.exponentialRampToValueAtTime(f * mul, t + 0.16)
      } else o.frequency.setValueAtTime(f * mul, t)
    }
    // 延遲顫音
    const vib = ctx.createOscillator()
    vib.frequency.value = rand(4.6, 5.6)
    const vibAmt = ctx.createGain()
    vibAmt.gain.setValueAtTime(0, t)
    vibAmt.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(dur, 1.1))
    vib.connect(vibAmt)
    vibAmt.connect(o1.frequency)
    o1.connect(env)
    o2.connect(g2).connect(env)

    // 氣聲：帶通在基頻附近＋一點高頻的嘶聲
    const n = ctx.createBufferSource()
    n.buffer = this.noise
    n.loop = true
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = f
    bp.Q.value = 7
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 3000
    const nb = ctx.createGain()
    nb.gain.value = 0.55
    const nh = ctx.createGain()
    nh.gain.value = 0.05
    n.connect(bp).connect(nb).connect(env)
    n.connect(hp).connect(nh).connect(env)
    // 起音時的氣聲比較重
    const chiff = ctx.createGain()
    chiff.gain.setValueAtTime(0, t)
    chiff.gain.linearRampToValueAtTime(0.06, t + 0.04)
    chiff.gain.exponentialRampToValueAtTime(0.001, t + 0.3)
    n.connect(hp)
    hp.connect(chiff).connect(tone)

    const end = t + dur + 1.2
    for (const s of [o1, o2, vib, n]) {
      s.start(t)
      s.stop(end)
    }
    o1.onended = () => env.disconnect()
  }

  /** 排程：把 [now, now + ahead] 之間的音符都安排好 */
  tick(now: number, ahead: number) {
    const horizon = now + ahead
    const th = this.th
    // 持續音的五度：五度與四度緩慢交替
    while (this.nextDrone < horizon) {
      const t = Math.max(this.nextDrone, now, this.holdUntil)
      const toFourth = Math.random() < 0.4
      for (const o of this.droneFifth) o.frequency.setTargetAtTime(midiHz(th.root - (toFourth ? 7 : 5)), t, 4)
      this.nextDrone = t + rand(28, 55)
    }
    // pad 和弦（像合唱一樣緩慢滑動）
    while (this.nextPad < horizon) {
      const t = Math.max(this.nextPad, now)
      const chords = th.chords
      this.padIndex = (this.padIndex + 1 + Math.floor(Math.random() * 2)) % chords.length
      const chord = chords[this.padIndex]
      this.padOsc.forEach((voice, i) => voice.forEach((o) => o.frequency.setTargetAtTime(midiHz(this.deg(chord[i] ?? chord[0])), t, 1.4)))
      const base = FORMANTS[th.vowel]
      const vowel = Math.random() < 0.6 ? base : pick([FORMANTS.ah, FORMANTS.oh, FORMANTS.oo])
      this.padFormants.forEach((bp, i) => bp.frequency.setTargetAtTime(vowel[i], t, 3))
      this.nextPad = t + rand(9, 15) * Math.max(0.8, th.tempo)
    }
    while (this.nextKinnor < horizon) {
      const t = Math.max(this.nextKinnor, now, this.holdUntil)
      this.nextKinnor = this.sacred > 0.5 ? this.sacredBell(t) : this.kinnorPhrase(t)
    }
    while (this.nextFlute < horizon) {
      const t = Math.max(this.nextFlute, now, this.holdUntil)
      this.nextFlute = this.sacred > 0.5 || th.flute <= 0 ? t + 8 : this.flutePhrase(t)
    }
    // 號角齊奏（獻殿、聖殿主題才有）
    while ((th.trumpet ?? 0) > 0 && this.nextTrumpet < horizon) {
      const t = Math.max(this.nextTrumpet, now, this.holdUntil)
      this.nextTrumpet = this.sacred > 0.5 ? t + 12 : this.fanfare(t)
    }
    // 手鼓：一段 8～16 拍，再休息
    while (th.drum > 0 && th.drumPattern && this.nextDrum < horizon) {
      const t = Math.max(this.nextDrum, now, this.holdUntil)
      const beat = 0.42 * th.tempo
      if (this.drumLeft <= 0) {
        this.drumLeft = pick([8, 16, 16])
        this.nextDrum = t + (this.sacred > 0.5 ? 10 : rand(0.5, 2))
        continue
      }
      const pat = th.drumPattern
      const i = (16 - this.drumLeft) % pat.length
      const v = pat[i] * rand(0.8, 1)
      if (v > 0 && this.sacred < 0.5) this.playDrum(t, v)
      this.drumLeft--
      this.nextDrum = this.drumLeft <= 0 ? t + rand(8, 18) : t + beat
    }
  }

  /**
   * 銀號一聲：兩支微走音的鋸齒波＋濾波器「開口」包絡（銅管的亮起音）、輕微的起音音高滑入。
   * 古代的號只有自然泛音，所以只吹主音、五度、八度。
   */
  playTrumpet(t: number, midi: number, dur: number, vel = 1, pan = 0) {
    const ctx = this.ctx
    const f = midiHz(midi)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = 2.2
    lp.frequency.setValueAtTime(f * 1.2, t)
    lp.frequency.linearRampToValueAtTime(f * 7, t + 0.07)
    lp.frequency.setTargetAtTime(f * 4, t + 0.1, 0.3)
    lp.frequency.setTargetAtTime(f * 1.5, t + dur, 0.06)
    const env = ctx.createGain()
    const peak = 0.06 * vel
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(peak, t + 0.05)
    env.gain.setTargetAtTime(peak * 0.75, t + 0.06, 0.2)
    env.gain.setTargetAtTime(0.0001, t + dur, 0.07)
    const end = t + dur + 0.5
    let out: AudioNode = this.brassBus
    if ('createStereoPanner' in ctx) {
      const p = ctx.createStereoPanner()
      p.pan.value = pan
      p.connect(this.brassBus)
      out = p
    }
    lp.connect(env).connect(out)
    const oscs: OscillatorNode[] = []
    for (const det of [-7, 6]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(f * 0.97, t)
      o.frequency.exponentialRampToValueAtTime(f, t + 0.06)
      o.detune.value = det
      o.connect(lp)
      o.start(t)
      o.stop(end)
      oscs.push(o)
    }
    oscs[0].onended = () => env.disconnect()
  }

  /** 鈸：高通雜訊＋幾個不和諧的金屬泛音，長長的餘響 */
  playCymbal(t: number, vel = 1) {
    const ctx = this.ctx
    const n = ctx.createBufferSource()
    n.buffer = this.noise
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 3800
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.07 * vel, t + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0004, t + 2.4)
    n.connect(hp).connect(g).connect(this.brassBus)
    n.start(t, Math.random() * 0.5)
    n.stop(t + 2.5)
    for (const fr of [3140, 4410, 5870]) {
      const o = ctx.createOscillator()
      o.type = 'square'
      o.frequency.value = fr * rand(0.98, 1.02)
      const og = ctx.createGain()
      og.gain.setValueAtTime(0.006 * vel, t)
      og.gain.exponentialRampToValueAtTime(0.0002, t + 1.4)
      o.connect(og).connect(hp)
      o.start(t)
      o.stop(t + 1.5)
    }
    n.onended = () => g.disconnect()
  }

  /** 號角齊奏：一段號角信號（主音—五度—八度），結尾一擊鈸 */
  private fanfare(t: number) {
    const th = this.th
    const r = th.root
    const vel = th.trumpet ?? 0
    const beat = 0.32 * th.tempo
    const calls = [
      [[0, 1], [0, 0.5], [7, 0.5], [12, 2.5]],
      [[7, 1], [12, 1], [7, 0.5], [12, 3]],
      [[0, 0.5], [0, 0.5], [0, 0.5], [7, 1.5], [12, 3]],
    ]
    const call = pick(calls)
    let at = t
    for (const [iv, len] of call) {
      // 兩、三支號一起吹（代下 5:12 有一百二十個祭司吹號）：微小的時間差與聲像
      for (let k = 0; k < 3; k++) this.playTrumpet(at + k * 0.012, r + iv, len * beat * 0.92, vel * (k ? 0.6 : 1), [-0.35, 0.3, 0][k])
      at += len * beat
    }
    if ((th.cymbal ?? 0) > 0) {
      this.playCymbal(at - 2.5 * beat, th.cymbal)
      this.playCymbal(at + 0.5 * beat, (th.cymbal ?? 0) * 0.7)
    }
    const gap = th.trumpetGap ?? [20, 40]
    return at + rand(gap[0], gap[1])
  }

  /** 聖所裡偶爾一聲高音的泛音撥弦，像遠處的鐘 */
  private sacredBell(t: number) {
    this.playKinnor(t, this.deg(pick([7, 9, 11, 14])), 0.35, rand(-0.4, 0.4))
    return t + rand(7, 13)
  }

  private kinnorPhrase(t: number) {
    const th = this.th
    const beat = rand(0.72, 0.95) * th.tempo
    const kind = Math.random()
    const reg = th.register
    let time = t
    // 明亮的主題：偶爾一聲高音的鐘
    if (Math.random() < th.bells) this.playKinnor(time + beat * 2, this.deg(pick([14, 16, 18])), 0.3, rand(-0.5, 0.5))
    // 每段開頭有低音
    if (Math.random() < 0.7) this.playKinnor(time, this.deg(pick([-7, -7, -3, -4]) + Math.min(0, reg)), 0.8, -0.2)
    if (kind < th.strum) {
      // 掃弦：和弦由低到高
      const chord = pick([
        [0, 2, 4, 7],
        [0, 4, 7, 9],
        [-3, 0, 2, 4],
        [1, 3, 5, 8],
      ])
      chord.forEach((d, i) => this.playKinnor(time + i * 0.07 * th.tempo, this.deg(d + reg), 0.6 - i * 0.05, -0.3 + i * 0.2))
      return time + beat * 4 + rand(2, 5) * th.rest
    }
    // 旋律：在音階上隨機漫步，最後停在穩定的音（D、A、高 D）
    const len = 4 + Math.floor(Math.random() * 5)
    let pos = this.melodyPos
    for (let i = 0; i < len; i++) {
      const step = pick([-1, -1, 1, 1, 1, -2, 2, 0, -1, 3, -3])
      pos = Math.max(2, Math.min(13, pos + step))
      if (i === len - 1) pos = pick([4, 7, 7, 11]) // 結束在穩定音
      const dur = i === len - 1 ? pick([2, 3]) : pick([0.5, 1, 1, 1, 1.5, 0.5])
      const vel = rand(0.45, 0.8)
      this.playKinnor(time, this.deg(pos + reg), vel, rand(-0.15, 0.25))
      // 裝飾音：快速的上鄰音迴音
      if (dur >= 1 && Math.random() < 0.18) {
        this.playKinnor(time + beat * 0.25, this.deg(pos + reg + 1), vel * 0.5, 0.1)
        this.playKinnor(time + beat * 0.4, this.deg(pos + reg), vel * 0.5, 0.1)
      }
      // 偶爾加八度下方的雙音
      if (Math.random() < 0.15) this.playKinnor(time, this.deg(pos + reg - 7), vel * 0.4, -0.2)
      time += dur * beat
    }
    this.melodyPos = pos
    // 笛在吹時，琴就讓開
    const rest = (this.lastPhraseWasFlute ? rand(5, 9) : rand(2.5, 6.5)) * th.rest
    return time + rest
  }

  private flutePhrase(t: number) {
    this.lastPhraseWasFlute = true
    let time = t
    let pos = pick([7, 8, 9, 11])
    const len = 2 + Math.floor(Math.random() * 4)
    for (let i = 0; i < len; i++) {
      const dur = i === len - 1 ? rand(2.6, 4.2) : rand(1.1, 2.4)
      // 一半的音從上方鄰音滑下來（近東笛子常見的裝飾）
      const from = Math.random() < 0.55 ? this.deg(pos + 1) : undefined
      this.playFlute(time, this.deg(pos), dur * Math.min(1.1, Math.max(0.6, this.th.tempo)), from, rand(0.8, 1))
      time += dur * Math.min(1.1, Math.max(0.6, this.th.tempo)) * 0.96
      pos = Math.max(5, Math.min(12, pos + pick([-1, -1, 1, -2, 1, 0])))
      if (i === len - 2) pos = pick([7, 4, 9])
    }
    // 下一段笛聲在 25–50 秒後；中間讓琴回來
    setTimeoutSafe(() => (this.lastPhraseWasFlute = false), (time - t) * 1000)
    return time + rand(this.th.fluteGap[0], this.th.fluteGap[1])
  }
}

/** OfflineAudioContext 裡沒有真正的時間流逝：setTimeout 存在就用，失敗也無妨 */
function setTimeoutSafe(fn: () => void, ms: number) {
  if (typeof setTimeout === 'function') setTimeout(fn, ms)
}
