import { C, TAU } from './palette'

type P = { x: number; y: number }
type Ctx = CanvasRenderingContext2D

function bez(a: P, b: P, c: P, d: P, t: number): P {
  const u = 1 - t
  return {
    x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x,
    y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y,
  }
}

function bezN(a: P, b: P, c: P, d: P, t: number) {
  const u = 1 - t
  const dx = 3 * u * u * (b.x - a.x) + 6 * u * t * (c.x - b.x) + 3 * t * t * (d.x - c.x)
  const dy = 3 * u * u * (b.y - a.y) + 6 * u * t * (c.y - b.y) + 3 * t * t * (d.y - c.y)
  const len = Math.hypot(dx, dy) || 1
  return { tx: dx / len, ty: dy / len, nx: -dy / len, ny: dx / len }
}

/** Tapered tube along a cubic curve — used for tail and neck. */
function taper(ctx: Ctx, a: P, b: P, c: P, d: P, w0: number, w1: number, steps = 18) {
  const L: P[] = []
  const R: P[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const p = bez(a, b, c, d, t)
    const n = bezN(a, b, c, d, t)
    const w = (w0 + (w1 - w0) * t) / 2
    L.push({ x: p.x + n.nx * w, y: p.y + n.ny * w })
    R.push({ x: p.x - n.nx * w, y: p.y - n.ny * w })
  }
  ctx.beginPath()
  ctx.moveTo(L[0].x, L[0].y)
  for (const p of L) ctx.lineTo(p.x, p.y)
  for (let i = R.length - 1; i >= 0; i--) ctx.lineTo(R[i].x, R[i].y)
  ctx.closePath()
}

function fillStroke(ctx: Ctx, fill: string | CanvasGradient, lw = 3) {
  ctx.fillStyle = fill
  ctx.fill()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = lw
  ctx.stroke()
}

export function glow(ctx: Ctx, x: number, y: number, r: number, rgb: string, a: number) {
  if (r <= 0 || a <= 0) return
  const prev = ctx.globalCompositeOperation
  ctx.globalCompositeOperation = 'lighter'
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `rgba(${rgb},${a})`)
  g.addColorStop(1, `rgba(${rgb},0)`)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
  ctx.globalCompositeOperation = prev
}

/* ───────────────────────── Dragon ───────────────────────── */

export type DragonPose = { flap: number; t: number; fire: number; tilt: number; alpha?: number }

/** Local mouth position (for muzzle math). Body centre is the origin. */
export const DRAGON_MOUTH = { x: 74, y: -24 }

