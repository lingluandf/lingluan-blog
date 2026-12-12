import * as THREE from 'three'

const TAU = Math.PI * 2
const ARM_ANGLES = [
  Math.atan2(1.08, -2.10),  // 0: 项目 (upper-left)
  Math.atan2(1.24, 1.78),   // 1: 文章 (upper-right)
  Math.atan2(-0.82, 2.02),  // 2: 摄影 (lower-right)
  Math.atan2(-0.58, -1.62), // 3: 星图 (lower-left)
]

const PALETTE_ICE = new THREE.Color('#9DC1FF')
const PALETTE_AZURE = new THREE.Color('#5E97F6')
const PALETTE_SILVER = new THREE.Color('#E8EDF7')

function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function nearestArm(angle) {
  let best = 0
  let bestDist = Infinity
  for (let i = 0; i < ARM_ANGLES.length; i++) {
    let diff = Math.abs(angle - ARM_ANGLES[i]) % TAU
    if (diff > Math.PI) diff = TAU - diff
    if (diff < bestDist) {
      bestDist = diff
      best = i
    }
  }
  return bestDist < 0.72 ? best : -1
}

export function createBackdrop() {
  const geometry = new THREE.PlaneGeometry(2, 2)
  const uniforms = {
    uBg: { value: new THREE.Color('#05070F') },
    uPanel: { value: new THREE.Color('#0A0F1C') },
    uAccent: { value: new THREE.Color('#9DC1FF') },
    uCenter: { value: new THREE.Vector2(0.56, 0.54) },
    uScroll: { value: 0 },
  }
  const material = new THREE.ShaderMaterial({
    uniforms,
    depthWrite: false,
    depthTest: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.9999, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uBg, uPanel, uAccent;
      uniform vec2 uCenter;
      uniform float uScroll;
      varying vec2 vUv;
      void main() {
        vec2 delta = (vUv - uCenter) * vec2(1.15, 1.35);
        float d = length(delta);
        float nebula = exp(-d * d * 3.4) * (1.0 - uScroll * 0.75);
        float coreGlow = exp(-d * d * 14.0) * (1.0 - uScroll * 0.85);
        vec3 col = mix(uBg, uPanel, nebula * 0.92);
        col += uAccent * coreGlow * 0.055;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  const object = new THREE.Mesh(geometry, material)
  object.frustumCulled = false
  object.renderOrder = -10
  return {
    object,
    uniforms,
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

export function createField(quality) {
  const random = randomSource(1379)
  const guideClusters = 4
  const guidesPerCluster = 4
  const guideCount = guideClusters * guidesPerCluster
  const ambientCount = quality ? 304 : 204
  const count = guideCount + ambientCount
  const segments = quality ? 44 : 32
  const vertsPerRibbon = (segments + 1) * 2

  const totalVerts = count * vertsPerRibbon
  const totalIndices = count * segments * 6

  const positions = new Float32Array(totalVerts * 3)
  const tangents = new Float32Array(totalVerts * 3)
  const uvs = new Float32Array(totalVerts * 2)
  const inks = new Float32Array(totalVerts * 3)
  const metas = new Float32Array(totalVerts * 4)
  const indices = new Uint32Array(totalIndices)

  const ink = new THREE.Color()
  const pCurr = new THREE.Vector3()
  const pPrev = new THREE.Vector3()
  const pNext = new THREE.Vector3()
  const tan = new THREE.Vector3()

  let vCursor = 0
  let iCursor = 0

  for (let line = 0; line < count; line++) {
    const isGuide = line < guideCount
    const guideArm = isGuide ? Math.floor(line / guidesPerCluster) : -1
    const subIdx = isGuide ? line % guidesPerCluster : 0

    const profile = random()
    const inclination = random() * TAU
    const exposure = random()
    const filament = isGuide || exposure > 0.76
    const streak = !isGuide && exposure > 0.96

    const radius = isGuide
      ? 0.68 + (subIdx * 0.07)
      : 0.96 + profile * 2.38
    const height = isGuide
      ? (subIdx - 1.5) * 0.14
      : (random() - 0.5) * (1.35 + profile * 1.75)
    const twist = isGuide
      ? 1.15 + subIdx * 0.24
      : 0.72 + random() * 2.85
    const initial = isGuide
      ? ARM_ANGLES[guideArm] - twist * 0.62 + (subIdx - 1.5) * 0.11
      : random() * TAU

    const width = isGuide
      ? 0.017 + (3 - subIdx) * 0.0025
      : filament
        ? 0.012 + random() * 0.012
        : 0.0065 + random() * 0.009

    const strength = isGuide
      ? 0.42 + (3 - subIdx) * 0.06
      : filament
        ? 0.22 + random() ** 2 * 0.28
        : 0.08 + random() ** 2 * 0.14

    const mixFactor = isGuide ? 0.65 + (subIdx === 0 ? 0.28 : 0.05) : filament ? 0.58 + random() * 0.36 : random() * 0.72
    ink.copy(random() > 0.28 ? PALETTE_ICE : PALETTE_AZURE).lerp(PALETTE_SILVER, mixFactor)

    const midAngle = initial + 0.5 * twist
    const armIndex = isGuide ? guideArm : nearestArm(midAngle)

    function evalPoint(t, out) {
      const angle = initial + t * twist
      const armWave = Math.sin(angle * 2.0 - profile * 5.8)
      const wobble = Math.sin(angle + inclination)
      const winding = isGuide
        ? radius + t * (1.95 + subIdx * 0.22) + Math.sin(t * Math.PI) * 0.12
        : radius + (t - 0.5) * (0.95 + profile * 1.1) + armWave * 0.15
      const distance = streak ? winding * 1.24 : winding
      const zCurve = isGuide
        ? height * (1.0 - t * 0.25) + Math.sin(t * Math.PI + subIdx) * 0.22
        : height * (0.68 + 0.32 * Math.sin(angle - profile * 3.0)) + Math.sin(angle * 3.0 - inclination) * 0.08 + Math.sin(angle * 2.0) * 0.38
      out.set(
        Math.cos(angle) * distance,
        Math.sin(angle) * distance * 0.74 + wobble * 0.11,
        zCurve,
      )
    }

    const baseVertex = vCursor
    const eps = 0.015
    for (let s = 0; s <= segments; s++) {
      const t = s / segments
      evalPoint(t, pCurr)
      evalPoint(Math.max(0, t - eps), pPrev)
      evalPoint(Math.min(1, t + eps), pNext)
      tan.subVectors(pNext, pPrev)
      if (tan.lengthSq() < 1e-8) tan.set(1, 0, 0)
      else tan.normalize()

      for (let side = -1; side <= 1; side += 2) {
        const v3 = vCursor * 3
        const v2 = vCursor * 2
        const v4 = vCursor * 4

        positions[v3] = pCurr.x
        positions[v3 + 1] = pCurr.y
        positions[v3 + 2] = pCurr.z

        tangents[v3] = tan.x
        tangents[v3 + 1] = tan.y
        tangents[v3 + 2] = tan.z

        uvs[v2] = t
        uvs[v2 + 1] = side

        inks[v3] = ink.r
        inks[v3 + 1] = ink.g
        inks[v3 + 2] = ink.b

        metas[v4] = width
        metas[v4 + 1] = strength * (0.72 + 0.28 * Math.cos(t * 4.0 - inclination))
        metas[v4 + 2] = armIndex
        metas[v4 + 3] = isGuide ? 1.0 : 0.0

        vCursor++
      }
    }

    for (let s = 0; s < segments; s++) {
      const a = baseVertex + s * 2
      const b = a + 1
      const c = a + 2
      const d = a + 3
      indices[iCursor++] = a
      indices[iCursor++] = b
      indices[iCursor++] = c
      indices[iCursor++] = c
      indices[iCursor++] = b
      indices[iCursor++] = d
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aTangent', new THREE.BufferAttribute(tangents, 3))
  geometry.setAttribute('aUv', new THREE.BufferAttribute(uvs, 2))
  geometry.setAttribute('aInk', new THREE.BufferAttribute(inks, 3))
  geometry.setAttribute('aMeta', new THREE.BufferAttribute(metas, 4))
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))

  const uniforms = {
    time: { value: 0 },
    openness: { value: 0 },
    squeeze: { value: 0 },
    scrollProgress: { value: 0 },
    activeArm: { value: -1 },
    hand: { value: new THREE.Vector3() },
    force: { value: new THREE.Vector2() },
    pulse: { value: -5 },
    pulseOrigin: { value: new THREE.Vector3() },
  }

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aTangent;
      attribute vec2 aUv;
      attribute vec3 aInk;
      attribute vec4 aMeta;

      uniform float time, openness, squeeze, scrollProgress, activeArm, pulse;
      uniform vec3 hand, pulseOrigin;
      uniform vec2 force;

      varying vec2 vUv;
      varying vec3 vInk;
      varying float vStrength;
      varying float vArmHighlight;
      varying float vFlash;

      void main() {
        vUv = aUv;
        float t = aUv.x;
        float side = aUv.y;
        float baseWidth = aMeta.x;
        float baseStrength = aMeta.y;
        float armIdx = aMeta.z;
        float isGuide = aMeta.w;

        float radius = length(position.xy);
        float rotAngle = time * (0.16 - min(radius, 4.5) * 0.022);
        float c = cos(rotAngle);
        float s = sin(rotAngle);
        mat2 rot2 = mat2(c, s, -s, c);

        vec3 p = position;
        p.xy = rot2 * p.xy;
        vec3 tanVec = aTangent;
        tanVec.xy = rot2 * tanVec.xy;

        p.z += sin(time * 0.85 + radius * 1.25 + p.x * 0.65) * 0.12;
        float scaleRadial = 1.0 + sin(time * 1.25) * 0.015 - squeeze * 0.36;
        p *= scaleRadial;

        float openScaleXY = 1.0 + openness * (isGuide > 0.5 ? 0.32 : 0.24);
        float openScaleZ = 1.0 + openness * 0.42;
        p.xy *= openScaleXY;
        p.z *= openScaleZ;

        vec3 delta = p - hand;
        float wake = exp(-dot(delta, delta) * 0.62);
        p.xy += force * wake * 0.48;
        p.z += length(force) * wake * 0.36;

        float sincePulse = max(time - pulse, 0.0);
        float ring = distance(p, pulseOrigin) - sincePulse * 5.0;
        float flash = exp(-ring * ring * 6.4) * exp(-sincePulse * 1.45);
        p.z += flash * 0.16;

        // Smooth scroll compression into 1px luminous horizon divider
        float compX = mix(1.0, 1.38, scrollProgress);
        float compY = mix(1.0, 0.028, scrollProgress);
        float compZ = mix(1.0, 0.08, scrollProgress);
        p *= vec3(compX, compY, compZ);
        tanVec = normalize(tanVec * vec3(compX * openScaleXY, compY * openScaleXY, compZ * openScaleZ));

        vec4 viewCenter = modelViewMatrix * vec4(p, 1.0);
        vec3 viewTan = normalize((modelViewMatrix * vec4(tanVec, 0.0)).xyz);
        vec3 viewDir = normalize(-viewCenter.xyz);
        vec3 rawSide = cross(viewDir, viewTan);
        float sideLen = length(rawSide);
        vec3 sideDir = sideLen > 0.0001 ? rawSide / sideLen : vec3(1.0, 0.0, 0.0);

        float armMatch = activeArm > -0.5 ? (1.0 - smoothstep(0.0, 0.25, abs(armIdx - activeArm))) : 0.0;
        float armDim = activeArm > -0.5 ? mix(0.68, 1.0, armMatch) : 1.0;

        float depthFactor = smoothstep(-13.5, -5.8, viewCenter.z);
        float taper = pow(max(sin(t * 3.14159265), 0.0), 0.72);
        float widthScale = mix(0.70, 1.38, depthFactor) * (1.0 + armMatch * 0.35) * (1.0 - scrollProgress * 0.35);
        viewCenter.xyz += sideDir * (side * baseWidth * taper * widthScale);

        float edgeWave = 0.78 + 0.28 * sin(atan(p.y, p.x) * 2.0 + radius * 1.2 + time * 0.26);
        float openDim = 1.0 - openness * (isGuide > 0.5 ? 0.12 : 0.56);
        float guideBoost = isGuide > 0.5 ? (0.55 + openness * 0.85) : 1.0;
        float scrollBoost = mix(1.0, 1.45, scrollProgress);

        vInk = mix(aInk, vec3(0.84, 0.92, 1.0), clamp(flash * 0.65 + armMatch * 0.45, 0.0, 1.0));
        vStrength = baseStrength * edgeWave * (0.62 + depthFactor * 0.95) * openDim * guideBoost * armDim * scrollBoost * (1.0 + flash * 3.8);
        vArmHighlight = armMatch;
        vFlash = flash;

        gl_Position = projectionMatrix * viewCenter;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vInk;
      varying float vStrength;
      varying float vArmHighlight;
      varying float vFlash;

      void main() {
        float t = vUv.x;
        float across = clamp(1.0 - abs(vUv.y), 0.0, 1.0);
        float spine = pow(across, 2.15);
        float ends = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.88, t);
        float energyFlow = vArmHighlight > 0.1
          ? 1.0 + 0.48 * sin(t * 14.0 - vFlash * 6.0)
          : 1.0;
        float alpha = vStrength * spine * ends * energyFlow;
        vec3 col = vInk * (1.0 + vArmHighlight * 0.75 + spine * 0.25);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })

  const object = new THREE.Mesh(geometry, material)
  object.frustumCulled = false
  object.renderOrder = 2

  return {
    object,
    uniforms,
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

export function createCore() {
  const group = new THREE.Group()
  group.name = 'Volumetric stellar core'

  const innerGeometry = new THREE.SphereGeometry(0.42, 48, 48)
  const coronaGeometry = new THREE.SphereGeometry(0.64, 48, 48)

  const sharedNoiseGLSL = `
    float hash3(vec3 p) {
      p = fract(p * 0.3183099 + 0.1);
      p *= 17.0;
      return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
    }

    float noise3(vec3 x) {
      vec3 i = floor(x);
      vec3 f = fract(x);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
            mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
        mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
            mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
        f.z
      );
    }

    float fbm3(vec3 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise3(p);
        p = p * 2.03 + vec3(13.1, 7.7, 5.3);
        a *= 0.5;
      }
      return v;
    }
  `

  const uniforms = {
    time: { value: 0 },
    intensity: { value: 1.0 },
    compression: { value: 0 },
    scrollProgress: { value: 0 },
    hoverBoost: { value: 0 },
    colorDeep: { value: new THREE.Color('#142C59') },
    colorBlue: { value: new THREE.Color('#9DC1FF') },
    colorSilver: { value: new THREE.Color('#E8EDF7') },
  }

  const innerMaterial = new THREE.ShaderMaterial({
    uniforms,
    transparent: false,
    depthTest: true,
    depthWrite: true,
    vertexShader: `
      uniform float time, compression, scrollProgress;
      varying vec3 vObjPos;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        float breath = 1.0 + sin(time * 2.1) * 0.012 - compression * 0.14;
        vec3 pos = position * breath;
        pos.y *= mix(1.0, 0.18, scrollProgress);
        vObjPos = normalize(position);
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float time, intensity, scrollProgress, hoverBoost;
      uniform vec3 colorDeep, colorBlue, colorSilver;
      varying vec3 vObjPos;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      ${sharedNoiseGLSL}

      void main() {
        vec3 N = normalize(vNormalView);
        vec3 V = normalize(vViewDir);
        vec3 L = normalize(vec3(-0.56, 0.42, 0.71));

        vec3 sampleP = vObjPos * 3.6 + vec3(time * 0.16, -time * 0.11, time * 0.13);
        float warp = fbm3(sampleP * 0.72);
        float gran = fbm3(sampleP + vec3(warp * 1.65));
        float fine = noise3(vObjPos * 10.5 - vec3(time * 0.22));
        float plasma = gran * 0.74 + fine * 0.26;
        float fissures = pow(clamp(1.0 - abs(plasma - 0.52) * 4.2, 0.0, 1.0), 2.4);

        float ndotl = clamp(dot(N, L) * 0.68 + 0.32, 0.0, 1.0);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float limb = pow(ndotv, 0.55);
        float fresnel = pow(1.0 - ndotv, 2.35);

        vec3 baseCol = mix(colorDeep, colorBlue, clamp(ndotl * 0.85 + plasma * (0.35 + hoverBoost * 0.25), 0.0, 1.0));
        baseCol = mix(baseCol, colorSilver, clamp(fissures * (0.78 + hoverBoost * 0.28) + fresnel * (0.92 + hoverBoost * 0.32), 0.0, 1.0));

        float energy = (0.42 + 0.62 * limb * ndotl + (0.65 + hoverBoost * 0.34) * fissures + (1.18 + hoverBoost * 0.72) * fresnel) * (intensity + hoverBoost * 0.24) * (1.0 - scrollProgress * 0.72);
        gl_FragColor = vec4(baseCol * energy, 1.0);
      }
    `,
  })

  const coronaMaterial = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float time, compression, scrollProgress, hoverBoost;
      varying vec3 vObjPos;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        float breath = (1.0 + sin(time * 1.8) * 0.018 + compression * 0.08) * (1.0 + hoverBoost * 0.14);
        vec3 pos = position * breath;
        pos.y *= mix(1.0, 0.18, scrollProgress);
        vObjPos = normalize(position);
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float time, intensity, scrollProgress, hoverBoost;
      uniform vec3 colorBlue, colorSilver;
      varying vec3 vObjPos;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      ${sharedNoiseGLSL}

      void main() {
        vec3 N = normalize(vNormalView);
        vec3 V = normalize(vViewDir);
        // BackSide: -N faces camera inside silhouette; goes smoothly to 0.0 at outer edge (r = 0.64)
        float radial = clamp(dot(-N, V), 0.0, 1.0);
        float falloff = pow(radial, 2.25);

        float swirl = fbm3(vObjPos * 4.8 + vec3(time * 0.24, time * 0.16, -time * 0.21));
        float wisps = 0.55 + 0.72 * pow(swirl, 1.5);
        vec3 col = mix(colorBlue, colorSilver, clamp(falloff * 0.85, 0.0, 1.0));
        float alpha = falloff * wisps * (0.48 + intensity * 0.28 + hoverBoost * 0.22) * (1.0 - scrollProgress * 0.85);
        gl_FragColor = vec4(col * (0.95 + intensity * 0.42 + hoverBoost * 0.35), alpha);
      }
    `,
  })

  const innerMesh = new THREE.Mesh(innerGeometry, innerMaterial)
  innerMesh.renderOrder = 0

  const coronaMesh = new THREE.Mesh(coronaGeometry, coronaMaterial)
  coronaMesh.renderOrder = 1

  group.add(innerMesh, coronaMesh)

  return {
    group,
    uniforms,
    dispose() {
      innerGeometry.dispose()
      coronaGeometry.dispose()
      innerMaterial.dispose()
      coronaMaterial.dispose()
    },
  }
}

export function createDust(quality) {
  const random = randomSource(5429)
  const count = quality ? 1650 : 1180
  const positions = new Float32Array(count * 3)
  const orbits = new Float32Array(count * 4)
  const glints = new Float32Array(count)

  for (let i = 0; i < count; i++) {
    const mode = i < count * 0.45 ? 0 : 1 // 0 = intake, 1 = outflow
    const baseRadius = mode === 0 ? 0.8 + random() * 4.2 : 0.65 + random() * 4.1
    const baseAngle = random() * TAU
    const baseZ = (random() - 0.5) * 3.4

    positions[i * 3] = Math.cos(baseAngle) * baseRadius
    positions[i * 3 + 1] = Math.sin(baseAngle) * baseRadius * 0.74
    positions[i * 3 + 2] = baseZ

    orbits[i * 4] = baseRadius
    orbits[i * 4 + 1] = baseAngle
    orbits[i * 4 + 2] = baseZ
    orbits[i * 4 + 3] = mode

    glints[i] = random()
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aOrbit', new THREE.BufferAttribute(orbits, 4))
  geometry.setAttribute('aGlint', new THREE.BufferAttribute(glints, 1))

  const uniforms = {
    time: { value: 0 },
    ratio: { value: 1 },
    openness: { value: 0 },
    squeeze: { value: 0 },
    scrollProgress: { value: 0 },
    hand: { value: new THREE.Vector3() },
    force: { value: new THREE.Vector2() },
    pulse: { value: -5 },
    pulseOrigin: { value: new THREE.Vector3() },
    colorBlue: { value: new THREE.Color('#9DC1FF') },
    colorSilver: { value: new THREE.Color('#E8EDF7') },
  }

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec4 aOrbit;
      attribute float aGlint;

      uniform float time, ratio, openness, squeeze, scrollProgress, pulse;
      uniform vec3 hand, pulseOrigin;
      uniform vec2 force;

      varying float vBrightness;
      varying float vTone;

      void main() {
        float baseR = aOrbit.x;
        float baseA = aOrbit.y;
        float baseZ = aOrbit.z;
        float mode = aOrbit.w;

        float speed = 0.045 + aGlint * 0.038;
        float flow = fract(aGlint * 9.73 + time * speed);
        float streamFade = smoothstep(0.0, 0.16, flow) * (1.0 - smoothstep(0.80, 1.0, flow));

        // Intake spirals inward toward core; outflow swirls outward along arms
        float r = mode < 0.5
          ? mix(4.65, 0.56, flow)
          : mix(0.62, 4.75, flow);
        float spiralAngle = baseA + time * (0.11 - r * 0.015) + (mode < 0.5 ? flow * 1.45 : -flow * 1.25);

        vec3 p = vec3(
          cos(spiralAngle) * r,
          sin(spiralAngle) * r * 0.74,
          baseZ * (mode < 0.5 ? (1.0 - flow * 0.65) : (0.55 + flow * 0.6))
        );

        p *= (1.0 - squeeze * 0.34);
        p.xy *= (1.0 + openness * 0.25);

        vec3 delta = p - hand;
        float wake = exp(-dot(delta, delta) * 0.58);
        p.xy += force * wake * 0.42;

        float sincePulse = max(time - pulse, 0.0);
        float ring = distance(p, pulseOrigin) - sincePulse * 5.0;
        float flash = exp(-ring * ring * 6.0) * exp(-sincePulse * 1.45);

        p *= vec3(mix(1.0, 1.36, scrollProgress), mix(1.0, 0.032, scrollProgress), mix(1.0, 0.1, scrollProgress));

        vec4 view = modelViewMatrix * vec4(p, 1.0);
        float shimmer = 0.58 + 0.42 * sin(time * 1.8 + aGlint * 140.0);
        vBrightness = streamFade * pow(aGlint, 1.55) * shimmer * (0.55 + flash * 1.8) * (1.0 - scrollProgress * 0.25);
        vTone = aGlint;

        gl_PointSize = (1.6 + pow(aGlint, 10.0) * 4.2) * ratio * clamp(8.5 / max(-view.z, 1.0), 0.35, 1.9);
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      uniform vec3 colorBlue, colorSilver;
      varying float vBrightness;
      varying float vTone;

      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float light = exp(-r * r * 5.6) * (1.0 - smoothstep(0.65, 1.0, r));
        vec3 col = mix(colorBlue, colorSilver, smoothstep(0.4, 0.95, vTone));
        gl_FragColor = vec4(col, light * vBrightness * 0.78);
      }
    `,
  })

  const object = new THREE.Points(geometry, material)
  object.frustumCulled = false
  object.renderOrder = 3

  return {
    object,
    uniforms,
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
