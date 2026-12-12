const TAU = Math.PI * 2
const STAR_COUNT = 240
const CONSTELLATION_RADIUS = 145
const LINK_DISTANCE = 112
const MAX_SHOCK_RINGS = 6

function createRng(seed) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function wrapCoord(value, span, margin) {
  const total = span + margin * 2
  return ((((value + margin) % total) + total) % total) - margin
}

function createStars() {
  const rand = createRng(20260417)
  const stars = []
  const layerCounts = [120, 80, 40] // far, mid, near

  for (let layer = 0; layer < layerCounts.length; layer++) {
    const count = layerCounts[layer]
    for (let i = 0; i < count; i++) {
      const tintPick = rand()
      const rgb =
        tintPick < 0.42
          ? '157, 193, 255' // #9DC1FF
          : tintPick < 0.88
            ? '232, 237, 247' // #E8EDF7
            : '124, 174, 255' // soft ice-azure

      const depth =
        layer === 0
          ? 0.18 + rand() * 0.16
          : layer === 1
            ? 0.44 + rand() * 0.24
            : 0.78 + rand() * 0.34

      const radius =
        layer === 0
          ? 0.58 + rand() * 0.48
          : layer === 1
            ? 0.92 + rand() * 0.62
            : 1.32 + rand() * 0.92

      const baseAlpha =
        layer === 0
          ? 0.20 + rand() * 0.22
          : layer === 1
            ? 0.36 + rand() * 0.30
            : 0.56 + rand() * 0.34

      stars.push({
        u: rand(),
        v: rand(),
        layer,
        depth,
        radius,
        baseAlpha,
        rgb,
        phase: rand() * TAU,
        twinkleSpeed: 0.55 + rand() * 1.25,
        driftX: (2.2 + rand() * 5.2) * depth * (rand() > 0.15 ? 1 : -0.6),
        driftY: -(1.0 + rand() * 2.8) * depth,
        halo: layer === 2 && rand() > 0.65,
        ox: 0,
        oy: 0,
        vx: 0,
        vy: 0,
        sx: 0,
        sy: 0,
      })
    }
  }

  return stars
}

function createDustPockets() {
  const rand = createRng(9041)
  const palettes = ['157, 193, 255', '232, 237, 247', '157, 193, 255', '232, 237, 247']
  return palettes.map((rgb, index) => ({
    u: 0.18 + (index % 2) * 0.58 + (rand() - 0.5) * 0.16,
    v: 0.20 + Math.floor(index / 2) * 0.54 + (rand() - 0.5) * 0.16,
    radiusFactor: 0.28 + rand() * 0.14,
    depth: 0.10 + rand() * 0.12,
    alpha: index % 2 === 0 ? 0.042 : 0.026,
    rgb,
    phase: rand() * TAU,
  }))
}