export function drawDragon(ctx: Ctx, x: number, y: number, s: number, p: DragonPose) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(p.tilt)
  ctx.scale(s, s)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.globalAlpha = p.alpha ?? 1

  const body = ctx.createLinearGradient(0, -28, 0, 26)
  body.addColorStop(0, '#62574e')
  body.addColorStop(0.45, '#352e29')
  body.addColorStop(1, '#1b1714')

  wing(ctx, -4, -10, Math.sin(p.flap + 0.35), true)

  // Tail with dorsal spikes and ember spade
  const wv = Math.sin(p.t * 3.2) * 6
  const t0 = { x: -24, y: 4 }
  const t1 = { x: -52, y: 24 }
  const t2 = { x: -78, y: -4 + wv }
  const t3 = { x: -102, y: 6 + wv * 1.6 }
  for (const tt of [0.22, 0.42, 0.62, 0.8]) {
    const pt = bez(t0, t1, t2, t3, tt)
    const n = bezN(t0, t1, t2, t3, tt)
    const half = (20 + (5 - 20) * tt) / 2
    const bx = pt.x + n.nx * half * 0.8
    const by = pt.y + n.ny * half * 0.8
    const sz = 8 * (1 - tt * 0.45)
    ctx.beginPath()
    ctx.moveTo(bx - n.tx * sz * 0.6, by - n.ty * sz * 0.6)
    ctx.lineTo(bx + n.nx * sz + n.tx * sz * 0.7, by + n.ny * sz + n.ty * sz * 0.7)
    ctx.lineTo(bx + n.tx * sz * 0.6, by + n.ty * sz * 0.6)
    ctx.closePath()
    fillStroke(ctx, C.boneDim, 2)
  }
  taper(ctx, t0, t1, t2, t3, 21, 5)
  fillStroke(ctx, body)

  const tn = bezN(t0, t1, t2, t3, 1)
  ctx.save()
  ctx.translate(t3.x, t3.y)
  ctx.rotate(Math.atan2(tn.ty, tn.tx))
  glow(ctx, 10, 0, 18, '255,110,40', 0.45 + p.fire * 0.3)
  ctx.beginPath()
  ctx.moveTo(-3, 0)
  ctx.lineTo(8, -9)
  ctx.lineTo(21, 0)
  ctx.lineTo(8, 9)
  ctx.closePath()
  const sg = ctx.createLinearGradient(0, -9, 0, 9)
  sg.addColorStop(0, C.gold)
  sg.addColorStop(1, C.ember)
  fillStroke(ctx, sg, 2.5)
  ctx.restore()

  // Hind leg
  ctx.beginPath()
  ctx.ellipse(-14, 16, 10, 7.5, 0.35, 0, TAU)
  fillStroke(ctx, body)
  claws(ctx, -20, 22, 3)

  // Neck
  taper(ctx, { x: 6, y: -4 }, { x: 18, y: -14 }, { x: 26, y: -22 }, { x: 38, y: -26 }, 24, 16)
  fillStroke(ctx, body)

  // Body
  const bodyPath = () => {
    ctx.beginPath()
    ctx.moveTo(-31, 4)
    ctx.bezierCurveTo(-31, -15, -4, -23, 16, -15)
    ctx.bezierCurveTo(29, -9, 31, 10, 18, 18)
    ctx.bezierCurveTo(4, 26, -22, 23, -31, 4)
    ctx.closePath()
  }
  bodyPath()
  fillStroke(ctx, body)

  // Belly plates
  ctx.save()
  bodyPath()
  ctx.clip()
  ctx.beginPath()
  ctx.moveTo(-32, 13)
  ctx.quadraticCurveTo(-2, 35, 30, 6)
  ctx.strokeStyle = '#d9c7a4'
  ctx.lineWidth = 13
  ctx.stroke()
  ctx.strokeStyle = 'rgba(10,8,7,0.45)'
  ctx.lineWidth = 1.5
  for (let i = 1; i < 7; i++) {
    const t = i / 7
    const u = 1 - t
    const px = u * u * -32 + 2 * u * t * -2 + t * t * 30
    const py = u * u * 13 + 2 * u * t * 35 + t * t * 6
    ctx.beginPath()
    ctx.moveTo(px - 2, py - 7)
    ctx.lineTo(px + 2, py + 7)
    ctx.stroke()
  }
  ctx.restore()
  bodyPath()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 3
  ctx.stroke()

  // Furnace glow in the chest — brightens while breathing fire
  glow(ctx, 18, 6, 20, '255,110,40', 0.22 + p.fire * 0.55)

  // Back spikes
  const b0 = { x: -31, y: 4 }
  const b1 = { x: -31, y: -15 }
  const b2 = { x: -4, y: -23 }
  const b3 = { x: 16, y: -15 }
  for (const tt of [0.32, 0.52, 0.72, 0.9]) {
    const pt = bez(b0, b1, b2, b3, tt)
    const n = bezN(b0, b1, b2, b3, tt)
    const sz = 9
    ctx.beginPath()
    ctx.moveTo(pt.x - n.tx * 5, pt.y - n.ty * 5)
    ctx.lineTo(pt.x - n.nx * sz - n.tx * 6, pt.y - n.ny * sz - n.ty * 6)
    ctx.lineTo(pt.x + n.tx * 5, pt.y + n.ty * 5)
    ctx.closePath()
    fillStroke(ctx, C.boneDim, 2)
  }

  // Fore leg
  taper(ctx, { x: 10, y: 12 }, { x: 14, y: 20 }, { x: 18, y: 25 }, { x: 24, y: 26 }, 10, 7, 8)
  fillStroke(ctx, body, 2.5)
  claws(ctx, 23, 27, 3)

  head(ctx, 38, -28, p)

  wing(ctx, 2, -12, Math.sin(p.flap), false)

  ctx.restore()
}

function claws(ctx: Ctx, x: number, y: number, n: number) {
  ctx.strokeStyle = C.boneDim
  ctx.lineWidth = 2
  for (let i = 0; i < n; i++) {
    ctx.beginPath()
    ctx.moveTo(x + i * 3.5 - 3, y)
    ctx.lineTo(x + i * 3.5 - 1, y + 4)
    ctx.stroke()
  }
}

