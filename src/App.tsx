import { useEffect, useRef } from 'react'
import { AshtrailGame } from './game/AshtrailGame'

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const game = new AshtrailGame(canvas)
    game.start()
    void document.fonts?.ready.then(() => game.resize())

    const local = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top] as const
    }
    const onMove = (e: PointerEvent) => game.pointerMove(...local(e), e.pointerType)
    const onDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId)
      game.pointerDown(...local(e), e.pointerType)
    }
    const onUp = () => game.pointerUp()
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
      if (e.repeat) return
      game.key(e.code, true)
    }
    const onKeyUp = (e: KeyboardEvent) => game.key(e.code, false)
    const onResize = () => game.resize()
    const onHide = () => {
      if (document.hidden) game.pause()
    }
    const noMenu = (e: Event) => e.preventDefault()

    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)
    canvas.addEventListener('contextmenu', noMenu)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('resize', onResize)
    window.addEventListener('blur', () => game.pause())
    document.addEventListener('visibilitychange', onHide)

    return () => {
      game.stop()
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('contextmenu', noMenu)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [])

  return <canvas ref={canvasRef} className="playfield" aria-label="Ashtrail — dragon arcade game" />
}
