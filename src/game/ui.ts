import { C, FONT_D, FONT_U } from './palette'

export type Button = { id: string; x: number; y: number; w: number; h: number; label: string; primary: boolean }

type Ctx = CanvasRenderingContext2D

export function chamfer(ctx: Ctx, x: number, y: number, w: number, h: number, c: number) {
  ctx.beginPath()
  ctx.moveTo(x + c, y)
  ctx.lineTo(x + w - c, y)
  ctx.lineTo(x + w, y + c)
  ctx.lineTo(x + w, y + h - c)
  ctx.lineTo(x + w - c, y + h)
  ctx.lineTo(x + c, y + h)
  ctx.lineTo(x, y + h - c)
  ctx.lineTo(x, y + c)
  ctx.closePath()
}

export function spacing(ctx: Ctx, px: number) {
  ;(ctx as Ctx & { letterSpacing: string }).letterSpacing = `${px}px`
}

export function font(size: number, display = true, weight = 700) {
  return display ? `${size}px ${FONT_D}` : `${weight} ${size}px ${FONT_U}`
}

type TextOpts = {
  display?: boolean
  weight?: number
  color?: string | CanvasGradient
  align?: CanvasTextAlign
  baseline?: CanvasTextBaseline
  shadow?: number
  track?: number
}

export function text(ctx: Ctx, str: string, x: number, y: number, size: number, o: TextOpts = {}) {
  ctx.save()
  ctx.font = font(size, o.display ?? true, o.weight ?? 700)
  ctx.textAlign = o.align ?? 'left'
  ctx.textBaseline = o.baseline ?? 'alphabetic'
  spacing(ctx, o.track ?? 0)
  if (o.shadow) {
    ctx.fillStyle = C.ink
    ctx.fillText(str, x, y + o.shadow)
  }
  ctx.fillStyle = o.color ?? C.bone
  ctx.fillText(str, x, y)
  ctx.restore()
}

export function measure(ctx: Ctx, str: string, size: number, display = true, track = 0) {
  ctx.save()
  ctx.font = font(size, display)
  spacing(ctx, track)
  const w = ctx.measureText(str).width
  ctx.restore()
  return w
}

export function wrap(ctx: Ctx, str: string, size: number, maxW: number, display = false) {
  ctx.save()
  ctx.font = font(size, display, 500)
  const words = str.split(' ')
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line)
      line = w
    } else line = test
  }
  if (line) lines.push(line)
  ctx.restore()
  return lines
}

export function drawButton(ctx: Ctx, b: Button, hover: boolean, u: number, t: number) {
  const lift = hover ? 2 * u : 0
  const c = 12 * u
  ctx.save()
  if (b.primary) {
    const pulse = 0.5 + Math.sin(t * 3) * 0.5
    ctx.shadowColor = 'rgba(255,90,31,0.55)'
    ctx.shadowBlur = (18 + pulse * 14) * u
    chamfer(ctx, b.x, b.y + 5 * u, b.w, b.h, c)
    ctx.fillStyle = C.emberDeep
    ctx.fill()
    ctx.shadowBlur = 0
    chamfer(ctx, b.x, b.y - lift, b.w, b.h, c)
    const g = ctx.createLinearGradient(0, b.y - lift, 0, b.y - lift + b.h)
    g.addColorStop(0, hover ? '#ffb15e' : C.emberHot)
    g.addColorStop(1, C.ember)
    ctx.fillStyle = g
    ctx.fill()
    ctx.strokeStyle = C.ink
    ctx.lineWidth = 2.5 * u
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(b.x + c, b.y - lift + 3 * u)
    ctx.lineTo(b.x + b.w - c, b.y - lift + 3 * u)
    ctx.strokeStyle = 'rgba(255,241,194,0.55)'
    ctx.lineWidth = 2 * u
    ctx.stroke()
    text(ctx, b.label, b.x + b.w / 2, b.y - lift + b.h / 2 + 1 * u, Math.min(26 * u, b.h * 0.42), {
      align: 'center',
      baseline: 'middle',
      color: C.ink,
      track: 2 * u,
    })
  } else {
    chamfer(ctx, b.x, b.y - lift, b.w, b.h, c)
    ctx.fillStyle = hover ? 'rgba(242,232,213,0.14)' : 'rgba(20,17,15,0.75)'
    ctx.fill()
    ctx.strokeStyle = hover ? C.bone : 'rgba(242,232,213,0.35)'
    ctx.lineWidth = 1.6 * u
    ctx.stroke()
    text(ctx, b.label, b.x + b.w / 2, b.y - lift + b.h / 2 + 1 * u, Math.min(16 * u, b.h * 0.36), {
      align: 'center',
      baseline: 'middle',
      color: C.bone,
      track: 2 * u,
    })
  }
  ctx.restore()
}