function head(ctx: Ctx, hx: number, hy: number, p: DragonPose) {
  ctx.save()
  ctx.translate(hx, hy)
  const jaw = p.fire * 0.28

  // Swept horns
  ctx.beginPath()
  ctx.moveTo(-6, -8)
  ctx.quadraticCurveTo(-20, -15, -34, -12)
  ctx.quadraticCurveTo(-20, -7, -2, -1)
  ctx.closePath()
  fillStroke(ctx, C.boneDim, 2.5)
  ctx.beginPath()
  ctx.moveTo(2, -11)
  ctx.quadraticCurveTo(-6, -24, -20, -27)
  ctx.quadraticCurveTo(-8, -17, 7, -7)
  ctx.closePath()
  fillStroke(ctx, C.bone, 2.5)

  // Cheek frill
  ctx.beginPath()
  ctx.moveTo(-6, 2)
  ctx.lineTo(-18, 6)
  ctx.lineTo(-8, 8)
  ctx.lineTo(-16, 13)
  ctx.lineTo(-2, 10)
  ctx.closePath()
  fillStroke(ctx, C.boneDim, 2)

  const hg = ctx.createLinearGradient(0, -16, 0, 12)
  hg.addColorStop(0, '#6a5e54')
  hg.addColorStop(1, '#2a2420')

  // Lower jaw (opens while firing)
  ctx.save()
  ctx.translate(4, 4)
  ctx.rotate(jaw)
  if (p.fire > 0.05) {
    ctx.beginPath()
    ctx.moveTo(0, -1)
    ctx.lineTo(30, -1)
    ctx.lineTo(28, 5)
    ctx.lineTo(4, 6)
    ctx.closePath()
    ctx.fillStyle = C.emberHot
    ctx.fill()
  }
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(29, 1)
  ctx.quadraticCurveTo(27, 7, 17, 8)
  ctx.quadraticCurveTo(5, 9, -2, 5)
  ctx.closePath()
  fillStroke(ctx, '#2a2420', 2.5)
  ctx.restore()

  // Upper head / snout
  ctx.beginPath()
  ctx.moveTo(-10, 0)
  ctx.bezierCurveTo(-10, -15, 6, -17, 14, -11)
  ctx.bezierCurveTo(20, -8, 28, -7, 34, -4)
  ctx.quadraticCurveTo(39, -2, 37, 3)
  ctx.lineTo(14, 5)
  ctx.quadraticCurveTo(0, 10, -10, 0)
  ctx.closePath()
  fillStroke(ctx, hg)

  // Teeth
  ctx.fillStyle = C.bone
  for (const tx of [22, 28, 33]) {
    ctx.beginPath()
    ctx.moveTo(tx - 2, 4)
    ctx.lineTo(tx, 8)
    ctx.lineTo(tx + 2, 4)
    ctx.closePath()
    ctx.fill()
  }

  // Snout ridge highlight
  ctx.beginPath()
  ctx.moveTo(4, -13)
  ctx.quadraticCurveTo(20, -9, 33, -4)
  ctx.strokeStyle = 'rgba(242,232,213,0.25)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  // Nostril
  ctx.beginPath()
  ctx.arc(32, -2, 1.4, 0, TAU)
  ctx.fillStyle = C.ink
  ctx.fill()
  if (p.fire > 0.05) glow(ctx, 36, 2, 22, '255,140,50', p.fire * 0.7)

  // Eye — teal accent with glow
  glow(ctx, 12, -6, 12, '63,214,207', 0.55)
  ctx.beginPath()
  ctx.ellipse(12, -6, 5, 3.2, -0.2, 0, TAU)
  ctx.fillStyle = C.teal
  ctx.fill()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(13, -6, 1, 2.8, 0, 0, TAU)
  ctx.fillStyle = C.ink
  ctx.fill()
  ctx.beginPath()
  ctx.arc(10.5, -7.2, 1, 0, TAU)
  ctx.fillStyle = '#e9fffd'
  ctx.fill()

  // Brow ridge
  ctx.beginPath()
  ctx.moveTo(5, -11)
  ctx.quadraticCurveTo(12, -13, 19, -9)
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 3
  ctx.stroke()

  ctx.restore()
}

