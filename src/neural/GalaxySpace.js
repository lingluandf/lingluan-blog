import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const TAU = Math.PI * 2;
const BG_HEX = '#05070F';
const PANEL_HEX = '#0A0F1C';
const ICE_HEX = '#9DC1FF';
const AZURE_HEX = '#6FA8FF';
const CYAN_HEX = '#7CC9F2';
const SILVER_HEX = '#E8EDF7';
const SKY_HEX = '#A8D8EA';
const DEEP_HEX = '#142C59';

const SHARED_NOISE_GLSL = `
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
      mix(mix(hash3(i + vec3(0, 0, 0)), hash3(i + vec3(1, 0, 0)), f.x),
          mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x),
          mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y),
      f.z
    );
  }

  float fbm3(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 2; i++) {
      v += a * noise3(p);
      p = p * 2.03 + vec3(13.1, 7.7, 5.3);
      a *= 0.5;
    }
    return v * 1.14;
  }
`;

function seededRandom(seed = 114726) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Configures NeutralToneMapping and builds an HDR EffectComposer with UnrealBloomPass.
 * Returns null cleanly if post-processing setup fails so callers fall back to standard rendering.
 */
export function createObservatoryComposer(renderer, scene, camera, options = {}) {
  const {
    strength = 0.62,
    radius = 0.46,
    threshold = 0.45,
    exposure = 1.04,
    quality = true,
  } = options;

  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  let renderTarget = null;
  let composer = null;
  let renderPass = null;
  let bloomPass = null;
  let outputPass = null;
  let active = true;

  try {
    renderTarget = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: 0,
    });
    composer = new EffectComposer(renderer, renderTarget);
    renderPass = new RenderPass(scene, camera, null, new THREE.Color(BG_HEX), 1);
    bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), strength, radius, threshold);
    outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);
  } catch {
    renderPass?.dispose?.();
    bloomPass?.dispose?.();
    outputPass?.dispose?.();
    composer?.dispose?.();
    renderTarget?.dispose?.();
    return null;
  }

  function dispose() {
    if (!active) return;
    active = false;
    renderPass?.dispose?.();
    bloomPass?.dispose?.();
    outputPass?.dispose?.();
    composer?.dispose?.();
    renderTarget?.dispose?.();
  }

  return {
    bloomPass,
    setSize(width, height, pixelRatio) {
      if (!active) return;
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
      const bloomScale = Math.min(pixelRatio, 1) * (quality ? 0.72 : 0.58);
      bloomPass.setSize(
        Math.max(64, Math.round(width * bloomScale)),
        Math.max(64, Math.round(height * bloomScale)),
      );
    },
    render() {
      if (!active) {
        renderer.render(scene, camera);
        return;
      }
      try {
        composer.render();
      } catch {
        dispose();
        renderer.render(scene, camera);
      }
    },
    dispose,
  };
}

/**
 * Full-screen Observatory atmospheric backdrop centered on the projected galactic core.
 */
