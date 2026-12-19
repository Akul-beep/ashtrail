import {
  DRAGON_MOUTH,
  drawCoin,
  drawDragon,
  drawFireball,
  drawFlame,
  drawLantern,
  drawPauseIcon,
  drawSpeaker,
  drawWraith,
  glow,
  sparkle,
} from './art'
import { Sfx } from './audio'
import { Background } from './background'
import { C, FONT_D, TAU } from './palette'
import { type Button, chamfer, drawButton, drawLogo, drawPanel, measure, text, wrap } from './ui'

const RUN = 75
const BEST_KEY = 'ashtrail.best'
const BEST_COINS_KEY = 'ashtrail.bestCoins'
const MUTE_KEY = 'ashtrail.muted'
const DS = 0.95

type Mode = 'title' | 'howto' | 'countdown' | 'playing' | 'over'
type Ctrl = 'mouse' | 'touch' | 'keys'
type V = { x: number; y: number }

type Enemy = {
  kind: 'wraith' | 'lantern' | 'brute'
  x: number
  y: number
  vx: number
  vy: number
  hp: number
  maxHp: number
  r: number
  ph: number
  flash: number
  dash: boolean
  dashed: boolean
  grazed: boolean
}
type Shot = { x: number; y: number; vx: number; vy: number; life: number; trail: V[]; pierce: number }
type Coin = { x: number; y: number; vx: number; vy: number; spin: number; life: number; r: number }
type Part = {
  kind: 'spark' | 'smoke' | 'shard' | 'ring'
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  r: number
  grow: number
  rot: number
  vr: number
  color: string
}
type Pop = { x: number; y: number; text: string; life: number; max: number; color: string; size: number }

const RANKS: [number, string][] = [
  [0, 'ASH HATCHLING'],
  [1500, 'CINDER SCOUT'],
  [3500, 'EMBER WARDEN'],
  [6500, 'FLAME SOVEREIGN'],
  [10000, 'ASHTRAIL LEGEND'],
]

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const rand = (a: number, b: number) => a + Math.random() * (b - a)
const ease = (k: number) => 1 - Math.pow(1 - clamp(k, 0, 1), 3)

export class AshtrailGame {
  private cv: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private bg = new Background()
  private sfx = new Sfx()
  private w = 800
  private h = 600
  private u = 1
  private s = 1
  private mode: Mode = 'title'
  private modeT = 0
  private t = 0
  private raf = 0
  private last = 0
  private paused = false
  private helpOpen = false
  private scroll = 0
  private shake = 0
  private freeze = 0
  private hurtFlash = 0
  private buttons: Button[] = []
  private pointer = { x: -1, y: -1, down: false }
  private keys = new Set<string>()
  private ctrl: Ctrl = 'mouse'
  private best = 0
  private bestCoins = 0

  private score = 0
  private elapsed = 0
  private lives = 3
  private invuln = 0
  private combo = 0
  private comboT = 0
  private mult = 1
  private multPulse = 0
  private coinsGot = 0
  private bestMult = 1
  private stats = { lanterns: 0, wraiths: 0, brutes: 0 }
  private cd = 0
  private flyBanner = 0
  private overReason: 'time' | 'fell' = 'time'
  private newBest = false
  private lastTick = 99
  private timers = { wraith: 0, lantern: 0, coins: 0, brute: 0 }
  private d = { x: 0, y: 0, tilt: 0, flap: 0, fire: 0, cool: 0 }
  private titleFire = 1.2
  private breath = 0
  private tideAt = 22
  private tideBanner = 0
  private goalBanner = 0
  private goalHit = false
  private coinPulse = 0
  private lineFlip = 1

  private shots: Shot[] = []
  private enemies: Enemy[] = []
  private coins: Coin[] = []
  private parts: Part[] = []
  private pops: Pop[] = []

  constructor(cv: HTMLCanvasElement) {
    this.cv = cv
    const ctx = cv.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D unavailable')
    this.ctx = ctx
    this.best = Number(localStorage.getItem(BEST_KEY) || 0)
    this.bestCoins = Number(localStorage.getItem(BEST_COINS_KEY) || 0)
    this.sfx.setMuted(localStorage.getItem(MUTE_KEY) === '1')
    this.resize()
  }

  /* ───────── lifecycle ───────── */