function wing(ctx: Ctx, ax: number, ay: number, fl: number, back: boolean) {
  ctx.save()
  ctx.translate(ax, ay)
  ctx.rotate(-0.35 + fl * 0.62)
  ctx.scale(1, 0.84 + fl * 0.2)

  const path = () => {
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(-6, -32)
    ctx.lineTo(-26, -64)
    ctx.quadraticCurveTo(-35, -46, -55, -48)
    ctx.quadraticCurveTo(-50, -29, -63, -17)
    ctx.quadraticCurveTo(-45, -10, -30, 8)
    ctx.quadraticCurveTo(-14, 6, 0, 0)
    ctx.closePath()
  }

  const g = ctx.createLinearGradient(-4, -10, -50, -50)
  if (back) {
    g.addColorStop(0, '#4f1c0a')
    g.addColorStop(1, '#2a1108')
  } else {
    g.addColorStop(0, '#d2470f')
    g.addColorStop(0.55, '#8f2b0a')
    g.addColorStop(1, '#521808')
  }
  path()
  fillStroke(ctx, g)

  if (!back) {
    ctx.save()
    path()
    ctx.clip()
    glow(ctx, -14, -14, 30, '255,150,70', 0.25)
    ctx.restore()
  }

  const tips: [number, number][] = [
    [-26, -64],
    [-55, -48],
    [-63, -17],
  ]
  for (const [lw, col] of [
    [4, C.ink],
    [1.6, back ? '#3d3530' : '#7a6c61'],
  ] as const) {
    ctx.strokeStyle = col
    ctx.lineWidth = lw
    for (const [tx, ty] of tips) {
      ctx.beginPath()
      ctx.moveTo(-6, -32)
      ctx.lineTo(tx, ty)
      ctx.stroke()
    }
  }
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(-6, -32)
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 7
  ctx.stroke()
  ctx.strokeStyle = back ? '#3d3530' : '#5e534a'
  ctx.lineWidth = 3.5
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(-6, -32)
  ctx.quadraticCurveTo(-1, -40, 4, -37)
  ctx.strokeStyle = C.boneDim
  ctx.lineWidth = 2.5
  ctx.stroke()
  ctx.restore()
}

/* ───────────────────────── Enemies ───────────────────────── */

function wraithPath(ctx: Ctx, t: number) {
  const w = (k: number) => Math.sin(t * 5 + k * 1.3) * 4
  ctx.beginPath()
  ctx.moveTo(-6, -34)
  ctx.bezierCurveTo(-20, -32, -27, -12, -22, 6)
  ctx.lineTo(-18, 24 + w(0))
  ctx.lineTo(-11, 12)
  ctx.lineTo(-4, 30 + w(1))
  ctx.lineTo(3, 13)
  ctx.lineTo(10, 27 + w(2))
  ctx.lineTo(16, 10)
  ctx.lineTo(24, 22 + w(3))
  ctx.bezierCurveTo(27, 0, 20, -24, -6, -34)
  ctx.closePath()
}

