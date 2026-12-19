/** Tiny synth SFX — no audio files needed. */
export class Sfx {
  private ac: AudioContext | null = null
  private master: GainNode | null = null
  private noiseBuf: AudioBuffer | null = null
  private coinStreak = 0
  private lastCoin = 0
  muted = false
  private bed: { stop: () => void } | null = null

  unlock() {
    if (!this.ac) {
      try {
        this.ac = new AudioContext()
        this.master = this.ac.createGain()
        this.master.gain.value = this.muted ? 0 : 0.55
        this.master.connect(this.ac.destination)
        const len = Math.floor(this.ac.sampleRate * 0.6)
        this.noiseBuf = this.ac.createBuffer(1, len, this.ac.sampleRate)
        const d = this.noiseBuf.getChannelData(0)
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
      } catch {
        this.ac = null
      }
    }
    if (this.ac?.state === 'suspended') void this.ac.resume()
  }

  setMuted(m: boolean) {
    this.muted = m
    if (this.master) this.master.gain.value = m ? 0 : 0.55
    if (m) this.stopBed()
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slide?: number, delay = 0) {
    if (!this.ac || !this.master || this.muted) return
    const t0 = this.ac.currentTime + delay
    const o = this.ac.createOscillator()
    const g = this.ac.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t0)
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.linearRampToValueAtTime(vol, t0 + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    o.connect(g)
    g.connect(this.master)
    o.start(t0)
    o.stop(t0 + dur + 0.02)
  }

  private noise(dur: number, vol: number, f0: number, f1: number, type: BiquadFilterType, delay = 0) {
    if (!this.ac || !this.master || !this.noiseBuf || this.muted) return
    const t0 = this.ac.currentTime + delay
    const src = this.ac.createBufferSource()
    src.buffer = this.noiseBuf
    const f = this.ac.createBiquadFilter()
    f.type = type
    f.frequency.setValueAtTime(f0, t0)
    f.frequency.exponentialRampToValueAtTime(f1, t0 + dur)
    const g = this.ac.createGain()
    g.gain.setValueAtTime(vol, t0)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    src.connect(f)
    f.connect(g)
    g.connect(this.master)
    src.start(t0)
    src.stop(t0 + dur + 0.02)
  }

  fire() {
    this.noise(0.1, 0.1, 2600, 700, 'bandpass')
    this.tone(300, 0.07, 'triangle', 0.03, 170)
  }
  hit() {
    this.tone(260, 0.05, 'square', 0.025, 150)
  }
  burst() {
    this.noise(0.28, 0.22, 1800, 200, 'lowpass')
    this.tone(700, 0.12, 'triangle', 0.05, 350)
  }
  poof() {
    this.noise(0.3, 0.16, 900, 140, 'lowpass')
    this.tone(190, 0.18, 'sine', 0.08, 60)
  }
  boom() {
    this.noise(0.7, 0.35, 1400, 50, 'lowpass')
    this.tone(110, 0.55, 'sine', 0.2, 32)
  }
  coin() {
    const now = performance.now()
    this.coinStreak = now - this.lastCoin < 450 ? Math.min(this.coinStreak + 1, 12) : 0
    this.lastCoin = now
    const f = 880 * Math.pow(2, this.coinStreak / 12)
    this.tone(f, 0.06, 'square', 0.03)
    this.tone(f * 1.5, 0.11, 'square', 0.025, undefined, 0.05)
  }
  combo() {
    ;[523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.12, 'square', 0.035, undefined, i * 0.05))
  }
  hurt() {
    this.tone(220, 0.35, 'sawtooth', 0.07, 55)
    this.noise(0.25, 0.2, 800, 90, 'lowpass')
  }
  tick() {
    this.tone(1250, 0.04, 'square', 0.022)
  }
  count(go: boolean) {
    this.tone(go ? 880 : 440, go ? 0.32 : 0.12, 'square', 0.045)
  }
  click() {
    this.tone(520, 0.06, 'square', 0.03, 820)
  }
  over() {
    ;[392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.24, 'triangle', 0.07, undefined, i * 0.12))
  }

  startBed() {
    this.stopBed()
    if (!this.ac || !this.master || this.muted) return
    const ac = this.ac
    const master = this.master
    const g = ac.createGain()
    g.gain.value = 0.07
    g.connect(master)
    const drone = ac.createOscillator()
    const droneGain = ac.createGain()
    drone.type = 'sine'
    drone.frequency.value = 55
    droneGain.gain.value = 0.55
    drone.connect(droneGain)
    droneGain.connect(g)
    drone.start()
    const fifth = ac.createOscillator()
    const fifthGain = ac.createGain()
    fifth.type = 'triangle'
    fifth.frequency.value = 82.4
    fifthGain.gain.value = 0.18
    fifth.connect(fifthGain)
    fifthGain.connect(g)
    fifth.start()
    const notes = [110, 130.8, 146.8, 164.8, 146.8, 130.8]
    let step = 0
    const tick = () => {
      if (!this.bed) return
      const t0 = ac.currentTime
      const o = ac.createOscillator()
      const ng = ac.createGain()
      o.type = 'triangle'
      o.frequency.value = notes[step % notes.length]
      ng.gain.setValueAtTime(0.0001, t0)
      ng.gain.linearRampToValueAtTime(0.7, t0 + 0.05)
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55)
      o.connect(ng)
      ng.connect(g)
      o.start(t0)
      o.stop(t0 + 0.58)
      step++
    }
    tick()
    const id = window.setInterval(tick, 640)
    this.bed = {
      stop: () => {
        window.clearInterval(id)
        drone.stop()
        fifth.stop()
        g.disconnect()
      },
    }
  }

  stopBed() {
    this.bed?.stop()
    this.bed = null
  }
}