  resize() {
    const r = this.cv.getBoundingClientRect()
    this.w = Math.max(320, r.width || window.innerWidth)
    this.h = Math.max(240, r.height || window.innerHeight)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.cv.width = Math.round(this.w * dpr)
    this.cv.height = Math.round(this.h * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.u = clamp(Math.min(this.w / 960, this.h / 640), 0.62, 1.3)
    this.s = clamp(Math.min(this.w / 1100, this.h / 620), 0.55, 1.25)
    this.bg.build(this.w, this.h, dpr)
    if (this.pointer.x < 0) {
      this.pointer.x = this.w * 0.62
      this.pointer.y = this.h * 0.5
    }
  }

  start() {
    this.last = performance.now()
    const loop = (now: number) => {
      const dt = clamp((now - this.last) / 1000, 0.001, 0.033)
      this.last = now
      this.update(dt)
      this.draw()
      this.raf = requestAnimationFrame(loop)
    }
    this.raf = requestAnimationFrame(loop)
  }

  stop() {
    cancelAnimationFrame(this.raf)
  }

  pause() {
    if (this.mode === 'playing' || this.mode === 'countdown') {
      this.paused = true
      this.sfx.stopBed()
    }
    this.keys.clear()
    this.pointer.down = false
  }

  /* ───────── input ───────── */

  pointerMove(x: number, y: number, type: string) {
    if (type === 'touch') this.ctrl = 'touch'
    else if (Math.hypot(x - this.pointer.x, y - this.pointer.y) > 3) this.ctrl = 'mouse'
    this.pointer.x = x
    this.pointer.y = y
  }

  pointerDown(x: number, y: number, type: string) {
    this.sfx.unlock()
    this.ctrl = type === 'touch' ? 'touch' : 'mouse'
    this.pointer.x = x
    this.pointer.y = y
    const hit = this.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
    if (hit) {
      this.press(hit.id)
      return
    }
    if (this.mode === 'playing' && !this.paused) this.pointer.down = true
  }

  pointerUp() {
    this.pointer.down = false
  }

  key(code: string, down: boolean) {
    const map: Record<string, string> = {
      KeyW: 'up',
      ArrowUp: 'up',
      KeyS: 'down',
      ArrowDown: 'down',
      KeyA: 'left',
      ArrowLeft: 'left',
      KeyD: 'right',
      ArrowRight: 'right',
      Space: 'fire',
      KeyJ: 'fire',
    }
    const k = map[code]
    if (k) {
      if (down) this.keys.add(k)
      else this.keys.delete(k)
    }
    if (!down) return
    this.sfx.unlock()
    if (code === 'KeyM') this.press('mute')
    if (this.paused) {
      if (code === 'KeyP' || code === 'Escape' || code === 'Enter') this.press('resume')
      else if (code === 'KeyH') this.press('help')
      return
    }
    if ((code === 'KeyP' || code === 'Escape') && this.mode === 'playing') this.press('pause')
    if (code === 'KeyH' && (this.mode === 'title' || this.mode === 'over')) this.press('howto')
    if (code === 'Enter') {
      if (this.mode === 'title') this.press('play')
      else if (this.mode === 'howto' && this.modeT > 1) this.press('fly')
      else if (this.mode === 'over' && this.modeT > 0.9) this.press('again')
    }
  }

  private press(id: string) {
    if (id === 'mute') {
      this.sfx.setMuted(!this.sfx.muted)
      localStorage.setItem(MUTE_KEY, this.sfx.muted ? '1' : '0')
      this.sfx.click()
      if (!this.sfx.muted && this.mode === 'playing' && !this.paused) this.sfx.startBed()
      return
    }
    this.sfx.click()
    if (id === 'pause') {
      this.paused = true
      this.helpOpen = false
      this.keys.clear()
      this.pointer.down = false
      this.sfx.stopBed()
    }
    if (id === 'resume') {
      this.paused = false
      this.helpOpen = false
      if (this.mode === 'playing') this.sfx.startBed()
    }
    if (id === 'help') this.helpOpen = true
    if (id === 'play' || id === 'howto') this.setMode('howto')
    if (id === 'fly' || id === 'again') this.startRun()
    if (id === 'menu') this.setMode('title')
  }

  private setMode(m: Mode) {
    this.mode = m
    this.modeT = 0
    this.pointer.down = false
  }

  /* ───────── run setup ───────── */

  private startRun() {
    this.setMode('countdown')
    this.cd = 3
    this.lastTick = 4
    this.score = 0
    this.elapsed = 0
    this.lives = 3
    this.invuln = 0
    this.combo = 0
    this.comboT = 0
    this.mult = 1
    this.bestMult = 1
    this.coinsGot = 0
    this.stats = { lanterns: 0, wraiths: 0, brutes: 0 }
    this.timers = { wraith: 1.1, lantern: 1.4, coins: 2.2, brute: 34 }
    this.breath = 0
    this.tideAt = 22
    this.tideBanner = 0
    this.goalBanner = 0
    this.goalHit = false
    this.coinPulse = 0
    this.lineFlip = 1
    this.sfx.startBed()
    this.shots = []
    this.enemies = []
    this.coins = []
    this.pops = []
    this.newBest = false
    this.d = { x: -120 * this.s, y: this.h * 0.52, tilt: 0, flap: 0, fire: 0, cool: 0 }
  }

  private end(reason: 'time' | 'fell') {
    this.overReason = reason
    this.setMode('over')
    this.pointer.down = false
    if (this.score > this.best) {
      this.best = this.score
      localStorage.setItem(BEST_KEY, String(this.best))
    }
    if (this.coinsGot > this.bestCoins) {
      this.bestCoins = this.coinsGot
      this.newBest = this.coinsGot > 0
      localStorage.setItem(BEST_COINS_KEY, String(this.bestCoins))
    }
    this.sfx.stopBed()
    this.sfx.over()
  }

  private playTop() {
    return 112 * this.u
  }

  private scrollSpeed() {
    if (this.mode === 'playing') return (200 + (this.elapsed / RUN) * 100) * this.s
    if (this.mode === 'countdown') return 200 * this.s
    return 80 * this.s
  }

  /* ───────── update ───────── */

  private update(dt: number) {
    this.t += dt
    if (this.paused) return
    this.modeT += dt
    const speed = this.scrollSpeed()
    this.scroll += speed * dt
    this.bg.update(dt, speed)
    this.shake = Math.max(0, this.shake - dt * 3.2)
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.2)
    this.multPulse = Math.max(0, this.multPulse - dt * 3)
    this.flyBanner = Math.max(0, this.flyBanner - dt)

    if (this.freeze > 0) {
      this.freeze -= dt
      return
    }

    const d = this.d
    d.flap += dt * 9
    d.fire = Math.max(0, d.fire - dt * 4)

    if (this.mode === 'title' || this.mode === 'howto') {
      d.x = this.w * 0.5 - 30 * this.s
      d.y = this.h * 0.56 + Math.sin(this.t * 1.4) * 10 * this.s
      d.tilt = Math.sin(this.t * 1.4 + 1) * 0.06
      this.titleFire -= dt
      if (this.titleFire <= 0 && this.mode === 'title') {
        this.titleFire = 2.4
        for (let i = 0; i < 4; i++) setTimeout(() => this.shoot(1.15, 0), i * 110)
      }
    }

    if (this.mode === 'countdown') {
      const prev = Math.ceil(this.cd)
      this.cd -= dt
      d.x += (this.w * 0.2 - d.x) * (1 - Math.exp(-3 * dt))
      d.y = this.h * 0.52 + Math.sin(this.t * 2) * 6 * this.s
      if (Math.ceil(this.cd) !== prev && this.cd > 0) this.sfx.count(false)
      if (this.cd <= 0) {
        this.sfx.count(true)
        this.flyBanner = 0.9
        this.setMode('playing')
        this.pointer.down = false
      }
    }

    if (this.mode === 'playing') this.updatePlay(dt)
    this.updateShots(dt)
    this.updateCoins(dt)
    this.updateParts(dt)
  }

  private updatePlay(dt: number) {
    const { w, h, s } = this
    const d = this.d
    this.elapsed += dt
    const left = RUN - this.elapsed
    if (left <= 0) {
      this.end('time')
      return
    }
    if (left < 10 && Math.ceil(left) !== this.lastTick) {
      this.lastTick = Math.ceil(left)
      this.sfx.tick()
    }
    this.invuln = Math.max(0, this.invuln - dt)
    if (this.comboT > 0) {
      this.comboT -= dt
      if (this.comboT <= 0) {
        this.combo = 0
        this.mult = 1
      }
    }

    const kx = (this.keys.has('right') ? 1 : 0) - (this.keys.has('left') ? 1 : 0)
    const ky = (this.keys.has('down') ? 1 : 0) - (this.keys.has('up') ? 1 : 0)
    if (kx || ky) this.ctrl = 'keys'
    const py = d.y
    if (this.ctrl === 'keys') {
      d.x += kx * 300 * s * dt
      d.y += ky * 440 * s * dt
    } else {
      const off = this.ctrl === 'touch' ? 120 * s : 250 * s
      const k = 1 - Math.exp(-7 * dt)
      const max = 800 * s * dt
      d.x += clamp((this.pointer.x - off - d.x) * k, -max, max)
      d.y += clamp((this.pointer.y - d.y) * k, -max, max)
    }
    d.x = clamp(d.x, 80 * s, w * 0.5)
    d.y = clamp(d.y, this.playTop() + 30 * s, h - 50 * s)
    const vy = (d.y - py) / dt
    d.tilt += (clamp(vy / 1500, -0.3, 0.3) - d.tilt) * (1 - Math.exp(-10 * dt))
    d.flap += dt * clamp(-vy / 90, 0, 8)

    d.cool -= dt
    const firing = this.keys.has('fire') || this.pointer.down
    if (firing && d.cool <= 0) {
      this.shoot(1, 1)
      d.cool = 0.13
    }

    const p = this.elapsed / RUN
    this.timers.wraith -= dt
    this.timers.lantern -= dt
    this.timers.coins -= dt
    this.timers.brute -= dt
    if (this.timers.wraith <= 0) {
      this.timers.wraith = 1.52 - p * 0.48
      this.spawnWraiths(p)
    }
    if (this.timers.lantern <= 0) {
      this.timers.lantern = 2.7 - p * 0.35
      this.spawnLantern(p)
    }
    if (this.timers.coins <= 0) {
      this.timers.coins = this.elapsed > 55 ? 4.3 : 5.4
      this.spawnCoinLine(p)
    }
    if (this.timers.brute <= 0) {
      this.timers.brute = 18
      this.spawnBrute()
    }
    if (this.elapsed >= this.tideAt && this.tideAt < RUN - 4) {
      this.spawnTide()
      this.tideAt += 22
      this.tideBanner = 1.6
      this.sfx.combo()
    }
    this.tideBanner = Math.max(0, this.tideBanner - dt)
    this.goalBanner = Math.max(0, this.goalBanner - dt)
    this.coinPulse = Math.max(0, this.coinPulse - dt)

    this.breath = firing ? this.breath + dt : Math.max(0, this.breath - dt * 1.6)
    if (firing && this.breath >= 1.15) {
      this.breath = 0
      this.shootHeavy()
    }

    this.updateEnemies(dt)
    for (const pop of this.pops) {
      pop.y -= 46 * this.u * dt
      pop.life -= dt
    }
    this.pops = this.pops.filter((q) => q.life > 0)
  }