export function drawWraith(
  ctx: Ctx,
  x: number,
  y: number,
  s: number,
  t: number,
  flash: number,
  opts: { brute?: boolean; angry?: boolean } = {},
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.lineJoin = 'round'

  for (let i = 0; i < 4; i++) {
    ctx.beginPath()
    ctx.arc(22 + i * 10, -2 + i * 5 + Math.sin(t * 3 + i) * 3, 9 - i * 1.8, 0, TAU)
    ctx.fillStyle = `rgba(90,80,72,${0.28 - i * 0.05})`
    ctx.fill()
  }

  if (opts.brute) {
    ctx.beginPath()
    ctx.moveTo(-14, -26)
    ctx.quadraticCurveTo(-30, -40, -26, -54)
    ctx.quadraticCurveTo(-20, -40, -6, -32)
    ctx.closePath()
    fillStroke(ctx, C.boneDim, 2.5)
    ctx.beginPath()
    ctx.moveTo(6, -28)
    ctx.quadraticCurveTo(16, -44, 26, -48)
    ctx.quadraticCurveTo(18, -36, 14, -22)
    ctx.closePath()
    fillStroke(ctx, C.boneDim, 2.5)
  }

  const g = ctx.createLinearGradient(0, -34, 0, 30)
  if (opts.brute) {
    g.addColorStop(0, '#5a3b2c')
    g.addColorStop(0.5, '#2e1f18')
    g.addColorStop(1, '#1a120e')
  } else {
    g.addColorStop(0, '#564d46')
    g.addColorStop(0.5, '#2e2824')
    g.addColorStop(1, '#1c1815')
  }
  wraithPath(ctx, t)
  fillStroke(ctx, g)

  ctx.beginPath()
  ctx.moveTo(-6, -32)
  ctx.bezierCurveTo(-18, -30, -24, -12, -20, 4)
  ctx.strokeStyle = 'rgba(200,188,170,0.28)'
  ctx.lineWidth = 2
  ctx.stroke()

  if (opts.brute) {
    ctx.save()
    wraithPath(ctx, t)
    ctx.clip()
    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = 'rgba(255,110,40,0.75)'
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.moveTo(-14, 4)
    ctx.lineTo(-8, 12)
    ctx.lineTo(-10, 20)
    ctx.moveTo(8, 0)
    ctx.lineTo(4, 9)
    ctx.lineTo(10, 16)
    ctx.stroke()
    ctx.restore()
  }

  ctx.beginPath()
  ctx.ellipse(-8, -12, 10, 12, -0.15, 0, TAU)
  ctx.fillStyle = '#050403'
  ctx.fill()
  ctx.strokeStyle = 'rgba(122,112,102,0.6)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  const eye = opts.angry ? '255,110,40' : '63,214,207'
  const core = opts.angry ? '#fff1c2' : '#dafffb'
  for (const ex of [-12, -4]) {
    glow(ctx, ex, -13, 9, eye, 0.75)
    ctx.beginPath()
    ctx.ellipse(ex, -13, 2.4, 1.5, -0.2, 0, TAU)
    ctx.fillStyle = core
    ctx.fill()
  }

  if (flash > 0) {
    wraithPath(ctx, t)
    ctx.fillStyle = `rgba(255,250,240,${flash * 0.85})`
    ctx.fill()
  }
  ctx.restore()
}

export function drawLantern(ctx: Ctx, x: number, y: number, s: number, t: number, flash: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.rotate(Math.sin(t * 1.6) * 0.08)
  ctx.lineJoin = 'round'

  glow(ctx, 0, 0, 58, '255,110,40', 0.32 + Math.sin(t * 4) * 0.06)

  ctx.beginPath()
  ctx.moveTo(-10, -30)
  ctx.lineTo(10, -30)
  ctx.lineTo(14, -23)
  ctx.lineTo(-14, -23)
  ctx.closePath()
  fillStroke(ctx, '#2e2925', 2.5)
  ctx.beginPath()
  ctx.moveTo(0, -30)
  ctx.lineTo(0, -38)
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 2.5
  ctx.stroke()

  const bodyPath = () => {
    ctx.beginPath()
    ctx.ellipse(0, -1, 21, 24, 0, 0, TAU)
  }
  const g = ctx.createRadialGradient(-5, -7, 2, 0, 0, 27)
  g.addColorStop(0, '#fff1c2')
  g.addColorStop(0.35, '#ffb04a')
  g.addColorStop(0.75, '#ff5a1f')
  g.addColorStop(1, '#9a3010')
  bodyPath()
  fillStroke(ctx, g)

  ctx.save()
  bodyPath()
  ctx.clip()
  ctx.strokeStyle = 'rgba(122,37,8,0.55)'
  ctx.lineWidth = 1.6
  for (const k of [0.35, 0.72]) {
    ctx.beginPath()
    ctx.ellipse(0, -1, 21 * k, 24, 0, 0, TAU)
    ctx.stroke()
  }
  for (const yy of [-15, 13]) {
    ctx.beginPath()
    ctx.moveTo(-22, yy)
    ctx.lineTo(22, yy)
    ctx.stroke()
  }
  ctx.restore()

  ctx.strokeStyle = C.tealDeep
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.arc(0, -1, 6.5, 0, TAU)
  ctx.moveTo(0, -10)
  ctx.lineTo(0, 8)
  ctx.moveTo(-4, 3)
  ctx.lineTo(4, 3)
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(-8, 22)
  ctx.lineTo(8, 22)
  ctx.lineTo(11, 28)
  ctx.lineTo(-11, 28)
  ctx.closePath()
  fillStroke(ctx, '#2e2925', 2.5)

  const sway = Math.sin(t * 3) * 5
  ctx.beginPath()
  ctx.moveTo(0, 28)
  ctx.quadraticCurveTo(sway * 0.6, 37, sway, 46)
  ctx.strokeStyle = C.teal
  ctx.lineWidth = 2.5
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, 31, 2.6, 0, TAU)
  ctx.fillStyle = C.teal
  ctx.fill()

  if (flash > 0) {
    bodyPath()
    ctx.fillStyle = `rgba(255,255,245,${flash * 0.8})`
    ctx.fill()
  }
  ctx.restore()
}

