import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { createBackdrop, createField, createDust, createCore } from './field.js'
import { createSignalNetwork } from './signalNetwork.js'

export function mountWindField(wind, userOptions = {}) {
  const stage = wind.querySelector('.wind-stage')
  const target = wind.querySelector('.wind-target')
  const playback = wind.querySelector('.wind-motion')
  const replayBtn = wind.querySelector('.wind-replay')
  const collapseBtn = wind.querySelector('.wind-collapse')
  const hint = wind.querySelector('.wind-hint')
  const nodeEls = Array.from(wind.querySelectorAll('[data-wind-node]'))

  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const touch = matchMedia('(pointer: coarse)')
  const compact = matchMedia('(max-width: 680px)')
  const narrow = matchMedia('(max-width: 480px)')
  const events = new AbortController()
  const options = { signal: events.signal }

  const onNavigate = typeof userOptions.onNavigate === 'function'
    ? userOptions.onNavigate
    : (to) => { window.location.hash = `#${to.replace(/^#/, '')}` }

  if (Array.isArray(userOptions.nodes)) {
    nodeEls.forEach((el, idx) => {
      const cfg = userOptions.nodes[idx]
      if (!cfg) return
      el.dataset.to = cfg.to
      const labelEl = el.querySelector('.wind-node-label')
      const previewEl = el.querySelector('.wind-node-preview')
      if (labelEl && cfg.label) labelEl.textContent = cfg.label
      if (previewEl && cfg.preview) previewEl.textContent = cfg.preview
    })
  }

  function fallback() {
    wind.dataset.state = 'fallback'
    if (target) target.disabled = true
    if (playback) playback.disabled = true
    nodeEls.forEach((el) => {
      el.tabIndex = 0
      el.removeAttribute('aria-hidden')
      el.style.transform = ''
      el.style.opacity = ''
      el.style.pointerEvents = ''
    })
  }

  let renderer
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    })
  } catch {
    fallback()
    return () => { events.abort() }
  }

  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.outputColorSpace = THREE.SRGBColorSpace

  const canvas = renderer.domElement
  stage.append(canvas)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#05070F')

  const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 50)
  const root = new THREE.Group()
  const quality = !touch.matches && innerWidth >= 680

  const backdrop = createBackdrop()
  const field = createField(quality)
  const dust = createDust(quality)
  const core = createCore()
  const network = createSignalNetwork()

  scene.add(backdrop.object, root, dust.object)
  root.add(field.object, network.group, core.group)

  const renderTarget = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: 0,
  })
  const composer = new EffectComposer(renderer, renderTarget)
  const renderPass = new RenderPass(scene, camera, null, new THREE.Color('#05070F'), 1)
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.45, 0.50)
  const outputPass = new OutputPass()
  composer.addPass(renderPass)
  composer.addPass(bloomPass)
  composer.addPass(outputPass)

  const ray = new THREE.Raycaster()
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)
  const mouse = new THREE.Vector2()
  const hit = new THREE.Vector3()
  const yaw = new THREE.Vector2()
  const orientation = new THREE.Vector2()
  const parallax = new THREE.Vector2()
  const wake = new THREE.Vector2()
  const desiredWake = new THREE.Vector2()
  const projVec = new THREE.Vector3()
  const lookTarget = new THREE.Vector3()
  const navTargetWorld = new THREE.Vector3()
  const navStartCam = new THREE.Vector3()

  let pointer
  let previous
  let seconds = 0
  let lastFrame = 0
  let frame = 0
  let transitionAt = -10
  let collapseAt = -10
  let fired = false
  let phase = motion.matches ? 'expanded' : 'field'
  let cameraBase = 9
  let baseRootX = 0
  let baseRootY = 0
  let visibleHeight = 6
  let bounds = { width: 1, height: 1, left: 0, top: 0 }
  let active = true
  let inView = true
  let paused = false
  let ambientPulseAt = 1.6
  let hoveredNode = -1
  let scrollRatio = 0
  let navState = null
  let navTimer = 0
  let targetHovered = false
  let coreHoverBoost = 0
  let coreScreen = { x: 0, y: 0 }
  const pointerStage = { active: false, x: 0, y: 0 }

  const clamp = THREE.MathUtils.clamp
  const smooth = (value, low, high) => THREE.MathUtils.smoothstep(value, low, high)

  function updateScrollRatio() {
    const refHeight = Math.max((bounds.height || window.innerHeight) * 0.85, 240)
    scrollRatio = clamp(window.scrollY / refHeight, 0, 1)
    wind.style.setProperty('--wind-scroll', scrollRatio.toFixed(4))
  }

  function syncButtons() {
    const isOpening = phase === 'opening'
    const isField = phase === 'field'
    if (target) {
      target.disabled = !isField
      target.tabIndex = isField ? 0 : -1
      target.setAttribute('aria-hidden', isField ? 'false' : 'true')
      target.setAttribute('aria-label', '点亮星核')
      target.title = '点一下展开'
      if (!isField) {
        targetHovered = false
        delete target.dataset.coreHover
      }
    }
    if (replayBtn) replayBtn.disabled = isOpening
    if (collapseBtn) collapseBtn.disabled = isOpening || phase === 'field'
    if (playback) playback.disabled = motion.matches
  }

  function projectUI(openness) {
    if (!bounds.width || !bounds.height) return
    scene.updateMatrixWorld(true)
    camera.updateMatrixWorld(true)

    // Project Stellar Core center onto 2D screen coordinates
    network.getCoreWorldPosition(projVec)
    projVec.project(camera)
    const cx = clamp((projVec.x * 0.5 + 0.5) * bounds.width, 40, bounds.width - 40)
    const cy = clamp((-projVec.y * 0.5 + 0.5) * bounds.height, 40, bounds.height - 40)
    coreScreen.x = cx
    coreScreen.y = cy

    if (target) {
      target.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, -50%)`
    }
    backdrop.uniforms.uCenter.value.set(cx / bounds.width, 1 - cy / bounds.height)

    // Project 4 destination HTML nodes onto 3D anchor stars
    const nodesVisible = openness > 0.42 && scrollRatio < 0.45 && !navState
    const nodeOpacity = nodesVisible ? clamp((openness - 0.42) / 0.45, 0, 1) * (1 - clamp(scrollRatio / 0.35, 0, 1)) : 0
    const interactive = nodeOpacity > 0.45

    const isNarrow = narrow.matches
    const padX = isNarrow ? 48 : compact.matches ? 56 : 78
    const padTop = isNarrow ? 68 : 52
    const padBottom = isNarrow ? Math.max(182, bounds.height * 0.36) : compact.matches ? 148 : 124

    for (let i = 0; i < nodeEls.length; i++) {
      const el = nodeEls[i]
      network.getNodeWorldPosition(i, projVec)
      projVec.project(camera)
      const px = clamp((projVec.x * 0.5 + 0.5) * bounds.width, padX, bounds.width - padX)
      const py = clamp((-projVec.y * 0.5 + 0.5) * bounds.height, padTop, bounds.height - padBottom)

      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`
      el.style.opacity = nodeOpacity.toFixed(3)
      el.style.pointerEvents = interactive ? 'auto' : 'none'
      el.dataset.align = px > bounds.width * 0.62 ? 'left' : 'right'
      el.tabIndex = interactive ? 0 : -1
      el.setAttribute('aria-hidden', interactive ? 'false' : 'true')
    }
  }

  function draw(now) {
    const reduced = motion.matches
    const elapsed = lastFrame ? Math.min((now - lastFrame) / 1000, 0.045) : 0
    if (!reduced && !paused) seconds += elapsed
    lastFrame = now

    let compression = 0
    let squeeze = 0
    let openness = 0
    let approach = 0
    let burst = 0

    if (phase === 'opening') {
      const age = reduced ? 2.0 : seconds - transitionAt
      compression = smooth(age, 0, 0.08) * (1 - smooth(age, 0.11, 0.24))
      squeeze = smooth(age, 0.10, 0.50) * (1 - smooth(age, 0.56, 0.84))
      burst = smooth(age, 0.46, 0.64) * (1 - smooth(age, 0.68, 1.06))
      approach = smooth(age, 0.52, 0.94) * (1 - smooth(age, 0.98, 1.75))
      openness = smooth(age, 0.58, 1.40)

      if (!reduced && !fired && age >= 0.58) {
        pulse()
        fired = true
      }

      if (age >= 1.40) {
        phase = 'expanded'
        wind.dataset.state = 'expanded'
        openness = 1
        syncButtons()
      }
    } else if (phase === 'expanded') {
      openness = 1
    } else if (phase === 'collapsing') {
      const age = reduced ? 1.0 : seconds - collapseAt
      openness = 1 - smooth(age, 0, 0.55)
      if (age >= 0.55) {
        phase = 'field'
        wind.dataset.state = 'field'
        openness = 0
        hoveredNode = -1
        ambientPulseAt = seconds + 4.2
        syncButtons()
      }
    }

    if (!reduced && phase === 'field' && seconds > ambientPulseAt) {
      pulse()
      ambientPulseAt = seconds + 4.2
    }

    const damping = 1 - Math.exp(-elapsed * 7)
    yaw.lerp(orientation, reduced ? 1 : damping)
    wake.lerp(desiredWake, reduced ? 1 : 1 - Math.exp(-elapsed * 21))
    desiredWake.multiplyScalar(Math.exp(-elapsed * 7))

    // Scroll-to-divider flattening
    const s = scrollRatio
    root.position.set(
      baseRootX * (1 - s * 0.92),
      baseRootY - s * (visibleHeight * 0.44),
      0,
    )
    dust.object.position.copy(root.position)

    const rx = (0.31 + yaw.y + parallax.y * 0.052) * (1 - s * 0.85)
    const ry = (-0.16 + yaw.x + parallax.x * 0.060) * (1 - s * 0.85)
    const rz = (-0.20 + openness * 0.18) * (1 - s * 0.88)
    root.rotation.set(rx, ry, rz)
    dust.object.rotation.set(rx * 0.45, ry * 0.45, 0)

    if (navState) {
      const navProgress = clamp((now - navState.startedAt) / navState.duration, 0, 1)
      const easeOut = 1 - Math.pow(1 - navProgress, 3)
      network.getNodeWorldPosition(navState.index, navTargetWorld)
      camera.position.lerpVectors(navStartCam, navTargetWorld, easeOut * 0.48)
      lookTarget.set(0, 0, 0).lerp(navTargetWorld, easeOut * 0.72)
      camera.lookAt(lookTarget)
      bloomPass.strength = 0.60 + easeOut * 0.52
      if (navProgress >= 1) {
        const dest = navState.to
        navState = null
        clearTimeout(navTimer)
        onNavigate(dest)
        return
      }
    } else {
      const camZ = cameraBase * (1 - approach * 0.17 + s * 0.24)
      const camY = s * 2.05
      camera.position.set(0, camY, camZ)
      lookTarget.set(0, -s * 1.45, 0)
      camera.lookAt(lookTarget)

      const idleBreath = reduced ? 0 : 0.035 * Math.sin(seconds * 1.2)
      bloomPass.strength = (0.54 + openness * 0.05 + idleBreath + burst * 0.50) * (1 - s * 0.35)
    }

    if (bounds.width && bounds.height) {
      scene.updateMatrixWorld(true)
      camera.updateMatrixWorld(true)
      network.getCoreWorldPosition(projVec)
      projVec.project(camera)
      coreScreen.x = clamp((projVec.x * 0.5 + 0.5) * bounds.width, 40, bounds.width - 40)
      coreScreen.y = clamp((-projVec.y * 0.5 + 0.5) * bounds.height, 40, bounds.height - 40)
    }

    const nearCore = phase === 'field'
      && scrollRatio < 0.45
      && pointerStage.active
      && Math.hypot(pointerStage.x - coreScreen.x, pointerStage.y - coreScreen.y) <= 90
    const isCoreHovered = phase === 'field' && scrollRatio < 0.45 && (targetHovered || nearCore)
    const desiredHoverBoost = isCoreHovered ? 1 : 0
    coreHoverBoost = THREE.MathUtils.lerp(coreHoverBoost, desiredHoverBoost, reduced ? 1 : 1 - Math.exp(-Math.max(elapsed, 0.016) * 10))
    if (target) {
      if (isCoreHovered) target.dataset.coreHover = '1'
      else delete target.dataset.coreHover
    }

    // Update shader uniforms
    field.uniforms.time.value = seconds
    field.uniforms.openness.value = openness
    field.uniforms.squeeze.value = squeeze
    field.uniforms.scrollProgress.value = s
    field.uniforms.activeArm.value = phase === 'expanded' ? hoveredNode : -1
    field.uniforms.force.value.copy(wake)

    dust.uniforms.time.value = seconds
    dust.uniforms.openness.value = openness
    dust.uniforms.squeeze.value = squeeze
    dust.uniforms.scrollProgress.value = s
    dust.uniforms.force.value.copy(wake)

    core.uniforms.time.value = seconds
    core.uniforms.compression.value = compression
    core.uniforms.scrollProgress.value = s
    core.uniforms.hoverBoost.value = coreHoverBoost
    core.uniforms.intensity.value = (0.98 + 0.10 * Math.sin(seconds * 1.3) + compression * 0.65 + coreHoverBoost * 0.28) + burst * 2.1

    backdrop.uniforms.uScroll.value = s

    network.update(seconds, openness, phase === 'expanded' ? hoveredNode : -1, s, camera, elapsed)

    composer.render()
    projectUI(openness)
  }

  function tick(now) {
    frame = 0
    if (!active || !inView || document.hidden) return
    draw(now)
    const hoverAnimating = Math.abs(coreHoverBoost - (target?.dataset.coreHover === '1' ? 1 : 0)) > 0.005
    if ((!motion.matches && !paused) || phase === 'opening' || phase === 'collapsing' || navState || hoverAnimating) {
      frame = requestAnimationFrame(tick)
    }
  }

  function schedule() {
    if (!frame && active && inView && !document.hidden) {
      frame = requestAnimationFrame(tick)
    }
  }

  function resize() {
    bounds = stage.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return

    const small = compact.matches
    const isNarrow = narrow.matches
    const pixelRatio = Math.min(devicePixelRatio, quality ? 1.5 : 1.15)
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(bounds.width, bounds.height, false)
    composer.setPixelRatio(pixelRatio)
    composer.setSize(bounds.width, bounds.height)
    const bloomScale = Math.min(pixelRatio, 1) * (quality ? 0.72 : 0.58)
    bloomPass.setSize(
      Math.max(64, Math.round(bounds.width * bloomScale)),
      Math.max(64, Math.round(bounds.height * bloomScale)),
    )
    dust.uniforms.ratio.value = pixelRatio

    camera.aspect = bounds.width / bounds.height
    cameraBase = small ? Math.max(10.2, 5.18 / camera.aspect) : Math.max(8.4, 7.6 / camera.aspect)
    camera.position.set(0, 0, cameraBase)
    camera.updateProjectionMatrix()

    visibleHeight = 2 * cameraBase * Math.tan((camera.fov * Math.PI) / 360)
    baseRootX = (small ? 0 : 0.065) * visibleHeight * camera.aspect
    baseRootY = (isNarrow ? 0.11 : small ? 0.08 : 0.035) * visibleHeight

    if (isNarrow) {
      network.setSpread(0.46, 0.78, 0.30)
    } else if (small) {
      network.setSpread(0.58, 0.84, 0.24)
    } else {
      network.setSpread(1.0, 1.0, 0)
    }

    updateScrollRatio()
    draw(performance.now())
    schedule()
  }

  function pulse(point) {
    field.uniforms.pulse.value = seconds
    dust.uniforms.pulse.value = seconds
    if (point) {
      field.uniforms.pulseOrigin.value.copy(point)
      dust.uniforms.pulseOrigin.value.copy(point)
    } else {
      field.uniforms.pulseOrigin.value.set(0, 0, 0)
      dust.uniforms.pulseOrigin.value.set(0, 0, 0)
    }
  }

  function locate(event) {
    if (!bounds.width || !bounds.height) return
    const rect = stage.getBoundingClientRect()
    mouse.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2,
    )
    ray.setFromCamera(mouse, camera)
    if (ray.ray.intersectPlane(plane, hit)) {
      root.worldToLocal(hit)
      field.uniforms.hand.value.copy(hit)
      dust.uniforms.hand.value.copy(hit)
    }
  }

  function move(event) {
    locate(event)
    if (!motion.matches && !paused) {
      parallax.copy(mouse)
      if (previous) {
        desiredWake.set(
          clamp((event.clientX - previous.x) / 14, -2.8, 2.8),
          clamp((previous.y - event.clientY) / 14, -2.8, 2.8),
        )
      }
      previous = { x: event.clientX, y: event.clientY }
    }
    if (pointer?.id === event.pointerId) {
      orientation.x = pointer.yaw + (event.clientX - pointer.x) * 0.011
      orientation.y = clamp(pointer.pitch + (event.clientY - pointer.y) * 0.008, -1.15, 1.15)
      schedule()
    }
  }

  function press(event) {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return
    pointer = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      yaw: orientation.x,
      pitch: orientation.y,
    }
    if (event.pointerType !== 'touch') {
      canvas.setPointerCapture(event.pointerId)
    }
  }

  function release(event) {
    if (pointer?.id !== event.pointerId) return
    if (event.type === 'pointerup' && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 8) {
      locate(event)
      pulse(hit)
    }
    pointer = undefined
    schedule()
  }

  function ignite() {
    if (phase === 'opening' || navState) return
    if (motion.matches) {
      phase = 'expanded'
      wind.dataset.state = 'expanded'
      syncButtons()
      draw(performance.now())
      return
    }
    phase = 'opening'
    wind.dataset.state = 'opening'
    fired = false
    transitionAt = seconds - (paused ? 2.0 : 0)
    orientation.set(0, 0)
    syncButtons()
    pulse()
    schedule()
  }

  function collapse() {
    if (phase === 'opening' || phase === 'field' || navState) return
    if (motion.matches) {
      phase = 'field'
      wind.dataset.state = 'field'
      hoveredNode = -1
      syncButtons()
      draw(performance.now())
      return
    }
    phase = 'collapsing'
    wind.dataset.state = 'collapsing'
    collapseAt = seconds - (paused ? 1.0 : 0)
    hoveredNode = -1
    syncButtons()
    schedule()
  }

  function toggleCore() {
    if (phase === 'expanded') collapse()
    else ignite()
  }

  function replay() {
    if (phase === 'opening' || navState) return
    if (motion.matches) {
      phase = 'expanded'
      wind.dataset.state = 'expanded'
      syncButtons()
      draw(performance.now())
      return
    }
    phase = 'opening'
    wind.dataset.state = 'opening'
    fired = false
    transitionAt = seconds - (paused ? 2.0 : 0)
    orientation.set(0, 0)
    hoveredNode = -1
    syncButtons()
    pulse()
    schedule()
  }

  function navigateNode(index, to) {
    if (navState || !to) return
    if (motion.matches || paused) {
      onNavigate(to)
      return
    }
    navStartCam.copy(camera.position)
    navState = {
      index,
      to,
      startedAt: performance.now(),
      duration: 280,
    }
    clearTimeout(navTimer)
    navTimer = setTimeout(() => {
      if (navState) {
        const dest = navState.to
        navState = null
        onNavigate(dest)
      }
    }, 340)
    schedule()
  }

  nodeEls.forEach((el, idx) => {
    el.addEventListener('pointerenter', () => {
      hoveredNode = idx
      schedule()
    }, options)
    el.addEventListener('pointerleave', () => {
      if (hoveredNode === idx) hoveredNode = -1
      schedule()
    }, options)
    el.addEventListener('focus', () => {
      hoveredNode = idx
      schedule()
    }, options)
    el.addEventListener('blur', () => {
      if (hoveredNode === idx) hoveredNode = -1
      schedule()
    }, options)
    el.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      const to = el.dataset.to || el.getAttribute('href')?.replace(/^#/, '')
      navigateNode(idx, to)
    }, options)
  })

  canvas.addEventListener('pointermove', move, options)
  canvas.addEventListener('pointerdown', press, options)
  canvas.addEventListener('pointerup', release, options)
  canvas.addEventListener('pointercancel', release, options)
  canvas.addEventListener('pointerleave', () => {
    previous = undefined
    parallax.set(0, 0)
  }, options)

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    active = false
    cancelAnimationFrame(frame)
    frame = 0
    canvas.hidden = true
    fallback()
  }, options)

  canvas.addEventListener('webglcontextrestored', () => {
    active = true
    canvas.hidden = false
    wind.dataset.state = phase
    syncButtons()
    schedule()
  }, options)

  window.addEventListener('scroll', () => {
    updateScrollRatio()
    if (inView) {
      draw(performance.now())
      schedule()
    }
  }, { passive: true, signal: events.signal })

  document.addEventListener('visibilitychange', () => {
    lastFrame = 0
    schedule()
  }, options)

  motion.addEventListener('change', () => {
    if (motion.matches && phase === 'field') {
      phase = 'expanded'
    }
    wind.dataset.state = phase
    syncButtons()
    lastFrame = 0
    draw(performance.now())
    schedule()
  }, options)

  if (playback) {
    playback.addEventListener('click', () => {
      paused = !paused
      if (paused && phase === 'opening') transitionAt = seconds - 2.0
      playback.setAttribute('aria-pressed', String(paused))
      lastFrame = 0
      schedule()
    }, options)
  }

  if (target) {
    target.addEventListener('click', toggleCore, options)
    target.addEventListener('pointerenter', () => {
      targetHovered = true
      schedule()
    }, options)
    target.addEventListener('pointerleave', () => {
      targetHovered = false
      schedule()
    }, options)
    target.addEventListener('focus', () => {
      targetHovered = true
      schedule()
    }, options)
    target.addEventListener('blur', () => {
      targetHovered = false
      schedule()
    }, options)
  }

  wind.addEventListener('pointermove', (event) => {
    const rect = stage.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    pointerStage.active = event.pointerType !== 'touch'
    pointerStage.x = event.clientX - rect.left
    pointerStage.y = event.clientY - rect.top
    schedule()
  }, { passive: true, signal: events.signal })

  wind.addEventListener('pointerleave', () => {
    pointerStage.active = false
    targetHovered = false
    schedule()
  }, options)

  if (replayBtn) replayBtn.addEventListener('click', replay, options)
  if (collapseBtn) collapseBtn.addEventListener('click', collapse, options)

  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(stage)

  const visibilityObserver = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting
    lastFrame = 0
    if (inView) updateScrollRatio()
    schedule()
  })
  visibilityObserver.observe(stage)

  if (touch.matches && hint) {
    hint.textContent = '点一下屏幕 · 滑一滑 · 点中间那颗星'
  }

  wind.dataset.state = phase
  syncButtons()
  resize()

  return () => {
    events.abort()
    clearTimeout(navTimer)
    resizeObserver.disconnect()
    visibilityObserver.disconnect()
    cancelAnimationFrame(frame)
    backdrop.dispose()
    field.dispose()
    dust.dispose()
    core.dispose()
    network.dispose()
    renderPass.dispose?.()
    bloomPass.dispose()
    outputPass.dispose()
    composer.dispose()
    renderTarget.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }
}