  private mouth(scale: number): V {
    const d = this.d
    const k = this.s * DS * scale
    const c = Math.cos(d.tilt)
    const sn = Math.sin(d.tilt)
    const lx = DRAGON_MOUTH.x * k
    const ly = DRAGON_MOUTH.y * k
    return { x: d.x + lx * c - ly * sn, y: d.y + lx * sn + ly * c }
  }

  private shoot(scale: number, sound: number) {
    const s = this.s
    const m = this.mouth(scale)
    let ax = 1
    let ay = 0
    if (this.mode === 'playing') {
      if (this.ctrl === 'mouse') {
        ax = this.pointer.x - m.x
        ay = this.pointer.y - m.y
        if (ax < 40 * s) {
          ax = 1
          ay = clamp(ay / 300, -0.4, 0.4)
        }
      } else {
        let bestD = Infinity
        for (const e of this.enemies) {
          const dx = e.x - m.x
          const dy = e.y - m.y
          if (dx < 20 * s || Math.abs(Math.atan2(dy, dx)) > 0.5) continue
          const dd = dx + Math.abs(dy) * 2
          if (dd < bestD) {
            bestD = dd
            ax = dx
            ay = dy
          }
        }
      }
    } else {
      ay = Math.sin(this.t * 3) * 0.08
    }
    let ang = clamp(Math.atan2(ay, ax), -0.9, 0.9) + rand(-0.03, 0.03)
    if (this.mode !== 'playing') ang = rand(-0.06, 0.06)
    const sp = 980 * s
    this.shots.push({
      x: m.x,
      y: m.y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      life: 1.2,
      trail: [],
      pierce: 1,
    })
    this.d.fire = 1
    for (let i = 0; i < 3; i++) this.spark(m.x, m.y, C.emberHot, 160 * s, ang, 0.6)
    if (sound) this.sfx.fire()
  }

  private shootHeavy() {
    const s = this.s
    const m = this.mouth(1)
    let ang = 0
    if (this.ctrl === 'mouse') {
      ang = clamp(Math.atan2(this.pointer.y - m.y, Math.max(40 * s, this.pointer.x - m.x)), -0.7, 0.7)
    } else {
      let best: Enemy | null = null
      for (const e of this.enemies) {
        if (e.x < m.x + 20 * s) continue
        if (!best || e.x < best.x) best = e
      }
      if (best) ang = clamp(Math.atan2(best.y - m.y, best.x - m.x), -0.55, 0.55)
    }
    const sp = 820 * s
    this.shots.push({
      x: m.x,
      y: m.y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      life: 1.35,
      trail: [],
      pierce: 4,
    })
    this.d.fire = 1
    this.shake = Math.max(this.shake, 0.35)
    for (let i = 0; i < 8; i++) this.spark(m.x, m.y, C.gold, 240 * s, ang, 0.8)
    this.sfx.burst()
  }

  private spawnWraiths(p: number) {
    const { w, h, s } = this
    const top = this.playTop() + 30 * s
    const bottom = h - 60 * s
    const n = p > 0.62 && Math.random() < 0.28 ? 2 : 1
    const cy = rand(top + 40 * s, bottom - 40 * s)
    for (let i = 0; i < n; i++) {
      this.enemies.push({
        kind: 'wraith',
        x: w + 50 * s + i * 46 * s,
        y: clamp(cy + (i - (n - 1) / 2) * 56 * s, top, bottom),
        vx: -(118 + 88 * p) * s * rand(0.88, 1.1),
        vy: 0,
        hp: 2,
        maxHp: 2,
        r: 22 * s,
        ph: rand(0, TAU),
        flash: 0,
        dash: p > 0.48 && Math.random() < (p > 0.72 ? 0.32 : 0.16),
        dashed: false,
        grazed: false,
      })
    }
  }

  private spawnLantern(p: number) {
    const { w, h, s } = this
    const top = this.playTop() + 40 * s
    this.enemies.push({
      kind: 'lantern',
      x: w + 50 * s,
      y: rand(top, top + (h - top) * 0.55),
      vx: -(88 + 46 * p) * s,
      vy: 0,
      hp: 1,
      maxHp: 1,
      r: 22 * s,
      ph: rand(0, TAU),
      flash: 0,
      dash: false,
      dashed: false,
      grazed: false,
    })
  }

  private spawnBrute() {
    const { w, h, s } = this
    this.enemies.push({
      kind: 'brute',
      x: w + 90 * s,
      y: rand(this.playTop() + 90 * s, h - 110 * s),
      vx: -72 * s,
      vy: 0,
      hp: 6,
      maxHp: 6,
      r: 46 * s,
      ph: 0,
      flash: 0,
      dash: false,
      dashed: false,
      grazed: false,
    })
    this.pop(w - 150 * this.u, this.playTop() + 30 * this.u, 'ASH BRUTE', C.danger, 22)
  }

  private spawnTide() {
    const { w, h, s } = this
    const cy = rand(this.playTop() + 90 * s, h - 120 * s)
    for (let i = 0; i < 10; i++) {
      this.coins.push({
        x: w + 20 * s + i * 34 * s,
        y: cy + Math.sin(i * 0.55) * 78 * s,
        vx: -150 * s,
        vy: 0,
        spin: i * 0.5,
        life: 12,
        r: 12 * s,
      })
    }
    const top = this.playTop() + 36 * s
    this.enemies.push({
      kind: 'wraith',
      x: w + 80 * s,
      y: clamp(cy + (cy > h * 0.5 ? -110 : 110) * s, top, h - 70 * s),
      vx: -150 * s,
      vy: 0,
      hp: 2,
      maxHp: 2,
      r: 22 * s,
      ph: rand(0, TAU),
      flash: 0,
      dash: false,
      dashed: false,
      grazed: false,
    })
  }

  private spawnCoinLine(p: number) {
    const { w, h, s } = this
    const top = this.playTop() + 90 * s
    const bot = h - 120 * s
    this.lineFlip *= -1
    const cy = this.lineFlip > 0 ? rand(top, (top + bot) * 0.48) : rand((top + bot) * 0.52, bot)
    const vx = -(145 + 40 * p) * s
    for (let i = 0; i < 7; i++) {
      this.coins.push({
        x: w + 30 * s + i * 38 * s,
        y: cy + Math.sin(i * 0.85) * 52 * s,
        vx,
        vy: 0,
        spin: i * 0.6,
        life: 14,
        r: 12 * s,
      })
    }
  }