/* ───────────────────────── Pickups & FX ───────────────────────── */

/** Square-holed ember coin, spinning on its vertical axis. */
export function drawCoin(ctx: Ctx, x: number, y: number, r: number, spin: number, t: number, alpha = 1) {
  ctx.save()
  ctx.globalAlpha = alpha
  glow(ctx, x, y, r * 2.4, '255,180,70', 0.28)
  ctx.translate(x, y)
  const sx = Math.max(0.12, Math.abs(Math.cos(spin)))
  ctx.scale(sx, 1)

  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r)
  g.addColorStop(0, '#fff3c4')
  g.addColorStop(0.45, C.gold)
  g.addColorStop(1, '#d9661c')
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, TAU)
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = Math.max(1.5, r * 0.18)
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(0, 0, r * 0.7, 0, TAU)
  ctx.strokeStyle = 'rgba(150,60,15,0.7)'
  ctx.lineWidth = Math.max(1, r * 0.1)
  ctx.stroke()

  const hs = r * 0.27
  ctx.fillStyle = C.soot
  ctx.fillRect(-hs, -hs, hs * 2, hs * 2)
  ctx.strokeStyle = 'rgba(150,60,15,0.9)'
  ctx.lineWidth = Math.max(1, r * 0.09)
  ctx.strokeRect(-hs, -hs, hs * 2, hs * 2)
  ctx.restore()

  const glint = Math.sin(t * 2.4 + x * 0.05)
  if (glint > 0.85) sparkle(ctx, x - r * 0.35, y - r * 0.45, r * 0.9 * (glint - 0.85) * 6.6)
}