export function drawPanel(ctx: Ctx, x: number, y: number, w: number, h: number, u: number) {
  ctx.save()
  chamfer(ctx, x, y, w, h, 18 * u)
  const g = ctx.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, 'rgba(26,21,18,0.94)')
  g.addColorStop(1, 'rgba(12,10,9,0.96)')
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = 'rgba(242,232,213,0.14)'
  ctx.lineWidth = 1.5 * u
  ctx.stroke()

  chamfer(ctx, x + 6 * u, y + 6 * u, w - 12 * u, h - 12 * u, 14 * u)
  ctx.strokeStyle = 'rgba(255,90,31,0.18)'
  ctx.lineWidth = 1 * u
  ctx.stroke()

  const L = 22 * u
  ctx.strokeStyle = C.ember
  ctx.lineWidth = 3 * u
  ctx.lineCap = 'square'
  const corners: [number, number, number, number][] = [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ]
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath()
    ctx.moveTo(cx + dx * 4 * u, cy + dy * (L + 4 * u))
    ctx.lineTo(cx + dx * 4 * u, cy + dy * 4 * u)
    ctx.lineTo(cx + dx * (L + 4 * u), cy + dy * 4 * u)
    ctx.stroke()
  }
  ctx.restore()
}

/** Brush-swash title logo. */
export function drawLogo(ctx: Ctx, cx: number, cy: number, size: number, t: number) {
  const word = 'ASHTRAIL'
  const track = size * 0.03
  const tw = measure(ctx, word, size, true, track)
  ctx.save()
  ctx.translate(cx, cy)

  ctx.save()
  ctx.rotate(-0.035)
  const sw = tw * 1.12
  const sh = size * 0.62
  ctx.lineCap = 'round'
  for (let i = 0; i < 30; i++) {
    const k = i / 29
    const yy = (k - 0.5) * sh + size * 0.08
    const x0 = -sw / 2 + Math.abs(Math.sin(i * 7.13)) * size * 0.7
    const x1 = sw / 2 - Math.abs(Math.sin(i * 3.71)) * size * 1.1
    ctx.beginPath()
    ctx.moveTo(x0, yy + size * 0.1)
    ctx.quadraticCurveTo(0, yy - size * 0.1 + Math.sin(i * 1.7) * 2, x1, yy)
    ctx.strokeStyle = i % 6 === 0 ? 'rgba(255,150,70,0.55)' : 'rgba(205,62,18,0.55)'
    ctx.lineWidth = sh / 16 + (i % 3)
    ctx.stroke()
  }
  for (let i = 0; i < 18; i++) {
    const fx = sw / 2 - size * 0.9 + Math.abs(Math.sin(i * 9.1)) * size * 1.4
    const fy = (Math.sin(i * 4.3) * 0.5) * sh + size * 0.08
    ctx.fillStyle = 'rgba(205,62,18,0.6)'
    ctx.fillRect(fx, fy, 2 + (i % 4) * 3, 2)
  }
  ctx.restore()

  ctx.font = font(size)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  spacing(ctx, track)
  for (let i = 7; i >= 1; i--) {
    ctx.fillStyle = i > 5 ? '#000' : C.ink
    ctx.fillText(word, i * size * 0.01, i * size * 0.013)
  }
  ctx.lineJoin = 'round'
  ctx.strokeStyle = C.ink
  ctx.lineWidth = size * 0.06
  ctx.strokeText(word, 0, 0)
  const g = ctx.createLinearGradient(0, -size * 0.45, 0, size * 0.45)
  g.addColorStop(0, '#fffaf0')
  g.addColorStop(0.55, C.bone)
  g.addColorStop(1, '#dcb98a')
  ctx.fillStyle = g
  ctx.fillText(word, 0, 0)

  const shine = ((t * 0.35) % 2.2) - 0.6
  ctx.save()
  ctx.globalCompositeOperation = 'source-atop'
  const sg = ctx.createLinearGradient(-tw / 2 + tw * shine - size, 0, -tw / 2 + tw * shine + size, 0)
  sg.addColorStop(0, 'rgba(255,255,255,0)')
  sg.addColorStop(0.5, 'rgba(255,220,160,0.55)')
  sg.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = sg
  ctx.fillText(word, 0, 0)
  ctx.restore()

  ctx.restore()
}
