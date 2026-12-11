import { TAU } from './palette'

type Layer = { c: HTMLCanvasElement; speed: number }
type Mote = { x: number; y: number; vx: number; vy: number; r: number; a: number; ember: boolean; ph: number }
type Comp = { k: number; a: number; ph: number; sharp: boolean }

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Ridge height that repeats exactly every P pixels, so layers tile seamlessly. */
function ridge(x: number, P: number, base: number, comps: Comp[]) {
  let y = base
  for (const c of comps) {
    const v = c.sharp
      ? 1 - Math.abs(Math.sin((Math.PI * c.k * x) / P + c.ph))
      : Math.sin((TAU * c.k * x) / P + c.ph)
    y -= c.a * v
  }
  return y
}

function canvas(w: number, h: number, dpr: number) {
  const c = document.createElement('canvas')
  c.width = Math.ceil(w * dpr)
  c.height = Math.ceil(h * dpr)
  const g = c.getContext('2d')!
  g.scale(dpr, dpr)
  return { c, g }
}

export class Background {
  private w = 0
  private h = 0
  private tile = 0
  private layers: Layer[] = []
  private vignette: HTMLCanvasElement | null = null
  private motes: Mote[] = []

  build(w: number, h: number, dpr: number) {
    this.w = w
    this.h = h
    this.tile = Math.ceil(Math.max(w, 1200))
    const T = this.tile
    const r = rng(7)

    const mountains = (
      base: number,
      comps: Comp[],
      top: string,
      bottom: string,
      rim: string,
      inkAlpha: number,
    ) => {
      const { c, g } = canvas(T, h, dpr)
      let minY = h
      g.beginPath()
      g.moveTo(0, h)
      for (let x = 0; x <= T; x += 4) {
        const y = ridge(x, T, base, comps)
        minY = Math.min(minY, y)
        g.lineTo(x, y)
      }
      g.lineTo(T, h)
      g.closePath()
      const grad = g.createLinearGradient(0, minY, 0, h)
      grad.addColorStop(0, top)
      grad.addColorStop(1, bottom)
      g.fillStyle = grad
      g.fill()

      // Sumi-e striations hanging off the ridge
      for (let i = 0; i < T / 5; i++) {
        const x = r() * T
        const y = ridge(x, T, base, comps)
        g.beginPath()
        g.moveTo(x, y + 2)
        g.lineTo(x + (r() - 0.5) * 6, y + 10 + r() * 70)
        g.strokeStyle = `rgba(8,6,5,${inkAlpha * (0.4 + r() * 0.6)})`
        g.lineWidth = 1 + r() * 2.5
        g.stroke()
      }

      g.beginPath()
      for (let x = 0; x <= T; x += 4) {
        const y = ridge(x, T, base, comps)
        if (x === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.strokeStyle = rim
      g.lineWidth = 1.5
      g.stroke()
      return c
    }

    const far = mountains(
      h * 0.7,
      [
        { k: 2, a: h * 0.13, ph: 0.4, sharp: true },
        { k: 5, a: h * 0.05, ph: 1.1, sharp: true },
        { k: 11, a: h * 0.018, ph: 0.2, sharp: false },
        { k: 23, a: h * 0.007, ph: 2.1, sharp: false },
      ],
      '#2b1e19',
      '#4a2c20',
      'rgba(255,130,70,0.22)',
      0.18,
    )

    const mid = mountains(
      h * 0.81,
      [
        { k: 3, a: h * 0.1, ph: 2.2, sharp: true },
        { k: 7, a: h * 0.04, ph: 0.7, sharp: true },
        { k: 17, a: h * 0.012, ph: 1.4, sharp: false },
      ],
      '#17110e',
      '#2c1b14',
      'rgba(255,110,50,0.28)',
      0.3,
    )

    // Rock spires with ember rim light
    const sp = canvas(T, h, dpr)
    {
      const g = sp.g
      const n = Math.max(3, Math.round(T / 280))
      for (let i = 0; i < n; i++) {
        const cx = ((i + 0.5) * T) / n + (r() - 0.5) * 60
        const wB = 44 + r() * 50
        const height = h * (0.26 + r() * 0.24)
        const topY = h - height
        const left: [number, number][] = []
        const right: [number, number][] = []
        const steps = 7
        for (let j = 0; j <= steps; j++) {
          const yy = h - (height * j) / steps
          const taperK = 1 - 0.45 * (j / steps)
          left.push([cx - (wB / 2) * taperK + (r() - 0.5) * 10, yy])
          right.push([cx + (wB / 2) * taperK + (r() - 0.5) * 10, yy])
        }
        g.beginPath()
        g.moveTo(left[0][0], left[0][1])
        for (const [x, y] of left) g.lineTo(x, y)
        g.lineTo(cx - wB * 0.1, topY - 8 - r() * 10)
        g.lineTo(cx + wB * 0.14, topY + 2)
        for (let j = right.length - 1; j >= 0; j--) g.lineTo(right[j][0], right[j][1])
        g.closePath()
        g.fillStyle = '#0f0b09'
        g.fill()

        g.beginPath()
        g.moveTo(left[0][0], left[0][1])
        for (const [x, y] of left) g.lineTo(x, y)
        g.lineTo(cx - wB * 0.1, topY - 8)
        g.strokeStyle = 'rgba(255,120,60,0.4)'
        g.lineWidth = 2
        g.stroke()

        g.strokeStyle = 'rgba(255,120,60,0.12)'
        g.lineWidth = 1.5
        for (let k = 1; k < 5; k++) {
          const yy = h - height * (k / 5)
          g.beginPath()
          g.moveTo(cx - wB * 0.3, yy)
          g.lineTo(cx + wB * 0.05, yy + 4)
          g.stroke()
        }
      }
      const comps: Comp[] = [
        { k: 4, a: h * 0.025, ph: 0.3, sharp: true },
        { k: 13, a: h * 0.01, ph: 1.2, sharp: false },
      ]
      g.beginPath()
      g.moveTo(0, h)
      for (let x = 0; x <= T; x += 4) g.lineTo(x, ridge(x, T, h * 0.92, comps))
      g.lineTo(T, h)
      g.closePath()
      g.fillStyle = '#0f0b09'
      g.fill()
    }

    // Foreground crust with glowing fissures
    const fg = canvas(T, h, dpr)
    {
      const g = fg.g
      const comps: Comp[] = [
        { k: 6, a: h * 0.022, ph: 0.9, sharp: true },
        { k: 15, a: h * 0.01, ph: 0.1, sharp: false },
        { k: 31, a: 5, ph: 2.4, sharp: false },
      ]
      g.beginPath()
      g.moveTo(0, h)
      for (let x = 0; x <= T; x += 3) g.lineTo(x, ridge(x, T, h * 0.975, comps))
      g.lineTo(T, h)
      g.closePath()
      g.fillStyle = '#060404'
      g.fill()
      for (let i = 0; i < T / 140; i++) {
        let x = 30 + r() * (T - 60)
        let y = ridge(x, T, h * 0.975, comps) + 4
        g.beginPath()
        g.moveTo(x, y)
        for (let k = 0; k < 4; k++) {
          x += (r() - 0.5) * 18
          y += 5 + r() * 7
          g.lineTo(x, y)
        }
        g.strokeStyle = 'rgba(255,100,35,0.75)'
        g.lineWidth = 1.6
        g.stroke()
      }
    }

    this.layers = [
      { c: far, speed: 0.08 },
      { c: mid, speed: 0.2 },
      { c: sp.c, speed: 0.45 },
      { c: fg.c, speed: 1 },
    ]

    const v = canvas(w, h, 1)
    const vg = v.g.createRadialGradient(w / 2, h * 0.48, Math.min(w, h) * 0.32, w / 2, h / 2, Math.hypot(w, h) * 0.62)
    vg.addColorStop(0, 'rgba(0,0,0,0)')
    vg.addColorStop(1, 'rgba(0,0,0,0.72)')
    v.g.fillStyle = vg
    v.g.fillRect(0, 0, w, h)
    this.vignette = v.c

    this.motes = []
    for (let i = 0; i < 70; i++) this.motes.push(this.mote(false, true))
    for (let i = 0; i < 26; i++) this.motes.push(this.mote(true, true))
  }

  private mote(ember: boolean, anywhere: boolean): Mote {
    const { w, h } = this
    return {
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : ember ? h + 10 : -10,
      vx: 0,
      vy: ember ? -(25 + Math.random() * 45) : 14 + Math.random() * 26,
      r: ember ? 1 + Math.random() * 1.6 : 0.8 + Math.random() * 1.6,
      a: ember ? 0.5 + Math.random() * 0.5 : 0.15 + Math.random() * 0.3,
      ember,
      ph: Math.random() * TAU,
    }
  }

  update(dt: number, speed: number) {
    for (const m of this.motes) {
      m.ph += dt * 3
      m.x += (-speed * (m.ember ? 0.55 : 0.35) - 12 + Math.sin(m.ph) * 10) * dt
      m.y += m.vy * dt
      if (m.x < -10) m.x += this.w + 20
      if (m.ember && m.y < -10) Object.assign(m, this.mote(true, false))
      if (!m.ember && m.y > this.h + 10) Object.assign(m, this.mote(false, false))
    }
  }

  draw(ctx: CanvasRenderingContext2D, scroll: number, t: number) {
    const { w, h } = this
    const sky = ctx.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#0a0807')
    sky.addColorStop(0.4, '#1a100c')
    sky.addColorStop(0.68, '#4a2113')
    sky.addColorStop(1, '#22100a')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)

    const sx = w * 0.7
    const sy = h * 0.44
    const R = Math.min(w, h) * 0.12
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    const halo = ctx.createRadialGradient(sx, sy, R * 0.6, sx, sy, R * 4.5)
    halo.addColorStop(0, 'rgba(255,100,35,0.28)')
    halo.addColorStop(1, 'rgba(255,100,35,0)')
    ctx.fillStyle = halo
    ctx.fillRect(0, 0, w, h)
    ctx.restore()
    const disc = ctx.createRadialGradient(sx - R * 0.2, sy - R * 0.2, R * 0.1, sx, sy, R)
    disc.addColorStop(0, '#ffe6b0')
    disc.addColorStop(0.65, '#ff8a3a')
    disc.addColorStop(1, '#e2531c')
    ctx.fillStyle = disc
    ctx.beginPath()
    ctx.arc(sx, sy, R, 0, TAU)
    ctx.fill()

    // Ink-brush cloud bars drifting across the sun
    ctx.fillStyle = 'rgba(12,8,6,0.88)'
    const bars = [
      [-0.35, 2.8, 0.1, 5],
      [0.12, 3.4, 0.08, -3.5],
      [0.5, 2.2, 0.07, 4],
    ]
    for (const [oy, len, th, spd] of bars) {
      const bw = R * len
      const bx = sx - bw / 2 + Math.sin(t * 0.05 * spd) * R * 0.6
      const by = sy + R * oy
      const bh = R * th
      ctx.beginPath()
      ctx.moveTo(bx, by)
      ctx.quadraticCurveTo(bx + bw * 0.5, by - bh * 1.2, bx + bw, by + bh * 0.2)
      ctx.quadraticCurveTo(bx + bw * 0.5, by + bh, bx, by)
      ctx.fill()
    }

    for (let i = 0; i < this.layers.length; i++) {
      const L = this.layers[i]
      const off = -((scroll * L.speed) % this.tile)
      ctx.drawImage(L.c, off, 0, this.tile, h)
      ctx.drawImage(L.c, off + this.tile, 0, this.tile, h)
      if (i === 0) this.fog(ctx, h * 0.6, h * 0.82, 'rgba(110,60,38,0.22)')
      if (i === 1) this.fog(ctx, h * 0.76, h * 0.95, 'rgba(70,38,26,0.25)')
    }
  }

  private fog(ctx: CanvasRenderingContext2D, y0: number, y1: number, col: string) {
    const g = ctx.createLinearGradient(0, y0, 0, y1)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(0.5, col)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, y0, this.w, y1 - y0)
  }

  drawMotes(ctx: CanvasRenderingContext2D) {
    for (const m of this.motes) {
      if (m.ember) continue
      ctx.fillStyle = `rgba(200,190,175,${m.a})`
      ctx.fillRect(m.x, m.y, m.r * 1.6, m.r)
    }
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const m of this.motes) {
      if (!m.ember) continue
      const a = m.a * (0.6 + Math.sin(m.ph * 2) * 0.4)
      ctx.fillStyle = `rgba(255,${120 + Math.round(Math.sin(m.ph) * 40)},50,${a})`
      ctx.beginPath()
      ctx.arc(m.x, m.y, m.r, 0, TAU)
      ctx.fill()
    }
    ctx.restore()
  }

  drawVignette(ctx: CanvasRenderingContext2D) {
    if (this.vignette) ctx.drawImage(this.vignette, 0, 0, this.w, this.h)
  }
}