export function createObservatoryBackdrop() {
  const geometry = new THREE.PlaneGeometry(2, 2);
  const uniforms = {
    uBg: { value: new THREE.Color(BG_HEX) },
    uPanel: { value: new THREE.Color(PANEL_HEX) },
    uAccent: { value: new THREE.Color(ICE_HEX) },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
  };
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
      varying vec2 vUv;
      void main() {
        vec2 delta = (vUv - uCenter) * vec2(1.15, 1.35);
        float d = length(delta);
        float nebula = exp(-d * d * 3.1);
        float coreGlow = exp(-d * d * 12.5);
        vec3 col = mix(uBg, uPanel, nebula * 0.92);
        col += uAccent * coreGlow * 0.065;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const object = new THREE.Mesh(geometry, material);
  object.frustumCulled = false;
  object.renderOrder = -10;
  return {
    object,
    uniforms,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

/**
 * Volumetric central star sphere with animated plasma granulation, Fresnel rim light,
 * and an additive BackSide outer corona shell.
 */
export function createVolumetricCore({ coreRadius = 2.6, coronaRadius = 4.2, granScale = 3.4 } = {}) {
  const group = new THREE.Group();
  const innerGeometry = new THREE.SphereGeometry(coreRadius, 28, 28);
  const coronaGeometry = new THREE.SphereGeometry(coronaRadius, 28, 28);

  const uniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 1.05 },
    uGranScale: { value: granScale },
    uColorDeep: { value: new THREE.Color(DEEP_HEX) },
    uColorBlue: { value: new THREE.Color(ICE_HEX) },
    uColorSilver: { value: new THREE.Color(SILVER_HEX) },
  };

  const innerMaterial = new THREE.ShaderMaterial({
    uniforms,
    transparent: false,
    depthTest: true,
    depthWrite: true,
    vertexShader: `
      uniform float uTime;
      varying vec3 vObjPos;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        float breath = 1.0 + sin(uTime * 1.85) * 0.014;
        vec3 pos = position * breath;
        vObjPos = normalize(position);
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime, uIntensity, uGranScale;
      uniform vec3 uColorDeep, uColorBlue, uColorSilver;
      varying vec3 vObjPos;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      ${SHARED_NOISE_GLSL}

      void main() {
        vec3 N = normalize(vNormalView);
        vec3 V = normalize(vViewDir);
        vec3 L = normalize(vec3(-0.52, 0.48, 0.71));

        vec3 sampleP = vObjPos * uGranScale + vec3(uTime * 0.14, -uTime * 0.10, uTime * 0.12);
        float warp = noise3(sampleP * 0.74);
        float gran = fbm3(sampleP + vec3(warp * 1.6));
        float fine = noise3(vObjPos * (uGranScale * 2.8) - vec3(uTime * 0.21));
        float plasma = gran * 0.74 + fine * 0.26;
        float fissures = pow(clamp(1.0 - abs(plasma - 0.52) * 4.2, 0.0, 1.0), 2.3);

        float ndotl = clamp(dot(N, L) * 0.65 + 0.35, 0.0, 1.0);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float limb = pow(ndotv, 0.55);
        float fresnel = pow(1.0 - ndotv, 2.3);

        vec3 baseCol = mix(uColorDeep, uColorBlue, clamp(ndotl * 0.85 + plasma * 0.38, 0.0, 1.0));
        baseCol = mix(baseCol, uColorSilver, clamp(fissures * 0.78 + fresnel * 0.94, 0.0, 1.0));

        float energy = (0.46 + 0.62 * limb * ndotl + 0.68 * fissures + 1.24 * fresnel) * uIntensity;
        gl_FragColor = vec4(baseCol * energy, 1.0);
      }
    `,
  });

  const coronaMaterial = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;
      varying vec3 vObjPos;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        float breath = 1.0 + sin(uTime * 1.55) * 0.022;
        vec3 pos = position * breath;
        vObjPos = normalize(position);
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime, uIntensity;
      uniform vec3 uColorBlue, uColorSilver;
      varying vec3 vObjPos;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      ${SHARED_NOISE_GLSL}

      void main() {
        vec3 N = normalize(vNormalView);
        vec3 V = normalize(vViewDir);
        float radial = clamp(dot(-N, V), 0.0, 1.0);
        float falloff = pow(radial, 2.2);

        float swirl = fbm3(vObjPos * 4.5 + vec3(uTime * 0.22, uTime * 0.14, -uTime * 0.19));
        float wisps = 0.56 + 0.72 * pow(swirl, 1.45);
        vec3 col = mix(uColorBlue, uColorSilver, clamp(falloff * 0.85, 0.0, 1.0));
        float alpha = falloff * wisps * (0.46 + uIntensity * 0.28);
        gl_FragColor = vec4(col * (0.95 + uIntensity * 0.42), alpha);
      }
    `,
  });

  const innerMesh = new THREE.Mesh(innerGeometry, innerMaterial);
  innerMesh.renderOrder = 1;
  const coronaMesh = new THREE.Mesh(coronaGeometry, coronaMaterial);
  coronaMesh.renderOrder = 2;
  group.add(innerMesh, coronaMesh);

  return {
    group,
    uniforms,
    dispose() {
      innerGeometry.dispose();
      coronaGeometry.dispose();
      innerMaterial.dispose();
      coronaMaterial.dispose();
    },
  };
}

/**
 * Soft additive radial glow shader for billboarded star anchor halos.
 */
export function createHaloMaterial(colorHex = ICE_HEX) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uBoost: { value: 1.0 },
      uAlpha: { value: 0.72 },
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
      uniform float uBoost, uAlpha;
      varying vec2 vUv;
      void main() {
        float r = length(vUv) * 2.0;
        float glow = pow(max(0.0, 1.0 - r), 2.8);
        gl_FragColor = vec4(uColor * (0.95 + uBoost * 0.48), glow * uAlpha * uBoost);
      }
    `,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Custom animated pulse filament ShaderMaterial for curved THREE.TubeGeometry connections.
 */
export function createSynapseMaterial({
  color = ICE_HEX,
  accent = SILVER_HEX,
  baseAlpha = 0.55,
  highlight = 0.5,
  speed = 1.0,
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uAccent: { value: new THREE.Color(accent) },
      uBaseAlpha: { value: baseAlpha },
      uHighlight: { value: highlight },
      uSpeed: { value: speed },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime, uBaseAlpha, uHighlight, uSpeed;
      uniform vec3 uColor, uAccent;
      varying vec2 vUv;
      void main() {
        float t = vUv.x;
        float ends = smoothstep(0.0, 0.055, t) * smoothstep(1.0, 0.945, t);
        float radial = 0.55 + 0.45 * sin(vUv.y * 3.14159265);
        float wave = 0.5 + 0.5 * sin(t * 14.0 - uTime * (2.6 * uSpeed + uHighlight * 2.0));
        float phase = fract(t - uTime * (0.36 * uSpeed + uHighlight * 0.18));
        float dist = min(phase, 1.0 - phase);
        float packet = exp(-dist * dist * 84.0);

        vec3 col = mix(uColor, uAccent, clamp(0.22 + wave * 0.28 + packet * 0.65 + uHighlight * 0.25, 0.0, 1.0));
        float alpha = (uBaseAlpha + wave * 0.24 + packet * 0.46) * radial * ends * (0.72 + uHighlight * 0.45);
        float hdr = 0.95 + uHighlight * 0.72 + packet * 1.15;
        gl_FragColor = vec4(col * hdr, alpha);
      }
    `,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function spiralAngle(arm, radius) {
  return (arm * TAU) / 3 + Math.log(1 + radius * 0.24) * 2.15 + radius * 0.024;
}

function createSpiralRibbons(quality) {
  const random = seededRandom(471923);
  const arms = 3;
  const ribbonsPerArm = quality ? 22 : 14;
  const count = arms * ribbonsPerArm;
  const segments = quality ? 44 : 30;
  const vertsPerRibbon = (segments + 1) * 2;

  const totalVerts = count * vertsPerRibbon;
  const totalIndices = count * segments * 6;

  const positions = new Float32Array(totalVerts * 3);
  const tangents = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const inks = new Float32Array(totalVerts * 3);
  const metas = new Float32Array(totalVerts * 4);
  const indices = new Uint32Array(totalIndices);

  const armColors = [new THREE.Color(ICE_HEX), new THREE.Color(AZURE_HEX), new THREE.Color(CYAN_HEX)];
  const silver = new THREE.Color(SILVER_HEX);
  const ink = new THREE.Color();
  const pCurr = new THREE.Vector3();
  const pPrev = new THREE.Vector3();
  const pNext = new THREE.Vector3();
  const tan = new THREE.Vector3();

  let vCursor = 0;
  let iCursor = 0;

  for (let line = 0; line < count; line += 1) {
    const arm = line % arms;
    const subIdx = Math.floor(line / arms);
    const isFilament = subIdx < 6 || random() > 0.65;

    const rStart = 2.9 + random() * 6.5;
    const rEnd = 28 + random() * 31;
    const angleSpread = (random() - 0.5) * (isFilament ? 0.34 : 0.68);
    const yBase = (random() - 0.5) * (isFilament ? 2.4 : 4.6);
    const wavePhase = random() * TAU;
    const width = isFilament ? 0.42 + random() * 0.36 : 0.62 + random() * 0.54;
    const strength = isFilament ? 0.14 + random() * 0.09 : 0.065 + random() * 0.06;

    const evalPoint = (t, out) => {
      const r = THREE.MathUtils.lerp(rStart, rEnd, t);
      const angle = spiralAngle(arm, r) + angleSpread * (0.45 + t * 0.75) + Math.sin(t * Math.PI * 1.4 + wavePhase) * 0.09;
      const y = yBase * (1.0 - t * 0.38) + Math.sin(angle * 2.0 + wavePhase) * (0.75 + t * 1.35);
      out.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    };

    const baseVertex = vCursor;
    const eps = 0.015;
    for (let s = 0; s <= segments; s += 1) {
      const t = s / segments;
      evalPoint(t, pCurr);
      evalPoint(Math.max(0, t - eps), pPrev);
      evalPoint(Math.min(1, t + eps), pNext);
      tan.subVectors(pNext, pPrev);
      if (tan.lengthSq() < 1e-8) tan.set(1, 0, 0);
      else tan.normalize();

      const rApprox = Math.hypot(pCurr.x, pCurr.z);
      const coreMix = Math.max(0, 1 - rApprox / 24);
      ink.copy(armColors[arm]).lerp(silver, 0.18 + coreMix * 0.65);

      for (let side = -1; side <= 1; side += 2) {
        const v3 = vCursor * 3;
        const v2 = vCursor * 2;
        const v4 = vCursor * 4;

        positions[v3] = pCurr.x;
        positions[v3 + 1] = pCurr.y;
        positions[v3 + 2] = pCurr.z;

        tangents[v3] = tan.x;
        tangents[v3 + 1] = tan.y;
        tangents[v3 + 2] = tan.z;

        uvs[v2] = t;
        uvs[v2 + 1] = side;

        inks[v3] = ink.r;
        inks[v3 + 1] = ink.g;
        inks[v3 + 2] = ink.b;

        metas[v4] = width;
        metas[v4 + 1] = strength * (0.74 + 0.26 * Math.cos(t * 4.0 - wavePhase));
        metas[v4 + 2] = arm;
        metas[v4 + 3] = isFilament ? 1.0 : 0.0;

        vCursor += 1;
      }
    }

    for (let s = 0; s < segments; s += 1) {
      const a = baseVertex + s * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices[iCursor++] = a;
      indices[iCursor++] = b;
      indices[iCursor++] = c;
      indices[iCursor++] = c;
      indices[iCursor++] = b;
      indices[iCursor++] = d;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aTangent', new THREE.BufferAttribute(tangents, 3));
  geometry.setAttribute('aUv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('aInk', new THREE.BufferAttribute(inks, 3));
  geometry.setAttribute('aMeta', new THREE.BufferAttribute(metas, 4));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  const uniforms = {
    uTime: { value: 0 },
  };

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

      uniform float uTime;

      varying vec2 vUv;
      varying vec3 vInk;
      varying float vStrength;
      varying float vPhase;

      void main() {
        vUv = aUv;
        float t = aUv.x;
        float side = aUv.y;
        float baseWidth = aMeta.x;
        float baseStrength = aMeta.y;
        float isFilament = aMeta.w;

        float radius = length(position.xz);
        float rotAngle = uTime * (0.042 - min(radius, 58.0) * 0.00032);
        float c = cos(rotAngle);
        float s = sin(rotAngle);
        mat2 rot2 = mat2(c, s, -s, c);

        vec3 p = position;
        p.xz = rot2 * p.xz;
        vec3 tanVec = aTangent;
        tanVec.xz = rot2 * tanVec.xz;

        p.y += sin(uTime * 0.65 + radius * 0.16 + p.x * 0.06) * 0.34;

        vec4 viewCenter = modelViewMatrix * vec4(p, 1.0);
        vec3 viewTan = normalize((modelViewMatrix * vec4(tanVec, 0.0)).xyz);
        vec3 viewDir = normalize(-viewCenter.xyz);
        vec3 rawSide = cross(viewDir, viewTan);
        float sideLen = length(rawSide);
        vec3 sideDir = sideLen > 0.0001 ? rawSide / sideLen : vec3(1.0, 0.0, 0.0);

        float depthFactor = smoothstep(-210.0, -40.0, viewCenter.z);
        float taper = pow(max(sin(t * 3.14159265), 0.0), 0.68);
        float widthScale = mix(0.82, 1.38, depthFactor);
        viewCenter.xyz += sideDir * (side * baseWidth * taper * widthScale);

        float shimmer = 0.84 + 0.16 * sin(atan(p.z, p.x) * 2.0 + radius * 0.12 + uTime * 0.35);
        vInk = aInk;
        vStrength = baseStrength * shimmer * (0.72 + depthFactor * 0.45) * (isFilament > 0.5 ? 1.15 : 0.92);
        vPhase = aMeta.z * 2.1 + uTime * 0.85;

        gl_Position = projectionMatrix * viewCenter;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vInk;
      varying float vStrength;
      varying float vPhase;

      void main() {
        float t = vUv.x;
        float across = clamp(1.0 - abs(vUv.y), 0.0, 1.0);
        float spine = pow(across, 2.05);
        float ends = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.86, t);
        float flow = 0.84 + 0.16 * sin(t * 10.0 - vPhase);
        float alpha = vStrength * spine * ends * flow;
        vec3 col = vInk * (1.0 + spine * 0.28);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const object = new THREE.Mesh(geometry, material);
  object.frustumCulled = false;
  object.renderOrder = 0;

  return {
    object,
    uniforms,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

function createStarFieldLayer(count, buildPoint, options = {}) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    const { x, y, z, color, seed, size } = buildPoint(i);
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
    seeds[i] = seed;
    sizes[i] = size;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const uniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: 1 },
    uSpin: { value: options.spin ?? 1.0 },
    uOpacity: { value: options.opacity ?? 0.9 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSeed;
      attribute float aSize;

      uniform float uTime, uPixelRatio, uSpin;

      varying vec3 vColor;
      varying float vTwinkle;

      void main() {
        vec3 p = position;
        if (uSpin > 0.001) {
          float radius = length(p.xz);
          float rotAngle = uTime * uSpin * (0.042 - min(radius, 58.0) * 0.00032);
          float c = cos(rotAngle);
          float s = sin(rotAngle);
          p.xz = mat2(c, s, -s, c) * p.xz;
        } else {
          float drift = uTime * 0.0045;
          float c = cos(drift);
          float s = sin(drift);
          p.xz = mat2(c, s, -s, c) * p.xz;
        }

        vec4 viewPos = modelViewMatrix * vec4(p, 1.0);
        float speed = 1.2 + aSeed * 2.4;
        vTwinkle = 0.64 + 0.36 * sin(uTime * speed + aSeed * 127.0);
        vColor = aColor * (0.85 + pow(aSeed, 5.0) * 0.72);

        gl_PointSize = aSize * uPixelRatio * clamp(108.0 / max(-viewPos.z, 1.0), 0.35, 2.55);
        gl_Position = projectionMatrix * viewPos;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vTwinkle;

      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float light = exp(-r * r * 5.2) * (1.0 - smoothstep(0.65, 1.0, r));
        gl_FragColor = vec4(vColor, light * vTwinkle * uOpacity);
      }
    `,
  });

  const object = new THREE.Points(geometry, material);
  object.frustumCulled = false;
  object.renderOrder = options.renderOrder ?? 1;

  return {
    object,
    uniforms,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

function addGalaxyStars(quality) {
  const random = seededRandom(114726);
  const variation = () => random() + random() + random() - 1.5;
  const armColors = [new THREE.Color(ICE_HEX), new THREE.Color(AZURE_HEX), new THREE.Color(CYAN_HEX)];
  const core = new THREE.Color(SILVER_HEX);
  const skyTint = new THREE.Color(SKY_HEX);

  const spiralStars = createStarFieldLayer(quality ? 6800 : 3400, (i) => {
    const arm = i % 3;
    const radius = 2.4 + random() ** 1.32 * 57;
    const angle = spiralAngle(arm, radius) + variation() * (0.34 + radius * 0.005);
    const spread = radius + variation() * 4.4;
    const color = core.clone()
      .lerp(armColors[arm], Math.min(1, radius / 20))
      .multiplyScalar(0.45 + random() * 0.62);
    const seed = random();
    return {
      x: Math.cos(angle) * spread,
      y: variation() * (1.35 + 6.4 * Math.exp(-radius / 14)),
      z: Math.sin(angle) * spread,
      color,
      seed,
      size: 1.45 + seed ** 5 * 3.8,
    };
  }, { spin: 1.0, opacity: 0.96, renderOrder: 1 });

  const deepSkyStars = createStarFieldLayer(quality ? 720 : 400, () => {
    const seed = random();
    const color = skyTint.clone()
      .lerp(core, seed * 0.45)
      .multiplyScalar(0.24 + random() * 0.56);
    return {
      x: variation() * 165,
      y: variation() * 125,
      z: variation() * 165,
      color,
      seed,
      size: 1.15 + seed ** 4 * 2.5,
    };
  }, { spin: 0.0, opacity: 0.75, renderOrder: -1 });

  return [deepSkyStars, spiralStars];
}

function position(point) {
  const x = (point.x - 0.5) * 130;
  const z = (point.y - 0.5) * 115;
  return new THREE.Vector3(x, Math.sin(x * 0.22 + z * 0.17) * 4.2, z);
}

function buildCurvedFilament(fromVec, toVec, curveSign = 1, isTether = false) {
  const mid = fromVec.clone().add(toVec).multiplyScalar(0.5);
  const delta = toVec.clone().sub(fromVec);
  const dist = delta.length();
  const perp = new THREE.Vector3(-delta.z, 0, delta.x);
  if (perp.lengthSq() > 1e-6) perp.normalize();
  const lateral = isTether ? dist * 0.14 : dist * 0.15 * curveSign;
  const lift = isTether ? Math.max(4.5, dist * 0.14) : Math.max(3.8, dist * 0.20);
  mid.addScaledVector(perp, lateral);
  mid.y += lift;
  return new THREE.QuadraticBezierCurve3(fromVec.clone(), mid, toVec.clone());
}

export function createGalaxySpace(canvas, stage, onProject) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      context: gl,
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }

  const touch = window.matchMedia('(pointer: coarse)');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const quality = !touch.matches && window.innerWidth >= 680;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, quality ? 1.5 : 1.15);
  renderer.setPixelRatio(pixelRatio);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG_HEX);

  const camera = new THREE.PerspectiveCamera(44, 1, 0.5, 360);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.minDistance = 27;
  controls.maxDistance = 205;
  controls.zoomSpeed = 0.7;

  const composer = createObservatoryComposer(renderer, scene, camera, {
    strength: 0.62,
    radius: 0.46,
    threshold: 0.45,
    exposure: 1.04,
    quality,
  });

  const backdrop = createObservatoryBackdrop();
  const core = createVolumetricCore({ coreRadius: 2.6, coronaRadius: 4.2, granScale: 3.4 });
  const ribbons = createSpiralRibbons(quality);
  const starLayers = addGalaxyStars(quality);
  starLayers.forEach((layer) => { layer.uniforms.uPixelRatio.value = pixelRatio; });

  const anchorsGroup = new THREE.Group();
  const tubesGroup = new THREE.Group();
  scene.add(backdrop.object, ribbons.object, ...starLayers.map((l) => l.object), core.group, anchorsGroup, tubesGroup);

  const anchorOrbGeo = new THREE.SphereGeometry(0.62, 16, 16);
  const anchorHaloGeo = new THREE.PlaneGeometry(1, 1);
  const anchorRingGeo = new THREE.BufferGeometry().setFromPoints(
    Array.from({ length: 48 }, (_, i) => new THREE.Vector3(Math.cos((i * TAU) / 48), Math.sin((i * TAU) / 48), 0)),
  );

  const tetherMaterial = createSynapseMaterial({
    color: ICE_HEX,
    accent: SILVER_HEX,
    baseAlpha: 0.24,
    highlight: 0.25,
    speed: 0.85,
  });
  const primaryTubeMaterial = createSynapseMaterial({
    color: ICE_HEX,
    accent: SILVER_HEX,
    baseAlpha: 0.52,
    highlight: 0.95,
    speed: 1.15,
  });
  const hoverTubeMaterial = createSynapseMaterial({
    color: CYAN_HEX,
    accent: SILVER_HEX,
    baseAlpha: 0.34,
    highlight: 0.55,
    speed: 1.05,
  });

  const origin = new THREE.Vector3(0, 0, 0);
  const projected = new THREE.Vector3();
  const coreProjected = new THREE.Vector3();
  const targetGoal = new THREE.Vector3();
  const camGoal = new THREE.Vector3();
  const prevTarget = new THREE.Vector3();
  const panDelta = new THREE.Vector3();
  const prevCamPos = new THREE.Vector3(NaN, NaN, NaN);
  const prevCamQuat = new THREE.Quaternion();
  const silverColor = new THREE.Color(SILVER_HEX);
  const scratchColor = new THREE.Color();

  let frame = 0;
  let inDraw = false;
  let width = 1;
  let height = 1;
  let simTime = 0;
  let lastNow = 0;
  let inView = true;
  let disposed = false;
  let reducedMotion = motion.matches;
  let focusActive = false;
  let resetCamActive = false;
  let overlayDirty = true;

  let currentEntries = [];
  let currentPoints = new Map();
  let currentSelected = null;
  let currentRelated = [];
  let currentHovered = null;
  let currentHoveredRelated = [];
  let lastSelectedId = null;
  let anchorsKey = '';
  let tubesKey = '';

  let positions = [];
  const anchorRecords = [];
  const projectedPool = [];
  const visiblePool = [];

  function clearTubes() {
    while (tubesGroup.children.length > 0) {
      const child = tubesGroup.children[0];
      tubesGroup.remove(child);
      child.geometry?.dispose?.();
    }
  }

  function clearAnchors() {
    while (anchorsGroup.children.length > 0) {
      const child = anchorsGroup.children[0];
      anchorsGroup.remove(child);
    }
    for (const rec of anchorRecords) {
      rec.orbMat.dispose();
      rec.ringMat.dispose();
      rec.haloMat.dispose();
    }
    anchorRecords.length = 0;
  }

  function updateAnchorStates() {
    const relatedIds = new Set(currentRelated.map(({ entry }) => entry.id));
    const hoveredRelatedIds = new Set(currentHoveredRelated.map(({ entry }) => entry.id));
    const selectedId = currentSelected?.id || null;
    const hoveredId = currentHovered?.id || null;

    for (const rec of anchorRecords) {
      const isSelected = rec.id === selectedId;
      const isHovered = rec.id === hoveredId;
      const isRelated = relatedIds.has(rec.id) || hoveredRelatedIds.has(rec.id);

      scratchColor.copy(rec.baseColor).lerp(silverColor, isSelected || isHovered ? 0.72 : 0.42);
      if (isSelected || isHovered) scratchColor.multiplyScalar(1.38);
      else if (isRelated) scratchColor.multiplyScalar(1.18);

      rec.orbMat.color.copy(scratchColor);
      rec.orb.scale.setScalar(isSelected ? 1.48 : isHovered ? 1.34 : isRelated ? 1.15 : 0.88);
      rec.ringMat.opacity = isSelected ? 0.92 : isHovered ? 0.84 : isRelated ? 0.66 : 0.42;
      rec.ring.scale.setScalar(isSelected ? 2.85 : isHovered ? 2.45 : isRelated ? 2.05 : 1.55);
      rec.haloMat.uniforms.uBoost.value = isSelected ? 1.55 : isHovered ? 1.32 : isRelated ? 1.12 : 0.76;
      rec.haloMat.uniforms.uAlpha.value = isSelected || isHovered ? 0.78 : 0.56;
      rec.halo.scale.setScalar(isSelected ? 12.0 : isHovered ? 10.2 : isRelated ? 8.6 : 6.4);
    }
  }

  function rebuildAnchors() {
    clearAnchors();

    currentEntries.forEach((entry, index) => {
      const pt = currentPoints.get(entry.id);
      if (!pt) return;
      const vec = position(pt);
      const baseColor = new THREE.Color(pt.color || ICE_HEX);

      const orbMat = new THREE.MeshBasicMaterial({ color: baseColor });
      const orb = new THREE.Mesh(anchorOrbGeo, orbMat);

      const ringMat = new THREE.LineBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.LineLoop(anchorRingGeo, ringMat);
      ring.rotation.x = 0.72;

      const haloMat = createHaloMaterial(pt.color || ICE_HEX);
      const halo = new THREE.Mesh(anchorHaloGeo, haloMat);

      const group = new THREE.Group();
      group.position.copy(vec);
      group.add(halo, orb, ring);
      anchorsGroup.add(group);

      anchorRecords.push({
        id: entry.id,
        index,
        group,
        orb,
        halo,
        ring,
        baseColor,
        orbMat,
        ringMat,
        haloMat,
      });
    });

    updateAnchorStates();
  }

  function addTubeSet(activeEntry, relatedList, isPrimary) {
    if (!activeEntry) return;
    const fromPt = currentPoints.get(activeEntry.id);
    if (!fromPt) return;
    const fromVec = position(fromPt);

    // Subtle anchor tether from galactic core -> active star
    const tetherCurve = buildCurvedFilament(origin, fromVec, 1, true);
    const tetherGeo = new THREE.TubeGeometry(tetherCurve, 28, isPrimary ? 0.17 : 0.13, 6, false);
    const tetherMesh = new THREE.Mesh(tetherGeo, isPrimary ? tetherMaterial : hoverTubeMaterial);
    tetherMesh.renderOrder = 2;
    tubesGroup.add(tetherMesh);

    // Curved luminous synapse tubes from active star -> every related star
    relatedList.forEach(({ entry }, idx) => {
      const toPt = currentPoints.get(entry.id);
      if (!toPt) return;
      const toVec = position(toPt);
      const curve = buildCurvedFilament(fromVec, toVec, idx % 2 === 0 ? 1 : -1, false);
      const tubeGeo = new THREE.TubeGeometry(curve, 28, isPrimary ? 0.28 : 0.19, 6, false);
      const tubeMesh = new THREE.Mesh(tubeGeo, isPrimary ? primaryTubeMaterial : hoverTubeMaterial);
      tubeMesh.renderOrder = 3;
      tubesGroup.add(tubeMesh);
    });
  }

  function buildTubesSignature() {
    const selectedId = currentSelected?.id || '';
    const relatedKey = currentRelated.map(({ entry }) => entry.id).join(',');
    const effectiveHover = currentHovered && currentHovered.id !== selectedId ? currentHovered : null;
    const hoveredId = effectiveHover?.id || '';
    const hoveredRelatedKey = effectiveHover ? currentHoveredRelated.map(({ entry }) => entry.id).join(',') : '';
    return `${anchorsKey}|${selectedId}|${relatedKey}|${hoveredId}|${hoveredRelatedKey}`;
  }

  function rebuildTubes() {
    clearTubes();
    if (currentSelected) {
      addTubeSet(currentSelected, currentRelated, true);
      if (currentHovered && currentHovered.id !== currentSelected.id) {
        addTubeSet(currentHovered, currentHoveredRelated, false);
      }
    } else if (currentHovered) {
      addTubeSet(currentHovered, currentHoveredRelated, true);
    }
  }

  function projectOverlayStars() {
    let visibleCount = 0;
    for (let idx = 0; idx < positions.length; idx += 1) {
      const { id, vector } = positions[idx];
      projected.copy(vector).project(camera);
      const x = (projected.x + 1) * width * 0.5;
      const y = (1 - projected.y) * height * 0.5;
      const visible = projected.z >= -1 && projected.z <= 1 && x >= 22 && x <= width - 22 && y >= 50 && y <= height - 48;
      let item = projectedPool[idx];
      if (!item) {
        item = { id, x, y, depth: projected.z, visible };
        projectedPool[idx] = item;
      } else {
        item.id = id;
        item.x = x;
        item.y = y;
        item.depth = projected.z;
        item.visible = visible;
      }
      if (visible) {
        visiblePool[visibleCount] = item;
        visibleCount += 1;
      }
    }
    projectedPool.length = positions.length;
    visiblePool.length = visibleCount;

    if (width < 420 && visibleCount > 1 && visibleCount <= 36) {
      const minGap = positions.length > 30 ? 31 : 39;
      const maxX = Math.max(22, width - 22);
      const maxY = Math.max(50, height - 48);
      visiblePool.sort((a, b) => a.y - b.y || a.x - b.x || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      for (let pass = 0; pass < 3; pass += 1) {
        for (let i = 0; i < visibleCount; i += 1) {
          for (let j = i + 1; j < visibleCount; j += 1) {
            const a = visiblePool[i];
            const b = visiblePool[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            if (Math.abs(dx) < minGap && Math.abs(dy) < minGap) {
              const ox = minGap - Math.abs(dx);
              const oy = minGap - Math.abs(dy);
              if (oy <= ox) {
                const push = oy * 0.5 + 0.2;
                const sign = dy >= 0 ? 1 : -1;
                a.y = THREE.MathUtils.clamp(a.y - sign * push, 50, maxY);
                b.y = THREE.MathUtils.clamp(b.y + sign * push, 50, maxY);
              } else {
                const push = ox * 0.5 + 0.2;
                const sign = dx >= 0 ? 1 : -1;
                a.x = THREE.MathUtils.clamp(a.x - sign * push, 22, maxX);
                b.x = THREE.MathUtils.clamp(b.x + sign * push, 22, maxX);
              }
            }
          }
        }
      }
    }

    for (let idx = 0; idx < projectedPool.length; idx += 1) {
      const item = projectedPool[idx];
      onProject(item.id, item.x, item.y, item.depth, item.visible, width, height);
    }
  }

  function applyFocusInstant() {
    if (resetCamActive) {
      controls.target.copy(targetGoal);
      camera.position.copy(camGoal);
    } else {
      prevTarget.copy(controls.target);
      controls.target.copy(targetGoal);
      panDelta.subVectors(controls.target, prevTarget);
      camera.position.add(panDelta);
    }
    focusActive = false;
    resetCamActive = false;
  }

  function draw(now = performance.now()) {
    frame = 0;
    if (disposed) return;
    inDraw = true;
    let controlsChanged = false;
    try {
      const dt = lastNow ? Math.min((now - lastNow) / 1000, 0.05) : 0.016;
      lastNow = now;
      if (!reducedMotion) {
        simTime += dt;
      }

      if (focusActive) {
        if (reducedMotion) {
          applyFocusInstant();
        } else {
          const alpha = 1 - Math.exp(-dt * 4.8);
          prevTarget.copy(controls.target);
          controls.target.lerp(targetGoal, alpha);
          if (resetCamActive) {
            camera.position.lerp(camGoal, alpha);
          } else {
            panDelta.subVectors(controls.target, prevTarget);
            camera.position.add(panDelta);
          }
          const targetDone = controls.target.distanceTo(targetGoal) < 0.06;
          const camDone = !resetCamActive || camera.position.distanceTo(camGoal) < 0.12;
          if (targetDone && camDone) {
            applyFocusInstant();
          }
        }
      }

      controlsChanged = controls.update();

      core.uniforms.uTime.value = simTime;
      ribbons.uniforms.uTime.value = simTime;
      starLayers.forEach((layer) => { layer.uniforms.uTime.value = simTime; });
      tetherMaterial.uniforms.uTime.value = simTime;
      primaryTubeMaterial.uniforms.uTime.value = simTime;
      hoverTubeMaterial.uniforms.uTime.value = simTime;

      for (const rec of anchorRecords) {
        rec.halo.quaternion.copy(camera.quaternion);
        rec.ring.rotation.z = simTime * 0.55 + rec.index * 0.85;
        rec.ring.rotation.y = Math.sin(simTime * 0.35 + rec.index) * 0.38;
      }

      coreProjected.copy(origin).project(camera);
      backdrop.uniforms.uCenter.value.set(
        THREE.MathUtils.clamp(coreProjected.x * 0.5 + 0.5, 0.1, 0.9),
        THREE.MathUtils.clamp(coreProjected.y * 0.5 + 0.5, 0.1, 0.9),
      );

      if (composer) composer.render();
      else renderer.render(scene, camera);

      const camMoved =
        Number.isNaN(prevCamPos.x) ||
        prevCamPos.distanceToSquared(camera.position) > 1e-6 ||
        1 - Math.abs(prevCamQuat.dot(camera.quaternion)) > 1e-7;
      if (camMoved) {
        prevCamPos.copy(camera.position);
        prevCamQuat.copy(camera.quaternion);
      }
      if (overlayDirty || camMoved || focusActive) {
        overlayDirty = false;
        projectOverlayStars();
      }
    } finally {
      inDraw = false;
    }

    if (!frame && !disposed && inView && !document.hidden && (!reducedMotion || focusActive || controlsChanged)) {
      frame = requestAnimationFrame(draw);
    }
  }

  function redraw() {
    if (inDraw || frame || disposed || !inView || document.hidden) return;
    frame = requestAnimationFrame(draw);
  }

  function getDefaultCameraPosition(out = new THREE.Vector3()) {
    const distance = width < 460 ? 1.52 : height > width ? 1.32 : 1;
    return out.set(4 * distance, 67 * distance, 84 * distance);
  }

  function reset(immediate = false) {
    getDefaultCameraPosition(camGoal);
    targetGoal.set(0, 0, 0);
    overlayDirty = true;
    if (immediate || reducedMotion) {
      focusActive = false;
      resetCamActive = false;
      controls.enableDamping = false;
      controls.update();
      camera.position.copy(camGoal);
      controls.target.copy(targetGoal);
      controls.update();
      controls.enableDamping = true;
      redraw();
    } else {
      focusActive = true;
      resetCamActive = true;
      redraw();
    }
  }

  const handleControlStart = () => {
    focusActive = false;
    resetCamActive = false;
    stage.dataset.dragging = 'true';
  };
  const handleControlEnd = () => {
    delete stage.dataset.dragging;
  };
  const handleControlChange = () => {
    redraw();
  };
  const handleVisibility = () => {
    lastNow = 0;
    redraw();
  };
  const handleMotionChange = () => {
    reducedMotion = motion.matches;
    lastNow = 0;
    if (reducedMotion && focusActive) {
      applyFocusInstant();
    }
    redraw();
  };

  const resizeObserver = new ResizeObserver(([entry]) => {
    const firstMeasure = width === 1 && height === 1;
    width = Math.max(1, entry.contentRect.width);
    height = Math.max(1, entry.contentRect.height);
    const pr = Math.min(window.devicePixelRatio || 1, quality ? 1.5 : 1.15);
    renderer.setPixelRatio(pr);
    renderer.setSize(width, height, false);
    composer?.setSize(width, height, pr);
    starLayers.forEach((layer) => { layer.uniforms.uPixelRatio.value = pr; });
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    overlayDirty = true;
    if (firstMeasure) reset(true);
    else redraw();
  });

  const visibilityObserver = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    lastNow = 0;
    if (inView) redraw();
  });

  resizeObserver.observe(stage);
  visibilityObserver.observe(stage);
  controls.addEventListener('start', handleControlStart);
  controls.addEventListener('end', handleControlEnd);
  controls.addEventListener('change', handleControlChange);
  document.addEventListener('visibilitychange', handleVisibility);
  motion.addEventListener('change', handleMotionChange);
  reset(true);

  return {
    reset() {
      reset(false);
    },
    zoom(factor) {
      focusActive = false;
      resetCamActive = false;
      const offset = camera.position.clone().sub(controls.target);
      const nextDistance = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
      offset.setLength(nextDistance);
      camera.position.copy(controls.target).add(offset);
      controls.update();
      overlayDirty = true;
      redraw();
    },
    sync(entries, points, selected, related) {
      currentEntries = entries;
      currentPoints = points;
      currentSelected = selected || null;
      currentRelated = related || [];
      overlayDirty = true;
      positions = entries
        .map(({ id }) => {
          const pt = points.get(id);
          return pt ? { id, vector: position(pt) } : null;
        })
        .filter(Boolean);

      const nextAnchorsKey = entries
        .map(({ id }) => {
          const pt = points.get(id);
          return pt ? `${id}:${pt.x}:${pt.y}:${pt.color || ''}` : '';
        })
        .filter(Boolean)
        .join('|');

      if (nextAnchorsKey !== anchorsKey) {
        anchorsKey = nextAnchorsKey;
        rebuildAnchors();
      } else {
        updateAnchorStates();
      }

      const nextTubesKey = buildTubesSignature();
      if (nextTubesKey !== tubesKey) {
        tubesKey = nextTubesKey;
        rebuildTubes();
      }

      const nextSelectedId = currentSelected?.id || null;
      if (nextSelectedId !== lastSelectedId) {
        lastSelectedId = nextSelectedId;
        if (currentSelected && points.get(currentSelected.id)) {
          const selectedPos = position(points.get(currentSelected.id));
          targetGoal.copy(selectedPos).multiplyScalar(0.72);
          resetCamActive = false;
          focusActive = true;
        }
      }
      redraw();
    },
    setHover(hovered, hoveredRelated) {
      const nextHoverId = hovered?.id || null;
      const prevHoverId = currentHovered?.id || null;
      const nextRelKey = (hoveredRelated || []).map(({ entry }) => entry.id).join(',');
      const prevRelKey = currentHoveredRelated.map(({ entry }) => entry.id).join(',');
      if (nextHoverId === prevHoverId && nextRelKey === prevRelKey) return;
      currentHovered = hovered || null;
      currentHoveredRelated = hoveredRelated || [];
      updateAnchorStates();
      const nextTubesKey = buildTubesSignature();
      if (nextTubesKey !== tubesKey) {
        tubesKey = nextTubesKey;
        rebuildTubes();
      }
      redraw();
    },
    dispose() {
      disposed = true;
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      controls.removeEventListener('start', handleControlStart);
      controls.removeEventListener('end', handleControlEnd);
      controls.removeEventListener('change', handleControlChange);
      delete stage.dataset.dragging;
      document.removeEventListener('visibilitychange', handleVisibility);
      motion.removeEventListener('change', handleMotionChange);
      controls.dispose();
      cancelAnimationFrame(frame);
      clearTubes();
      clearAnchors();
      anchorOrbGeo.dispose();
      anchorHaloGeo.dispose();
      anchorRingGeo.dispose();
      tetherMaterial.dispose();
      primaryTubeMaterial.dispose();
      hoverTubeMaterial.dispose();
      backdrop.dispose();
      core.dispose();
      ribbons.dispose();
      starLayers.forEach((layer) => layer.dispose());
      composer?.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
    },
  };
}