export function sparkle(ctx: Ctx, x: number, y: number, r: number) {
  if (r <= 0) return
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.fillStyle = 'rgba(255,248,225,0.95)'
  ctx.beginPath()
  ctx.moveTo(x, y - r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.quadraticCurveTo(x, y, x, y + r)
  ctx.quadraticCurveTo(x, y, x - r, y)
  ctx.quadraticCurveTo(x, y, x, y - r)
  ctx.fill()
  ctx.restore()
}

export function drawFireball(
  ctx: Ctx,
  x: number,
  y: number,
  vx: number,
  vy: number,
  trail: P[],
  s: number,
  t: number,
) {
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.lineCap = 'round'
  const pts = [...trail, { x, y }]
  const n = pts.length
  for (let i = 1; i < n; i++) {
    const a = i / (n - 1)
    ctx.strokeStyle = `rgba(255,${Math.round(50 + a * 100)},25,${a * 0.22})`
    ctx.lineWidth = (3 + a * 13) * s
    ctx.beginPath()
    ctx.moveTo(pts[i - 1].x, pts[i - 1].y)
    ctx.lineTo(pts[i].x, pts[i].y)
    ctx.stroke()
  }
  for (let i = 1; i < n; i++) {
    const a = i / (n - 1)
    ctx.strokeStyle = `rgba(255,235,180,${a * 0.35})`
    ctx.lineWidth = (1 + a * 3) * s
    ctx.beginPath()
    ctx.moveTo(pts[i - 1].x, pts[i - 1].y)
    ctx.lineTo(pts[i].x, pts[i].y)
    ctx.stroke()
  }
  ctx.restore()
  glow(ctx, x, y, 26 * s, '255,150,60', 0.5)

  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.translate(x, y)
  ctx.rotate(Math.atan2(vy, vx))
  ctx.scale(s, s)
  const fl = Math.sin(t * 40 + x) * 3
  ctx.beginPath()
  ctx.moveTo(12, 0)
  ctx.bezierCurveTo(12, -10, -4, -10, -24 - fl, 0)
  ctx.bezierCurveTo(-4, 10, 12, 10, 12, 0)
  const g = ctx.createLinearGradient(12, 0, -24, 0)
  g.addColorStop(0, '#fff6d8')
  g.addColorStop(0.35, '#ffb347')
  g.addColorStop(0.7, 'rgba(255,90,31,0.85)')
  g.addColorStop(1, 'rgba(255,60,20,0)')
  ctx.fillStyle = g
  ctx.fill()
  ctx.beginPath()
  ctx.arc(5, 0, 4.5, 0, TAU)
  ctx.fillStyle = '#fffbe8'
  ctx.fill()
  ctx.restore()
}

/* ───────────────────────── Icons ───────────────────────── */

export function drawFlame(ctx: Ctx, x: number, y: number, r: number, on: boolean, t: number) {
  ctx.save()
  ctx.translate(x, y)
  const wob = on ? Math.sin(t * 8) * r * 0.06 : 0
  const path = (k: number) => {
    ctx.beginPath()
    ctx.moveTo(wob, -r * k)
    ctx.bezierCurveTo(r * 0.95 * k, -r * 0.15 * k, r * 0.8 * k, r * k, 0, r * k)
    ctx.bezierCurveTo(-r * 0.8 * k, r * k, -r * 0.95 * k, -r * 0.15 * k, wob, -r * k)
    ctx.closePath()
  }
  if (on) {
    glow(ctx, 0, r * 0.2, r * 2.2, '255,110,40', 0.35)
    const g = ctx.createLinearGradient(0, -r, 0, r)
    g.addColorStop(0, C.gold)
    g.addColorStop(1, C.ember)
    path(1)
    fillStroke(ctx, g, Math.max(1.5, r * 0.16))
    ctx.translate(0, r * 0.3)
    path(0.45)
    ctx.fillStyle = C.emberCore
    ctx.fill()
  } else {
    path(1)
    ctx.fillStyle = 'rgba(46,41,37,0.85)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(242,232,213,0.22)'
    ctx.lineWidth = Math.max(1.2, r * 0.12)
    ctx.stroke()
  }
  ctx.restore()
}

export function drawPauseIcon(ctx: Ctx, x: number, y: number, r: number, hover: boolean) {
  ctx.save()
  ctx.translate(x, y)
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, TAU)
  ctx.fillStyle = hover ? 'rgba(242,232,213,0.14)' : 'rgba(20,17,15,0.7)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(242,232,213,0.28)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  const k = r / 20
  ctx.fillStyle = C.bone
  ctx.beginPath()
  ctx.roundRect(-7 * k, -8 * k, 5 * k, 16 * k, 1.5 * k)
  ctx.roundRect(2 * k, -8 * k, 5 * k, 16 * k, 1.5 * k)
  ctx.fill()
  ctx.restore()
}

export function drawSpeaker(ctx: Ctx, x: number, y: number, r: number, muted: boolean, hover: boolean) {
  ctx.save()
  ctx.translate(x, y)
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, TAU)
  ctx.fillStyle = hover ? 'rgba(242,232,213,0.14)' : 'rgba(20,17,15,0.7)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(242,232,213,0.28)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  const k = r / 20
  ctx.fillStyle = C.bone
  ctx.beginPath()
  ctx.moveTo(-9 * k, -4 * k)
  ctx.lineTo(-4 * k, -4 * k)
  ctx.lineTo(2 * k, -9 * k)
  ctx.lineTo(2 * k, 9 * k)
  ctx.lineTo(-4 * k, 4 * k)
  ctx.lineTo(-9 * k, 4 * k)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = muted ? C.ember : C.bone
  ctx.lineWidth = 2 * k
  ctx.lineCap = 'round'
  ctx.beginPath()
  if (muted) {
    ctx.moveTo(6 * k, -5 * k)
    ctx.lineTo(13 * k, 5 * k)
    ctx.moveTo(13 * k, -5 * k)
    ctx.lineTo(6 * k, 5 * k)
  } else {
    ctx.arc(3 * k, 0, 6 * k, -0.9, 0.9)
    ctx.moveTo(3 * k + 10 * k * Math.cos(-0.9), 10 * k * Math.sin(-0.9))
    ctx.arc(3 * k, 0, 10 * k, -0.9, 0.9)
  }
  ctx.stroke()
  ctx.restore()
}