export function mountAmbientSky(canvas, { isHomeFn, isNeuralFn } = {}) {
  if (!canvas) {
    const noop = () => {}
    noop.sync = () => {}
    return noop
  }

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    const noop = () => {}
    noop.sync = () => {}
    return noop
  }

  const events = new AbortController()
  const listenerOpts = { signal: events.signal }
  const passiveOpts = { passive: true, signal: events.signal }
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')

  const stars = createStars()
  const pockets = createDustPockets()
  const shockRings = []
  const nearStars = []

  const pointer = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    active: false,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
  }

  let width = 1
  let height = 1
  let dpr = 1
  let rafId = 0
  let lastNow = 0
  let elapsedSeconds = 0
  let lastScrollY = window.scrollY || 0
  let lastScrollTime = performance.now()
  let scrollVel = 0
  let currentOpacity = 1
  let lastIsHome = null
  let lastIsNeural = null
  let suppressScrollImpulse = false
  let disposed = false

  function resolveRouteState() {
    const neural =
      typeof isNeuralFn === 'function'
        ? Boolean(isNeuralFn())
        : window.location.hash.startsWith('#/neural') || window.location.pathname === '/neural'
    const home = typeof isHomeFn === 'function' ? Boolean(isHomeFn()) : false
    return { home, neural }
  }

  function computeTargetState() {
    const { home, neural } = resolveRouteState()
    if (neural) {
      return { opacity: 0, home, neural }
    }
    if (!home) {
      return { opacity: 1.0, home, neural }
    }
    const vh = Math.max(window.innerHeight || height || 800, 320)
    const sy = Math.max(0, window.scrollY || 0)
    const t = clamp((sy - vh * 0.25) / (vh * 0.35), 0, 1)
    const smoothT = t * t * (3 - 2 * t)
    return { opacity: 0.18 + (1.0 - 0.18) * smoothT, home, neural }
  }

  function applyOpacity(targetState, dt, snap = false) {
    const routeChanged = lastIsHome !== targetState.home || lastIsNeural !== targetState.neural
    lastIsHome = targetState.home
    lastIsNeural = targetState.neural

    if (snap || routeChanged || !dt) {
      currentOpacity = targetState.opacity
    } else {
      const rate = 1 - Math.exp(-dt * 14)
      currentOpacity += (targetState.opacity - currentOpacity) * rate
    }
    canvas.style.opacity = currentOpacity.toFixed(3)
    canvas.style.visibility = currentOpacity <= 0.002 ? 'hidden' : 'visible'
  }

  function resize() {
    const rect = canvas.getBoundingClientRect()
    width = Math.max(1, rect.width || window.innerWidth || 1)
    height = Math.max(1, rect.height || window.innerHeight || 1)
    dpr = Math.min(window.devicePixelRatio || 1, 2)

    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const targetState = computeTargetState()
    applyOpacity(targetState, 0, true)
    if (targetState.neural) {
      ctx.clearRect(0, 0, width, height)
    } else {
      drawFrame(0, motionQuery.matches)
    }
  }

  function drawFrame(dt, isStatic) {
    ctx.clearRect(0, 0, width, height)

    const sy = window.scrollY || 0
    const margin = 24
    const maxDim = Math.max(width, height)

    // Subtle deep-space radial dust pockets
    for (let i = 0; i < pockets.length; i++) {
      const pocket = pockets[i]
      const drift = isStatic ? 0 : Math.sin(elapsedSeconds * 0.08 + pocket.phase) * 18
      const px = wrapCoord(pocket.u * width + drift, width, maxDim * 0.45)
      const py = wrapCoord(pocket.v * height - sy * pocket.depth * 0.18, height, maxDim * 0.45)
      const rad = maxDim * pocket.radiusFactor

      const grad = ctx.createRadialGradient(px, py, 0, px, py, rad)
      grad.addColorStop(0, `rgba(${pocket.rgb}, ${pocket.alpha})`)
      grad.addColorStop(0.55, `rgba(${pocket.rgb}, ${(pocket.alpha * 0.38).toFixed(4)})`)
      grad.addColorStop(1, `rgba(${pocket.rgb}, 0)`)

      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(px, py, rad, 0, TAU)
      ctx.fill()
    }

    // Update shock rings
    if (!isStatic && shockRings.length > 0) {
      for (let i = shockRings.length - 1; i >= 0; i--) {
        const ring = shockRings[i]
        ring.age += dt
        if (ring.age >= ring.duration) {
          shockRings.splice(i, 1)
          continue
        }
        const progress = ring.age / ring.duration
        const eased = 1 - Math.pow(1 - progress, 3)
        ring.radius = 6 + eased * ring.maxRadius
      }
    }

    nearStars.length = 0
    const radiusSq = CONSTELLATION_RADIUS * CONSTELLATION_RADIUS
    const springK = 24
    const damping = 7.2
    const pointerActive = !isStatic && pointer.active

    // Compute star positions and pointer physics
    for (let i = 0; i < stars.length; i++) {
      const star = stars[i]
      const baseX = wrapCoord(
        star.u * (width + margin * 2) + elapsedSeconds * star.driftX,
        width,
        margin,
      )
      const baseY = wrapCoord(
        star.v * (height + margin * 2) - sy * star.depth * 0.28 + elapsedSeconds * star.driftY,
        height,
        margin,
      )

      if (!isStatic && dt > 0) {
        const curX = baseX + star.ox
        const curY = baseY + star.oy

        if (pointerActive) {
          const dx = curX - pointer.x
          const dy = curY - pointer.y
          const distSq = dx * dx + dy * dy
          if (distSq < radiusSq) {
            const dist = Math.sqrt(distSq) || 0.001
            const falloff = 1 - dist / CONSTELLATION_RADIUS
            const repel = falloff * falloff * (240 + star.depth * 180) * dt
            star.vx += (dx / dist) * repel + pointer.vx * falloff * 0.015 * dt
            star.vy += (dy / dist) * repel + pointer.vy * falloff * 0.015 * dt
          }
        }

        for (let r = 0; r < shockRings.length; r++) {
          const ring = shockRings[r]
          const rdx = curX - ring.x
          const rdy = curY - ring.y
          const rDist = Math.hypot(rdx, rdy) || 0.001
          const band = Math.abs(rDist - ring.radius)
          if (band < 28) {
            const wave = (1 - band / 28) * (1 - ring.age / ring.duration)
            const impulse = wave * (320 + star.depth * 220) * dt
            star.vx += (rdx / rDist) * impulse
            star.vy += (rdy / rDist) * impulse
          }
        }

        star.vx += (-star.ox * springK - star.vx * damping) * dt
        star.vy += (-star.oy * springK - star.vy * damping) * dt
        star.ox = clamp(star.ox + star.vx * dt, -42, 42)
        star.oy = clamp(star.oy + star.vy * dt, -42, 42)
      } else {
        star.ox = 0
        star.oy = 0
        star.vx = 0
        star.vy = 0
      }

      const sx = baseX + star.ox
      const syPos = baseY + star.oy
      star.sx = sx
      star.sy = syPos

      if (pointerActive) {
        const dx = sx - pointer.x
        const dy = syPos - pointer.y
        const distSq = dx * dx + dy * dy
        if (distSq < radiusSq) {
          nearStars.push({ star, sx, sy: syPos, dist: Math.sqrt(distSq) })
        }
      }
    }

    // Draw pointer-reactive constellation links
    if (pointerActive && nearStars.length > 0) {
      ctx.lineWidth = 1

      for (let i = 0; i < nearStars.length; i++) {
        const a = nearStars[i]
        const cursorAlpha = (1 - a.dist / CONSTELLATION_RADIUS) * 0.28 * (0.65 + a.star.depth * 0.35)
        if (cursorAlpha > 0.015) {
          ctx.strokeStyle = `rgba(157, 193, 255, ${cursorAlpha.toFixed(3)})`
          ctx.beginPath()
          ctx.moveTo(pointer.x, pointer.y)
          ctx.lineTo(a.sx, a.sy)
          ctx.stroke()
        }

        for (let j = i + 1; j < nearStars.length; j++) {
          const b = nearStars[j]
          const dist = Math.hypot(a.sx - b.sx, a.sy - b.sy)
          if (dist < LINK_DISTANCE) {
            const prox = 1 - dist / LINK_DISTANCE
            const edgeFade = Math.min(1 - a.dist / CONSTELLATION_RADIUS, 1 - b.dist / CONSTELLATION_RADIUS)
            const linkAlpha = prox * (0.13 + edgeFade * 0.26)
            if (linkAlpha > 0.015) {
              ctx.strokeStyle = `rgba(157, 193, 255, ${linkAlpha.toFixed(3)})`
              ctx.beginPath()
              ctx.moveTo(a.sx, a.sy)
              ctx.lineTo(b.sx, b.sy)
              ctx.stroke()
            }
          }
        }
      }
    }

    // Draw click shock-rings
    if (!isStatic && shockRings.length > 0) {
      ctx.lineWidth = 1
      for (let i = 0; i < shockRings.length; i++) {
        const ring = shockRings[i]
        const progress = ring.age / ring.duration
        const alpha = (1 - progress) * (1 - progress) * 0.34
        if (alpha > 0.01) {
          ctx.strokeStyle = `rgba(157, 193, 255, ${alpha.toFixed(3)})`
          ctx.beginPath()
          ctx.arc(ring.x, ring.y, ring.radius, 0, TAU)
          ctx.stroke()
        }
      }
    }

    // Draw stars + scroll velocity micro-streaks
    const absVel = isStatic ? 0 : Math.abs(scrollVel)
    const velDir = scrollVel >= 0 ? 1 : -1

    for (let i = 0; i < stars.length; i++) {
      const star = stars[i]
      const sx = star.sx
      const syPos = star.sy
      if (sx < -16 || sx > width + 16 || syPos < -16 || syPos > height + 16) continue

      const twinkle = isStatic
        ? 0.88
        : 0.72 + 0.28 * Math.sin(elapsedSeconds * star.twinkleSpeed + star.phase)
      const alpha = clamp(star.baseAlpha * twinkle, 0.08, 0.96)

      const streak = isStatic ? 0 : Math.min(5, (absVel / 1100) * 5 * star.depth)
      if (streak > 0.35) {
        ctx.strokeStyle = `rgba(${star.rgb}, ${(alpha * 0.56).toFixed(3)})`
        ctx.lineWidth = Math.max(0.8, star.radius * 0.9)
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(sx, syPos)
        ctx.lineTo(sx, syPos + velDir * streak)
        ctx.stroke()
      }

      if (star.halo) {
        ctx.fillStyle = `rgba(157, 193, 255, ${(alpha * 0.16).toFixed(3)})`
        ctx.beginPath()
        ctx.arc(sx, syPos, star.radius * 2.5, 0, TAU)
        ctx.fill()
      }

      ctx.fillStyle = `rgba(${star.rgb}, ${alpha.toFixed(3)})`
      ctx.beginPath()
      ctx.arc(sx, syPos, star.radius, 0, TAU)
      ctx.fill()
    }
  }

  function step(now) {
    rafId = 0
    if (disposed || document.hidden) return

    suppressScrollImpulse = false
    const dt = lastNow ? Math.min((now - lastNow) / 1000, 0.05) : 0.016
    lastNow = now

    const targetState = computeTargetState()
    applyOpacity(targetState, dt, false)

    if ( targetState.neural ) {
      ctx.clearRect(0, 0, width, height)
      return
    }
    if (motionQuery.matches) {
      drawFrame(0, true)
      return
    }

    elapsedSeconds += dt
    scrollVel *= Math.exp(-dt * 6.5)
    pointer.vx *= Math.exp(-dt * 9)
    pointer.vy *= Math.exp(-dt * 9)

    drawFrame(dt, false)
    rafId = requestAnimationFrame(step)
  }

  function schedule() {
    if (disposed || rafId || document.hidden) return
    const targetState = computeTargetState()
    if (targetState.neural) {
      if (lastIsNeural !== targetState.neural || lastIsHome !== targetState.home || Math.abs(currentOpacity - targetState.opacity) > 0.001) {
        applyOpacity(targetState, 0, true)
        ctx.clearRect(0, 0, width, height)
      }
      return
    }
    if (motionQuery.matches) {
      applyOpacity(targetState, 0, true)
      drawFrame(0, true)
      return
    }
    lastNow = 0
    rafId = requestAnimationFrame(step)
  }

  function sync() {
    if (disposed) return
    lastScrollY = window.scrollY || 0
    scrollVel = 0
    suppressScrollImpulse = true
    const targetState = computeTargetState()
    applyOpacity(targetState, 0, true)
    if (motionQuery.matches || targetState.neural) {
      if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
      if (targetState.neural) ctx.clearRect(0, 0, width, height)
      else drawFrame(0, true)
    } else {
      schedule()
    }
  }

  window.addEventListener(
    'scroll',
    () => {
      const sy = window.scrollY || 0
      const dy = sy - lastScrollY
      lastScrollY = sy
      const now = performance.now()
      const sDt = Math.max((now - lastScrollTime) / 1000, 0.008)
      lastScrollTime = now

      if (!suppressScrollImpulse && Math.abs(dy) < Math.max(height * 0.9, 700)) {
        const instVel = clamp(dy / sDt, -2200, 2200)
        scrollVel = scrollVel * 0.45 + instVel * 0.55
      }

      const targetState = computeTargetState()
      if (targetState.neural) {
        if (lastIsNeural !== targetState.neural || lastIsHome !== targetState.home || Math.abs(currentOpacity - targetState.opacity) > 0.001) {
          applyOpacity(targetState, 0, true)
        }
      } else if (motionQuery.matches) {
        applyOpacity(targetState, 0, true)
        drawFrame(0, true)
      } else {
        schedule()
      }
    },
    passiveOpts,
  )

  window.addEventListener(
    'pointermove',
    (event) => {
      if (lastIsNeural) return
      if (event.pointerType === 'touch') {
        pointer.active = false
        return
      }
      const now = performance.now()
      const dt = pointer.lastTime ? Math.max((now - pointer.lastTime) / 1000, 0.008) : 0.016
      pointer.vx = clamp((event.clientX - pointer.lastX) / dt, -1200, 1200)
      pointer.vy = clamp((event.clientY - pointer.lastY) / dt, -1200, 1200)
      pointer.lastX = event.clientX
      pointer.lastY = event.clientY
      pointer.lastTime = now
      pointer.x = event.clientX
      pointer.y = event.clientY
      pointer.active = true
      schedule()
    },
    passiveOpts,
  )

  window.addEventListener(
    'pointerdown',
    (event) => {
      if (lastIsNeural) return
      if (shockRings.length >= MAX_SHOCK_RINGS) {
        shockRings.shift()
      }
      shockRings.push({
        x: event.clientX,
        y: event.clientY,
        radius: 6,
        maxRadius: 210,
        age: 0,
        duration: 0.72,
      })
      if (event.pointerType !== 'touch') {
        pointer.x = event.clientX
        pointer.y = event.clientY
        pointer.active = true
      }
      schedule()
    },
    passiveOpts,
  )

  document.documentElement.addEventListener(
    'pointerleave',
    () => {
      pointer.active = false
    },
    listenerOpts,
  )

  window.addEventListener(
    'blur',
    () => {
      pointer.active = false
    },
    listenerOpts,
  )

  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId)
          rafId = 0
        }
      } else {
        lastNow = 0
        schedule()
      }
    },
    listenerOpts,
  )

  motionQuery.addEventListener(
    'change',
    () => {
      sync()
    },
    listenerOpts,
  )

  const resizeObserver = typeof ResizeObserver === 'function'
    ? new ResizeObserver(resize)
    : null
  if (resizeObserver) {
    resizeObserver.observe(canvas)
  } else {
    window.addEventListener('resize', resize, passiveOpts)
  }

  resize()
  schedule()

  const unmount = () => {
    disposed = true
    events.abort()
    resizeObserver?.disconnect()
    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
  }
  unmount.sync = sync
  return unmount
}