  private dropCoins(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = rand(-Math.PI, 0)
      const sp = rand(110, 260) * this.s
      this.coins.push({ x, y, vx: Math.cos(a) * sp * 0.72, vy: Math.sin(a) * sp * 0.72, spin: rand(0, TAU), life: 13, r: 13 * this.s })
    }
  }

  private updateEnemies(dt: number) {
    const { s, w } = this
    const d = this.d
    for (const e of this.enemies) {
      e.ph += dt
      e.flash = Math.max(0, e.flash - dt * 6)
      if (e.kind === 'wraith') {
        e.vy += Math.sign(d.y - e.y) * 48 * s * dt
        e.vy = clamp(e.vy, -68 * s, 68 * s)
        if (e.dash && !e.dashed && e.x < w * 0.62) {
          e.dashed = true
          e.vx *= 1.7
          this.spark(e.x, e.y, C.ember, 120 * s, Math.PI, 3)
        }
        e.x += e.vx * dt
        e.y += e.vy * dt + Math.sin(e.ph * 3) * 20 * s * dt
      } else if (e.kind === 'lantern') {
        e.x += e.vx * dt
        e.y += Math.sin(e.ph * 1.6) * 16 * s * dt
      } else {
        e.x = Math.max(w * 0.58, e.x + e.vx * dt)
        e.y += Math.sin(e.ph * 1.1) * 60 * s * dt
        if (e.x <= w * 0.58) e.vx = 0
        if (e.ph > 9) e.x -= 220 * s * dt
      }
      e.y = clamp(e.y, this.playTop() + e.r, this.h - 40 * s)

      if (this.invuln <= 0 && e.hp > 0) {
        const body = Math.hypot(e.x - d.x, e.y - d.y) < e.r + 28 * s
        const m = this.mouth(0.75)
        const headHit = Math.hypot(e.x - m.x, e.y - m.y) < e.r + 14 * s
        if (body || headHit) {
          if (e.kind === 'lantern') {
            e.hp = 0
            this.kill(e)
          } else {
            if (e.kind === 'wraith') {
              e.hp = 0
              this.smoke(e.x, e.y, 10)
            } else {
              e.hp -= 2
              e.flash = 1
              if (e.hp <= 0) this.kill(e)
            }
            this.hurt()
          }
        } else if (e.kind === 'wraith' && !e.grazed && e.hp > 0) {
          const gap = Math.hypot(e.x - d.x, e.y - d.y)
          if (gap < e.r + 62 * s) {
            e.grazed = true
            this.takeCoin(e.x, e.y)
            this.pop(e.x, e.y - 28 * s, 'GRAZE', C.teal, 16)
            this.spark(e.x, e.y, C.teal, 180 * s, 0, 8, TAU)
          }
        }
      }

      if (e.x < -80 * s && e.hp > 0) {
        if (e.kind !== 'lantern') {
          this.score = Math.max(0, this.score - 50)
          this.pop(60 * this.u, e.y, '-50', C.ashLite, 16)
          this.combo = 0
          this.mult = 1
          this.comboT = 0
        }
        e.hp = 0
      }
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0)
  }

  private updateShots(dt: number) {
    const s = this.s
    for (const f of this.shots) {
      f.trail.push({ x: f.x, y: f.y })
      if (f.trail.length > 7) f.trail.shift()
      f.x += f.vx * dt
      f.y += f.vy * dt
      f.life -= dt
      if (Math.random() < 0.5) {
        this.parts.push({
          kind: 'spark',
          x: f.x,
          y: f.y,
          vx: -f.vx * 0.08 + rand(-40, 40) * s,
          vy: -f.vy * 0.08 + rand(-40, 40) * s,
          life: 0.25,
          max: 0.25,
          r: 1.6 * s,
          grow: 0,
          rot: 0,
          vr: 0,
          color: C.gold,
        })
      }
      if (this.mode !== 'playing') continue
      for (const e of this.enemies) {
        if (e.hp <= 0 || f.life <= 0) continue
        if (Math.hypot(f.x - e.x, f.y - e.y) < e.r + (f.pierce > 1 ? 16 : 8) * s) {
          f.pierce -= 1
          if (f.pierce <= 0) f.life = 0
          else f.x += 18 * s
          e.hp -= f.pierce > 0 || f.life > 0 ? 2 : 1
          e.flash = 1
          e.x += 8 * s
          this.spark(f.x, f.y, C.emberHot, 260 * s, Math.atan2(f.vy, f.vx) + Math.PI, 7)
          this.sfx.hit()
          if (e.hp <= 0) this.kill(e)
        }
      }
    }
    this.shots = this.shots.filter((f) => f.life > 0 && f.x < this.w + 60 && f.y > -60 && f.y < this.h + 60)
    this.enemies = this.enemies.filter((e) => e.hp > 0)
  }

  private kill(e: Enemy) {
    const s = this.s
    const base = e.kind === 'lantern' ? 150 : e.kind === 'brute' ? 600 : 100
    this.combo += 1
    this.comboT = 2.4
    const nm = Math.min(5, 1 + Math.floor(this.combo / 4))
    if (nm > this.mult) {
      this.multPulse = 1
      this.sfx.combo()
      this.pop(e.x, e.y - 44 * s, `x${nm} COMBO`, C.teal, 22)
    }
    this.mult = nm
    this.bestMult = Math.max(this.bestMult, nm)
    const pts = base * this.mult
    this.score += pts
    this.pop(e.x, e.y - 14 * s, `+${pts}`, e.kind === 'wraith' ? C.bone : C.gold, e.kind === 'brute' ? 26 : 18)

    if (e.kind === 'wraith') {
      this.stats.wraiths++
      this.smoke(e.x, e.y, 12)
      this.spark(e.x, e.y, C.teal, 220 * s, 0, 10, TAU)
      this.ring(e.x, e.y, C.teal, 50 * s)
      this.shake = Math.max(this.shake, 0.25)
      this.sfx.poof()
      if (Math.random() < 0.35) this.dropCoins(e.x, e.y, 1)
    } else if (e.kind === 'lantern') {
      this.stats.lanterns++
      this.shards(e.x, e.y, 14)
      this.spark(e.x, e.y, C.gold, 320 * s, 0, 18, TAU)
      this.ring(e.x, e.y, C.emberHot, 80 * s)
      this.dropCoins(e.x, e.y, 4)
      this.shake = Math.max(this.shake, 0.45)
      this.freeze = 0.045
      this.sfx.burst()
    } else {
      this.stats.brutes++
      this.smoke(e.x, e.y, 26)
      this.shards(e.x, e.y, 20)
      this.spark(e.x, e.y, C.ember, 420 * s, 0, 34, TAU)
      this.ring(e.x, e.y, C.ember, 150 * s)
      this.ring(e.x, e.y, C.gold, 90 * s)
      this.dropCoins(e.x, e.y, 6)
      this.shake = 1
      this.freeze = 0.09
      this.sfx.boom()
    }
  }

  private hurt() {
    this.lives -= 1
    this.invuln = 1.6
    this.shake = 0.9
    this.hurtFlash = 1
    this.combo = 0
    this.mult = 1
    this.comboT = 0
    this.sfx.hurt()
    this.spark(this.d.x, this.d.y, C.danger, 260 * this.s, 0, 16, TAU)
    if (this.lives <= 0) this.end('fell')
  }

  private updateCoins(dt: number) {
    const s = this.s
    const d = this.d
    const playing = this.mode === 'playing'
    for (const c of this.coins) {
      c.spin += dt * 5
      c.life -= dt
      const dx = d.x - c.x
      const dy = d.y - c.y
      const dist = Math.hypot(dx, dy)
      if (playing && dist < 122 * s) {
        c.vx += (dx / dist) * 2100 * s * dt
        c.vy += (dy / dist) * 2100 * s * dt
      } else {
        c.vx += (-150 * s - c.vx) * (1 - Math.exp(-1.5 * dt))
        c.vy *= Math.exp(-3 * dt)
      }
      c.x += c.vx * dt
      c.y += c.vy * dt
      if (playing && dist < 34 * s) {
        c.life = 0
        this.takeCoin(c.x, c.y)
      }
    }
    this.coins = this.coins.filter((c) => c.life > 0 && c.x > -40)
  }

  private takeCoin(x: number, y: number) {
    this.coinsGot += 1
    const pts = 25 * this.mult
    this.score += pts
    this.pop(x, y - 10 * this.s, `+${pts}`, C.gold, 14)
    this.spark(x, y, C.gold, 140 * this.s, 0, 6, TAU)
    this.sfx.coin()
    this.coinPulse = 0.18
    if (!this.goalHit && this.coinsGot >= 200) {
      this.goalHit = true
      this.goalBanner = 2.2
      this.sfx.combo()
    }
  }

  /* ───────── particles ───────── */

  private spark(x: number, y: number, color: string, speed: number, dir: number, n: number, spread = 1.2) {
    for (let i = 0; i < n; i++) {
      const a = dir + rand(-spread / 2, spread / 2)
      const sp = speed * rand(0.35, 1)
      this.parts.push({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: rand(0.25, 0.55),
        max: 0.55,
        r: rand(1.5, 3) * this.s,
        grow: 0,
        rot: 0,
        vr: 0,
        color,
      })
    }
  }

  private smoke(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU)
      const sp = rand(20, 110) * this.s
      this.parts.push({
        kind: 'smoke',
        x: x + rand(-10, 10) * this.s,
        y: y + rand(-10, 10) * this.s,
        vx: Math.cos(a) * sp - 60 * this.s,
        vy: Math.sin(a) * sp - 20 * this.s,
        life: rand(0.6, 1.1),
        max: 1.1,
        r: rand(8, 16) * this.s,
        grow: 26 * this.s,
        rot: 0,
        vr: 0,
        color: '',
      })
    }
  }

  private shards(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU)
      const sp = rand(120, 340) * this.s
      this.parts.push({
        kind: 'shard',
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 80 * this.s,
        life: rand(0.5, 0.9),
        max: 0.9,
        r: rand(3, 7) * this.s,
        grow: 0,
        rot: rand(0, TAU),
        vr: rand(-12, 12),
        color: Math.random() < 0.5 ? C.ember : C.gold,
      })
    }
  }

  private ring(x: number, y: number, color: string, size: number) {
    this.parts.push({ kind: 'ring', x, y, vx: 0, vy: 0, life: 0.35, max: 0.35, r: 4, grow: size / 0.35, rot: 0, vr: 0, color })
  }

  private pop(x: number, y: number, str: string, color: string, size: number) {
    this.pops.push({ x, y, text: str, life: 0.9, max: 0.9, color, size })
  }

  private updateParts(dt: number) {
    const s = this.s
    for (const p of this.parts) {
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.life -= dt
      p.r += p.grow * dt
      p.rot += p.vr * dt
      if (p.kind === 'spark') {
        p.vx *= Math.exp(-3 * dt)
        p.vy *= Math.exp(-3 * dt)
      } else if (p.kind === 'shard') {
        p.vy += 700 * s * dt
      } else if (p.kind === 'smoke') {
        p.vx *= Math.exp(-2 * dt)
        p.vy *= Math.exp(-2 * dt)
      }
    }
    this.parts = this.parts.filter((p) => p.life > 0)
    if (this.parts.length > 900) this.parts.splice(0, this.parts.length - 900)
  }

  /* ───────── draw ───────── */

  private draw() {
    const ctx = this.ctx
    const { w, h } = this
    this.buttons = []
    ctx.save()
    if (this.shake > 0) {
      const m = this.shake * this.shake * 16 * this.s
      ctx.translate(rand(-m, m), rand(-m, m))
    }
    this.bg.draw(ctx, this.scroll, this.t)
    this.drawWorld()
    this.bg.drawMotes(ctx)
    ctx.restore()

    this.bg.drawVignette(ctx)
    if (this.hurtFlash > 0) {
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.6)
      g.addColorStop(0, 'rgba(255,40,20,0)')
      g.addColorStop(1, `rgba(255,40,20,${this.hurtFlash * 0.45})`)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
    }

    if (this.mode === 'title') this.drawTitle()
    if (this.mode === 'howto') this.drawHowto()
    if (this.mode === 'countdown') this.drawCountdown()
    if (this.mode === 'playing') this.drawHud()
    if (this.mode === 'over') {
      this.drawHud()
      this.drawOver()
    }
    if (this.paused) {
      if (this.helpOpen) this.drawHowto(true)
      else this.drawPaused()
    }
  }

  private drawWorld() {
    const ctx = this.ctx
    const s = this.s
    const t = this.t

    for (const c of this.coins) drawCoin(ctx, c.x, c.y, c.r, c.spin, t, Math.min(1, c.life))

    for (const e of this.enemies) {
      if (e.kind === 'lantern') drawLantern(ctx, e.x, e.y, s, e.ph, e.flash)
      else if (e.kind === 'wraith') drawWraith(ctx, e.x, e.y, s, e.ph, e.flash, { angry: e.dash && !e.dashed })
      else {
        drawWraith(ctx, e.x, e.y, s * 1.9, e.ph, e.flash, { brute: true })
        const bw = 80 * s
        const bx = e.x - bw / 2
        const by = e.y - 120 * s
        chamfer(ctx, bx, by, bw, 8 * s, 3 * s)
        ctx.fillStyle = 'rgba(10,8,7,0.8)'
        ctx.fill()
        chamfer(ctx, bx, by, bw * (e.hp / e.maxHp), 8 * s, 3 * s)
        ctx.fillStyle = C.danger
        ctx.fill()
      }
    }

    for (const f of this.shots) drawFireball(ctx, f.x, f.y, f.vx, f.vy, f.trail, f.pierce > 1 ? s * 1.65 : s, t)

    const showDragon = this.mode !== 'over' || this.overReason === 'time'
    if (showDragon) {
      const blink = this.invuln > 0 && Math.floor(t * 18) % 2 === 0
      const scale = this.mode === 'title' || this.mode === 'howto' ? 1.15 : 1
      drawDragon(ctx, this.d.x, this.d.y, s * DS * scale, {
        flap: this.d.flap,
        t,
        fire: this.d.fire,
        tilt: this.d.tilt,
        alpha: blink ? 0.35 : 1,
      })
    }

    for (const p of this.parts) {
      const a = clamp(p.life / p.max, 0, 1)
      if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(105,95,86,${a * 0.38})`
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, TAU)
        ctx.fill()
      }
    }
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = 'round'
    for (const p of this.parts) {
      const a = clamp(p.life / p.max, 0, 1)
      if (p.kind === 'spark') {
        ctx.globalAlpha = a
        ctx.strokeStyle = p.color
        ctx.lineWidth = p.r
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035)
        ctx.stroke()
      } else if (p.kind === 'ring') {
        ctx.globalAlpha = a
        ctx.strokeStyle = p.color
        ctx.lineWidth = 4 * a * s
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, TAU)
        ctx.stroke()
      }
    }
    ctx.restore()
    for (const p of this.parts) {
      if (p.kind !== 'shard') continue
      const a = clamp(p.life / p.max, 0, 1)
      ctx.save()
      ctx.globalAlpha = a
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      ctx.fillStyle = p.color
      ctx.strokeStyle = C.ink
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(-p.r, -p.r * 0.5)
      ctx.lineTo(p.r, -p.r * 0.3)
      ctx.lineTo(p.r * 0.4, p.r * 0.6)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }

    for (const q of this.pops) {
      const a = clamp(q.life / 0.3, 0, 1)
      const grow = 1 + Math.max(0, (q.life - (q.max - 0.12)) / 0.12) * 0.5
      const fs = q.size * this.u * grow
      ctx.font = `${fs}px ${FONT_D}`
      const half = ctx.measureText(q.text).width / 2 + fs * 1.1
      const px = clamp(q.x, half, this.w - half)
      ctx.save()
      ctx.globalAlpha = a
      text(ctx, q.text, px, q.y, fs, {
        align: 'center',
        color: q.color,
        shadow: 3 * this.u,
      })
      ctx.restore()
    }
  }

  private muteButton() {
    const u = this.u
    const r = 20 * u
    const x = this.w - 34 * u
    const y = 40 * u
    this.buttons.push({ id: 'mute', x: x - r, y: y - r, w: r * 2, h: r * 2, label: '', primary: false })
    drawSpeaker(this.ctx, x, y, r, this.sfx.muted, this.hovered('mute'))
  }

  private hovered(id: string) {
    const b = this.buttons.find((q) => q.id === id)
    if (!b || this.ctrl === 'touch') return false
    const { x, y } = this.pointer
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h
  }

  private button(id: string, label: string, cx: number, y: number, w: number, h: number, primary: boolean) {
    const b: Button = { id, x: cx - w / 2, y, w, h, label, primary }
    this.buttons.push(b)
    drawButton(this.ctx, b, this.hovered(id), this.u, this.t)
  }

  private drawTitle() {
    const ctx = this.ctx
    const { w, h, u, t } = this
    const size = Math.min((w * 0.84) / 6.4, h * 0.15, 150)
    const appear = ease(this.modeT / 0.8)
    ctx.save()
    ctx.globalAlpha = appear
    drawLogo(ctx, w / 2, h * 0.2 + (1 - appear) * 20, size, t)
    text(ctx, 'A DRAGON ARCADE', w / 2, h * 0.2 + size * 0.78, Math.max(12, 15 * u), {
      display: false,
      align: 'center',
      color: C.teal,
      track: 6 * u,
    })
    ctx.restore()

    const bw = Math.min(260 * u, w * 0.7)
    const bh = 64 * u
    this.button('play', 'PLAY', w / 2, h * 0.8, bw, bh, true)

    const bestStr = this.bestCoins > 0 ? `BEST  ${this.bestCoins} COINS` : 'GOAL  200 COINS'
    text(ctx, bestStr, w / 2, h * 0.8 + bh + 32 * u, Math.max(12, 14 * u), {
      display: false,
      align: 'center',
      color: C.boneDim,
      track: 3 * u,
      shadow: 2,
    })

    if (h > w * 1.1) {
      text(ctx, 'ROTATE YOUR PHONE FOR THE BEST VIEW', w / 2, h * 0.68, Math.max(11, 12 * u), {
        display: false,
        align: 'center',
        color: C.ashLite,
        track: 2,
      })
    }
    this.muteButton()
  }

  private drawHowto(midRun = false) {
    const ctx = this.ctx
    const { w, h, u, t } = this
    ctx.fillStyle = midRun ? 'rgba(8,6,5,0.78)' : 'rgba(8,6,5,0.55)'
    ctx.fillRect(0, 0, w, h)

    const pw = Math.min(w - 24, 720 * u)
    const pad = 28 * u
    const iconW = 74 * u
    const titleSize = Math.max(14, 17 * u)
    const descSize = Math.max(12, 14 * u)
    const lineH = descSize * 1.35
    const textW = pw - pad * 2 - iconW

    const rows: { icon: (x: number, y: number) => void; title: string; tag?: string; desc: string }[] = [
      {
        icon: (x, y) =>
          drawDragon(ctx, x + 8 * u, y + 6 * u, 0.27 * u, { flap: t * 9, t, fire: 0, tilt: 0 }),
        title: 'STEER THE DRAGON',
        desc:
          this.ctrl === 'touch'
            ? 'Drag your finger — the dragon follows it.'
            : 'Move the mouse and the dragon follows. WASD or arrow keys work too.',
      },
      {
        icon: (x, y) => drawFireball(ctx, x + 8 * u, y, 1, 0, [], u * 0.95, t),
        title: 'BREATHE FIRE',
        desc:
          this.ctrl === 'touch'
            ? 'Keep touching to breathe fire. Hold long enough and a heavy breath punches through.'
            : 'Hold click or Space. Keep holding and the dragon looses a heavy breath.',
      },
      {
        icon: (x, y) => drawLantern(ctx, x, y - 2 * u, 0.62 * u, t, 0),
        title: 'LANTERN-WARD',
        tag: '+150',
        desc: 'One hit bursts it open, and it spills ember coins.',
      },
      {
        icon: (x, y) => drawWraith(ctx, x, y + 2 * u, 0.62 * u, t, 0),
        title: 'ASH-WRAITH',
        tag: '+100',
        desc: 'Two hits to burn. Slip past one closely and it drops a coin.',
      },
      {
        icon: (x, y) => drawCoin(ctx, x, y, 13 * u, Math.sin(t * 1.5) * 0.9, t),
        title: 'EMBER COIN',
        tag: '+25',
        desc: 'Fly through them. Two hundred is a strong run.',
      },
    ]

    const laid = rows.map((r) => {
      const lines = wrap(ctx, r.desc, descSize, textW)
      const rh = Math.max(64 * u, titleSize + 10 * u + lines.length * lineH + 12 * u)
      return { ...r, lines, rh }
    })
    const headH = 92 * u
    const footH = 132 * u
    let ph = headH + laid.reduce((a, r) => a + r.rh, 0) + footH
    let k = 1
    if (ph > h - 20) {
      k = (h - 20) / ph
      ph = h - 20
    }
    const px = (w - pw) / 2
    const py = (h - ph) / 2
    const appear = midRun ? 1 : ease(this.modeT / 0.35)

    ctx.save()
    ctx.globalAlpha = appear
    ctx.translate(0, (1 - appear) * 24 * u)
    drawPanel(ctx, px, py, pw, ph, u)

    text(ctx, 'BEFORE YOU FLY', px + pad, py + 34 * u * k, Math.max(11, 12 * u), {
      display: false,
      color: C.teal,
      track: 5 * u,
    })
    text(ctx, 'HOW TO PLAY', px + pad, py + 70 * u * k, Math.max(20, 30 * u * k), { color: C.bone, shadow: 3 * u })
    const rule = '75 SECONDS · 3 LIVES'
    if (pw > 460) {
      text(ctx, rule, px + pw - pad, py + 70 * u * k, Math.max(11, 13 * u), {
        display: false,
        align: 'right',
        color: C.emberHot,
        track: 3 * u,
      })
    }

    let y = py + headH * k
    for (const r of laid) {
      const rh = r.rh * k
      ctx.strokeStyle = 'rgba(242,232,213,0.08)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(px + pad, y)
      ctx.lineTo(px + pw - pad, y)
      ctx.stroke()

      const cx = px + pad + iconW / 2 - 6 * u
      const cy = y + rh / 2
      ctx.save()
      ctx.beginPath()
      ctx.arc(cx, cy, 27 * u * Math.min(1, k + 0.15), 0, TAU)
      ctx.fillStyle = 'rgba(46,41,37,0.55)'
      ctx.fill()
      ctx.strokeStyle = 'rgba(242,232,213,0.12)'
      ctx.stroke()
      ctx.restore()
      r.icon(cx, cy)

      const tx = px + pad + iconW
      const blockH = titleSize + 8 * u + r.lines.length * lineH
      let ty = y + (rh - blockH) / 2 + titleSize
      text(ctx, r.title, tx, ty, titleSize, { color: C.bone })
      if (r.tag) {
        const tw = measure(ctx, r.title, titleSize)
        text(ctx, r.tag, tx + tw + 10 * u, ty, titleSize * 0.85, { color: C.gold })
      }
      ty += 8 * u
      for (const line of r.lines) {
        ty += lineH
        text(ctx, line, tx, ty - lineH * 0.25, descSize, { display: false, weight: 500, color: C.ashLite })
      }
      y += rh
    }

    const bw = Math.min(280 * u, pw - pad * 2)
    const bh = 62 * u * Math.max(0.8, k)
    const by = py + ph - footH * k + 26 * u * k
    if (midRun) this.button('resume', 'RESUME RUN', w / 2, by, bw, bh, true)
    else this.button('fly', 'TAKE FLIGHT', w / 2, by, bw, bh, true)
    const touch = this.ctrl === 'touch'
    const hint = midRun
      ? touch
        ? 'THE RUN IS PAUSED'
        : 'RUN PAUSED  ·  ESC TO RESUME'
      : touch
        ? 'TAP TAKE FLIGHT WHEN YOU\u2019RE READY'
        : 'PRESS ENTER WHEN YOU\u2019RE READY'
    text(
      ctx,
      hint,
      w / 2,
      py + ph - 22 * u * k,
      Math.max(10, 12 * u),
      { display: false, align: 'center', color: C.ash, track: 3 * u },
    )
    ctx.restore()
    this.muteButton()
  }

  private drawCountdown() {
    const { w, h, u } = this
    const n = Math.ceil(this.cd)
    const frac = this.cd - Math.floor(this.cd)
    const sc = 1 + frac * 0.6
    const ctx = this.ctx
    ctx.save()
    ctx.globalAlpha = clamp(frac * 2.2, 0, 1)
    text(ctx, String(n), w / 2, h * 0.42, 120 * u * sc, {
      align: 'center',
      baseline: 'middle',
      color: C.bone,
      shadow: 6 * u,
    })
    ctx.restore()
    text(ctx, 'GET READY', w / 2, h * 0.42 + 90 * u, Math.max(12, 16 * u), {
      display: false,
      align: 'center',
      color: C.teal,
      track: 8 * u,
    })
    this.drawHud()
  }

  private drawHud() {
    const ctx = this.ctx
    const { w, u, t } = this

    text(ctx, 'COINS', 22 * u, 28 * u, Math.max(10, 12 * u), { display: false, color: C.gold, track: 4 * u })
    const coinLabel = this.coinsGot >= 200 ? `${this.coinsGot}` : `${this.coinsGot} / 200`
    const coinSize = 34 * u * (1 + this.coinPulse * 0.7)
    text(ctx, coinLabel, 22 * u, 64 * u, coinSize, { color: this.coinsGot >= 200 ? C.teal : C.gold, shadow: 4 * u })
    const sw = measure(ctx, coinLabel, coinSize)

    if (this.mult > 1) {
      const pulse = 1 + this.multPulse * 0.4
      const bx = 22 * u + sw + 14 * u
      const bwid = 50 * u * pulse
      const bht = 30 * u * pulse
      const by = 44 * u - bht / 2
      ctx.save()
      ctx.shadowColor = 'rgba(63,214,207,0.6)'
      ctx.shadowBlur = 14 * u
      chamfer(ctx, bx, by, bwid, bht, 7 * u)
      ctx.fillStyle = C.teal
      ctx.fill()
      ctx.restore()
      chamfer(ctx, bx, by, bwid, bht, 7 * u)
      ctx.strokeStyle = C.ink
      ctx.lineWidth = 2 * u
      ctx.stroke()
      text(ctx, `x${this.mult}`, bx + bwid / 2, by + bht / 2 + 1, 17 * u * pulse, {
        align: 'center',
        baseline: 'middle',
        color: C.ink,
      })
      const cw = bwid * clamp(this.comboT / 2.4, 0, 1)
      ctx.fillStyle = 'rgba(63,214,207,0.6)'
      ctx.fillRect(bx, by + bht + 4 * u, cw, 3 * u)
    }

    text(ctx, `SCORE  ${this.score.toLocaleString()}`, 22 * u, 96 * u, Math.max(11, 13 * u), {
      display: false,
      color: C.ashLite,
      track: 2 * u,
    })

    const left = Math.max(0, RUN - this.elapsed)
    const danger = left < 10 && this.mode === 'playing'
    const tw = Math.min(300 * u, w * 0.34)
    const tx = w / 2 - tw / 2
    const ty = 62 * u
    const pulse = danger ? 1 + Math.max(0, Math.sin(t * 12)) * 0.12 : 1
    text(ctx, String(Math.ceil(left)), w / 2, 46 * u, 30 * u * pulse, {
      align: 'center',
      color: danger ? C.danger : C.bone,
      shadow: 4 * u,
    })
    chamfer(ctx, tx, ty, tw, 10 * u, 4 * u)
    ctx.fillStyle = 'rgba(10,8,7,0.75)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(242,232,213,0.18)'
    ctx.lineWidth = 1
    ctx.stroke()
    const fw = tw * (left / RUN)
    if (fw > 2) {
      chamfer(ctx, tx + 2 * u, ty + 2 * u, Math.max(0, fw - 4 * u), 6 * u, 2 * u)
      const g = ctx.createLinearGradient(tx, 0, tx + tw, 0)
      g.addColorStop(0, C.ember)
      g.addColorStop(1, C.gold)
      ctx.fillStyle = danger ? C.danger : g
      ctx.fill()
      glow(ctx, tx + fw - 2 * u, ty + 5 * u, 16 * u, '255,180,80', 0.8)
      sparkle(ctx, tx + fw - 2 * u, ty + 5 * u, 6 * u * (0.7 + Math.sin(t * 20) * 0.3))
    }

    for (let i = 0; i < 3; i++) {
      drawFlame(ctx, w - 132 * u - i * 30 * u, 40 * u, 11 * u, i < this.lives, t + i)
    }
    this.muteButton()
    if (this.mode === 'playing' && !this.paused) this.pauseButton()

    if (this.mode === 'playing' && this.elapsed < 5) {
      const a = clamp((5 - this.elapsed) / 1.2, 0, 1)
      ctx.save()
      ctx.globalAlpha = a
      const hint =
        this.ctrl === 'touch'
          ? 'DRAG TO FLY  ·  KEEP TOUCHING TO BREATHE FIRE'
          : this.ctrl === 'keys'
            ? 'WASD TO FLY  ·  HOLD SPACE TO BREATHE FIRE'
            : 'MOVE THE MOUSE TO FLY  ·  HOLD CLICK TO BREATHE FIRE'
      text(ctx, hint, this.w / 2, this.h - 36 * u, Math.max(11, 14 * u), {
        display: false,
        align: 'center',
        color: C.bone,
        track: 3 * u,
        shadow: 2,
      })
      ctx.restore()
    }

    if (this.mode === 'playing' && this.breath > 0.15) {
      const bw = 92 * u
      const bx = this.d.x - bw / 2
      const by = this.d.y + 42 * this.s
      chamfer(ctx, bx, by, bw, 8 * u, 3 * u)
      ctx.fillStyle = 'rgba(10,8,7,0.78)'
      ctx.fill()
      chamfer(ctx, bx + 2, by + 2, Math.max(0, (bw - 4) * clamp(this.breath / 1.15, 0, 1)), 4 * u, 2 * u)
      ctx.fillStyle = this.breath > 0.85 ? C.gold : C.ember
      ctx.fill()
    }

    if (this.tideBanner > 0) {
      ctx.save()
      ctx.globalAlpha = clamp(this.tideBanner / 0.4, 0, 1)
      text(ctx, 'COIN TIDE', w / 2, this.h * 0.28, 28 * u, { align: 'center', color: C.gold, shadow: 4 * u })
      ctx.restore()
    }
    if (this.goalBanner > 0) {
      ctx.save()
      ctx.globalAlpha = clamp(this.goalBanner / 0.45, 0, 1)
      text(ctx, '200 COINS', w / 2, this.h * 0.34, 36 * u, { align: 'center', color: C.teal, shadow: 5 * u })
      ctx.restore()
    }

    if (this.flyBanner > 0) {
      const k = this.flyBanner / 0.9
      ctx.save()
      ctx.globalAlpha = clamp(k * 2, 0, 1)
      text(ctx, 'FLY!', w / 2, this.h * 0.42, 110 * u * (1.4 - k * 0.4), {
        align: 'center',
        baseline: 'middle',
        color: C.emberHot,
        shadow: 6 * u,
      })
      ctx.restore()
    }
  }

  private drawOver() {
    const ctx = this.ctx
    const { w, h, u, t } = this
    const a = ease(this.modeT / 0.4)
    ctx.fillStyle = `rgba(8,6,5,${0.6 * a})`
    ctx.fillRect(0, 0, w, h)

    const pw = Math.min(w - 24, 580 * u)
    let ph = 450 * u
    const k = ph > h - 20 ? (h - 20) / ph : 1
    ph *= k
    const px = (w - pw) / 2
    const py = (h - ph) / 2
    ctx.save()
    ctx.globalAlpha = a
    ctx.translate(0, (1 - a) * 30 * u)
    drawPanel(ctx, px, py, pw, ph, u)

    const rank = [...RANKS].reverse().find(([min]) => this.score >= min)![1]
    text(ctx, this.overReason === 'time' ? 'RUN COMPLETE' : 'SHOT DOWN', w / 2, py + 40 * u * k, Math.max(11, 13 * u), {
      display: false,
      align: 'center',
      color: this.overReason === 'time' ? C.teal : C.danger,
      track: 6 * u,
    })
    text(ctx, this.coinsGot >= 200 ? 'GOAL REACHED' : 'SHORT OF 200', w / 2, py + 78 * u * k, Math.max(16, 22 * u * k), {
      align: 'center',
      color: this.coinsGot >= 200 ? C.teal : C.bone,
      shadow: 3 * u,
    })

    const sg = ctx.createLinearGradient(0, py + 100 * u * k, 0, py + 176 * u * k)
    sg.addColorStop(0, C.gold)
    sg.addColorStop(1, C.ember)
    text(ctx, `${this.coinsGot}`, w / 2, py + 168 * u * k, 72 * u * k, {
      align: 'center',
      color: sg,
      shadow: 5 * u,
    })
    text(ctx, 'COINS', w / 2, py + 198 * u * k, Math.max(11, 13 * u), {
      display: false,
      align: 'center',
      color: C.gold,
      track: 4 * u,
    })

    if (this.newBest && this.modeT > 1.3) {
      const st = ease((this.modeT - 1.3) / 0.25)
      ctx.save()
      ctx.translate(w / 2 + pw * 0.3, py + 120 * u * k)
      ctx.rotate(-0.18)
      ctx.scale(2 - st, 2 - st)
      ctx.globalAlpha = st * a
      chamfer(ctx, -58 * u, -16 * u, 116 * u, 32 * u, 6 * u)
      ctx.strokeStyle = C.ember
      ctx.lineWidth = 3 * u
      ctx.stroke()
      text(ctx, 'NEW BEST', 0, 1, 15 * u, { align: 'center', baseline: 'middle', color: C.emberHot })
      ctx.restore()
    } else {
      text(ctx, `BEST ${this.bestCoins} COINS   ·   SCORE ${this.score.toLocaleString()}   ·   ${rank}`, w / 2, py + 222 * u * k, Math.max(10, 12 * u), {
        display: false,
        align: 'center',
        color: C.ash,
        track: 2 * u,
      })
    }

    const cols = [
      { draw: (x: number, y: number) => drawLantern(ctx, x, y, 0.42 * u * k, t, 0), v: this.stats.lanterns, l: 'LANTERNS' },
      { draw: (x: number, y: number) => drawWraith(ctx, x, y, 0.42 * u * k, t, 0), v: this.stats.wraiths + this.stats.brutes, l: 'WRAITHS' },
      { draw: (x: number, y: number) => drawCoin(ctx, x, y, 10 * u * k, Math.sin(t * 1.5) * 0.9, t), v: this.coinsGot, l: 'COINS' },
      { draw: null, v: `x${this.bestMult}`, l: 'TOP COMBO' },
    ]
    const cw = (pw - 40 * u) / cols.length
    const sy = py + 266 * u * k
    cols.forEach((c, i) => {
      const cx = px + 20 * u + cw * (i + 0.5)
      if (c.draw) c.draw(cx, sy - 6 * u)
      else text(ctx, String(c.v), cx, sy + 4 * u, 22 * u * k, { align: 'center', baseline: 'middle', color: C.teal })
      if (c.draw) text(ctx, String(c.v), cx, sy + 40 * u * k, 20 * u * k, { align: 'center', color: C.bone })
      text(ctx, c.l, cx, sy + 60 * u * k, Math.max(9, 11 * u), {
        display: false,
        align: 'center',
        color: C.ash,
        track: 2 * u,
      })
    })

    if (this.modeT > 0.9) {
      const bw = Math.min(240 * u, (pw - 60 * u) * 0.58)
      const bh = 56 * u * Math.max(0.8, k)
      const by = py + ph - bh - 28 * u * k
      const sw2 = Math.min(170 * u, (pw - 60 * u) * 0.38)
      const gap = 14 * u
      const total = bw + sw2 + gap
      this.button('again', 'PLAY AGAIN', w / 2 - total / 2 + bw / 2, by, bw, bh, true)
      this.button('howto', 'HOW TO PLAY', w / 2 + total / 2 - sw2 / 2, by + 4 * u, sw2, bh - 8 * u, false)
    }
    ctx.restore()
  }

  private drawPaused() {
    const ctx = this.ctx
    const { w, h, u } = this
    ctx.fillStyle = 'rgba(8,6,5,0.7)'
    ctx.fillRect(0, 0, w, h)
    const cy = h / 2 - 60 * u
    text(ctx, 'PAUSED', w / 2, cy, 64 * u, { align: 'center', baseline: 'middle', color: C.bone, shadow: 5 * u })
    const bw = Math.min(260 * u, w * 0.7)
    const bh = 58 * u
    this.button('resume', 'RESUME', w / 2, cy + 56 * u, bw, bh, true)
    this.button('help', 'HOW TO PLAY', w / 2, cy + 56 * u + bh + 16 * u, bw, bh - 8 * u, false)
    if (this.ctrl !== 'touch') {
      text(ctx, 'ESC TO RESUME  ·  H FOR HOW TO PLAY', w / 2, cy + 56 * u + bh * 2 + 52 * u, Math.max(11, 13 * u), {
        display: false,
        align: 'center',
        color: C.ash,
        track: 3 * u,
      })
    }
    this.muteButton()
  }

  private pauseButton() {
    const u = this.u
    const r = 20 * u
    const x = this.w - 82 * u
    const y = 40 * u
    this.buttons.push({ id: 'pause', x: x - r, y: y - r, w: r * 2, h: r * 2, label: '', primary: false })
    drawPauseIcon(this.ctx, x, y, r, this.hovered('pause'))
  }
}
