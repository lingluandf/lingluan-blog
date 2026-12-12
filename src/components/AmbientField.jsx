import { useEffect, useRef } from 'react'
import { mountAmbientSky } from '../wind/ambientSky'

export default function AmbientField({ pathname }) {
  const canvasRef = useRef(null)
  const pathnameRef = useRef(pathname)
  const skyRef = useRef(null)

  pathnameRef.current = pathname

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const unmount = mountAmbientSky(canvas, {
      isHomeFn: () => pathnameRef.current === '/',
      isNeuralFn: () => pathnameRef.current === '/neural' || pathnameRef.current === '/recall',
    })
    skyRef.current = unmount
    return () => {
      skyRef.current = null
      unmount()
    }
  }, [])

  useEffect(() => {
    skyRef.current?.sync?.()
  }, [pathname])

  return <canvas ref={canvasRef} className="ambient-sky" aria-hidden="true" />
}
