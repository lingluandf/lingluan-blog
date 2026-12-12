import * as THREE from 'three'

const TAU = Math.PI * 2
const BASE_LOCATIONS = [
  [-2.10, 1.08, 0.36],  // 0: 项目
  [1.78, 1.24, -0.32],  // 1: 文章
  [2.02, -0.82, 0.40],  // 2: 摄影
  [-1.62, -0.58, -0.36], // 3: 星图
]

export function createSignalNetwork() {
  const group = new THREE.Group()
  group.name = 'Wind destination signal network'

  const origin = new THREE.Vector3(0, 0, 0)
  const haloGeometry = new THREE.PlaneGeometry(1, 1)
  const orbGeometry = new THREE.SphereGeometry(0.056, 16, 16)
  const packetGeometry = new THREE.SphereGeometry(0.028, 12, 12)
  const ringGeometry = new THREE.BufferGeometry().setFromPoints(
    Array.from({ length: 56 }, (_, i) => new THREE.Vector3(Math.cos((i * TAU) / 56), Math.sin((i * TAU) / 56), 0)),
  )

  const colorIce = new THREE.Color('#9DC1FF')
  const colorSilver = new THREE.Color('#E8EDF7')

  const coreWhiteMaterial = new THREE.MeshBasicMaterial({ color: colorSilver })
  const packetMaterial = new THREE.MeshBasicMaterial({
    color: colorSilver,
    transparent: true,
    opacity: 0.92,
  })

  const routes = []
  let spreadX = 1
  let spreadY = 1
  let offsetY = 0

  function makeHaloMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: colorIce.clone() },
        uBoost: { value: 1.0 },
        uFade: { value: 1.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv - 0.5;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uBoost, uFade;
        varying vec2 vUv;
        void main() {
          float r = length(vUv) * 2.0;
          float glow = pow(max(0.0, 1.0 - r), 2.8);
          gl_FragColor = vec4(uColor * (0.95 + uBoost * 0.45), glow * 0.78 * uBoost * uFade);
        }
      `,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  }

  function makeFilamentMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpen: { value: 0 },
        uHighlight: { value: 0 },
        uDim: { value: 1 },
        uFade: { value: 1 },
        uIce: { value: colorIce },
        uSilver: { value: colorSilver },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime, uOpen, uHighlight, uDim, uFade;
        uniform vec3 uIce, uSilver;
        varying vec2 vUv;
        void main() {
          float t = vUv.x;
          float reveal = 1.0 - smoothstep(max(0.0, uOpen - 0.08), uOpen + 0.02, t);
          if (reveal <= 0.001) discard;
          float radial = sin(vUv.y * 3.14159265);
          float pulse = 0.55 + 0.45 * sin(t * 14.0 - uTime * (2.6 + uHighlight * 2.2));
          float ends = smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.93, t);
          vec3 col = mix(uIce, uSilver, clamp(0.28 + pulse * 0.35 + uHighlight * 0.45, 0.0, 1.0));
          float alpha = reveal * (0.28 + pulse * 0.32 + uHighlight * 0.55) * (0.65 + 0.35 * radial) * ends * uDim * uFade;
          gl_FragColor = vec4(col * (1.0 + uHighlight * 0.85), alpha);
        }
      `,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  }

  function buildCurve(i) {
    const [bx, by, bz] = BASE_LOCATIONS[i]
    const end = new THREE.Vector3(bx * spreadX, by * spreadY + offsetY, bz)
    const middle = end.clone().multiplyScalar(0.5)
    middle.x -= end.y * 0.24
    middle.y += end.x * 0.24
    middle.z += i % 2 ? -0.28 : 0.26
    return new THREE.QuadraticBezierCurve3(origin, middle, end)
  }

  for (let i = 0; i < BASE_LOCATIONS.length; i++) {
    const curve = buildCurve(i)
    const end = curve.v2.clone()

    const starGroup = new THREE.Group()
    starGroup.position.copy(end)
    group.add(starGroup)

    const haloMat = makeHaloMaterial()
    const halo = new THREE.Mesh(haloGeometry, haloMat)
    const baseRadius = 0.068
    halo.scale.setScalar(baseRadius * 11)

    const orb = new THREE.Mesh(orbGeometry, coreWhiteMaterial)
    const ringMat = new THREE.LineBasicMaterial({
      color: colorIce,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const ring = new THREE.LineLoop(ringGeometry, ringMat)
    ring.scale.setScalar(baseRadius * 2.4)
    ring.rotation.x = 0.72
    starGroup.add(halo, orb, ring)

    const beamGeo = new THREE.TubeGeometry(curve, 44, 0.013, 6, false)
    const beamMat = makeFilamentMaterial()
    const beam = new THREE.Mesh(beamGeo, beamMat)
    beam.renderOrder = 3

    const packet = new THREE.Mesh(packetGeometry, packetMaterial)
    packet.visible = false
    group.add(beam, packet)

    routes.push({
      index: i,
      starGroup,
      halo,
      haloMat,
      orb,
      ring,
      ringMat,
      beam,
      beamMat,
      packet,
      curve,
      baseRadius,
      hoverMix: 0,
    })
  }

  function setSpread(nextX, nextY, nextOffsetY = 0) {
    if (
      Math.abs(nextX - spreadX) < 0.01 &&
      Math.abs(nextY - spreadY) < 0.01 &&
      Math.abs(nextOffsetY - offsetY) < 0.01
    ) {
      return
    }
    spreadX = nextX
    spreadY = nextY
    offsetY = nextOffsetY
    for (const route of routes) {
      const curve = buildCurve(route.index)
      route.curve = curve
      route.starGroup.position.copy(curve.v2)
      route.beam.geometry.dispose()
      route.beam.geometry = new THREE.TubeGeometry(curve, 44, 0.013, 6, false)
    }
  }

  function update(timeSeconds, openness, hoveredIndex = -1, scrollProgress = 0, camera = null, delta = 0.016) {
    const amount = THREE.MathUtils.clamp(openness, 0, 1)
    const scrollFade = 1 - THREE.MathUtils.smoothstep(scrollProgress, 0.08, 0.72)
    group.visible = amount > 0.002 && scrollFade > 0.01
    if (!group.visible) return

    const smoothStep = 1 - Math.exp(-Math.max(delta, 0.008) * 10)
    const phase = THREE.MathUtils.euclideanModulo(timeSeconds, 4.2) / 4.2
    const hasHover = hoveredIndex >= 0 && hoveredIndex < routes.length

    for (const route of routes) {
      const { index, starGroup, halo, haloMat, orb, ring, ringMat, beamMat, packet, curve, baseRadius } = route
      const nodeReveal = THREE.MathUtils.smoothstep(amount, 0.14 + index * 0.08, 0.88)
      const beamOpen = THREE.MathUtils.smoothstep(amount, 0.04, 0.86)

      const targetHover = hoveredIndex === index ? 1 : 0
      route.hoverMix = THREE.MathUtils.lerp(route.hoverMix, targetHover, smoothStep)
      const h = route.hoverMix
      const dim = hasHover ? THREE.MathUtils.lerp(0.62, 1.0, h) : 1.0

      starGroup.scale.setScalar(Math.max(0.001, nodeReveal) * (1 + h * 0.42))
      starGroup.visible = nodeReveal > 0.01
      if (camera) {
        halo.quaternion.copy(camera.quaternion)
        halo.quaternion.premultiply(group.getWorldQuaternion(new THREE.Quaternion()).invert())
      }

      const pulseT = THREE.MathUtils.euclideanModulo(phase - index * 0.17, 1)
      const outbound = pulseT >= 0 && pulseT < 0.46
      const inbound = pulseT >= 0.62 && pulseT < 0.94
      packet.visible = nodeReveal > 0.75 && scrollFade > 0.35 && (outbound || inbound)
      if (packet.visible) {
        const progress = outbound ? pulseT / 0.46 : 1 - (pulseT - 0.62) / 0.32
        curve.getPoint(progress, packet.position)
        packet.scale.setScalar((0.85 + h * 0.5) * scrollFade)
      }

      const arrivalGlow = pulseT >= 0.42 && pulseT < 0.68
        ? Math.sin(Math.PI * (pulseT - 0.42) / 0.26)
        : 0

      halo.scale.setScalar(baseRadius * (10.5 + 5.0 * arrivalGlow + h * 4.5))
      haloMat.uniforms.uBoost.value = 1.0 + h * 0.85 + arrivalGlow * 0.45
      haloMat.uniforms.uFade.value = scrollFade * nodeReveal

      orb.scale.setScalar(1.0 + h * 0.28 + arrivalGlow * 0.18)
      ring.scale.setScalar(baseRadius * (2.4 + arrivalGlow * 0.6 + h * 0.8))
      ring.rotation.z = timeSeconds * 0.52 + index * 1.1
      ring.rotation.y = Math.sin(timeSeconds * 0.35 + index) * 0.45
      ringMat.opacity = (0.68 + h * 0.32) * scrollFade * nodeReveal

      beamMat.uniforms.uTime.value = timeSeconds
      beamMat.uniforms.uOpen.value = beamOpen
      beamMat.uniforms.uHighlight.value = h
      beamMat.uniforms.uDim.value = dim
      beamMat.uniforms.uFade.value = scrollFade
    }
  }

  function getNodeWorldPosition(index, target = new THREE.Vector3()) {
    const route = routes[index]
    if (!route) return target.set(0, 0, 0)
    return route.starGroup.getWorldPosition(target)
  }

  function getCoreWorldPosition(target = new THREE.Vector3()) {
    return group.getWorldPosition(target)
  }

  function dispose() {
    const resources = new Set()
    group.traverse((object) => {
      if (object.geometry) resources.add(object.geometry)
      if (object.material) resources.add(object.material)
    })
    for (const resource of resources) resource.dispose()
    group.removeFromParent()
    group.clear()
  }

  update(0, 0)
  return {
    group,
    update,
    setSpread,
    getNodeWorldPosition,
    getCoreWorldPosition,
    dispose,
  }
}
