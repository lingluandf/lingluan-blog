import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, Loader2, Radio, RotateCcw } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  createHaloMaterial,
  createObservatoryBackdrop,
  createObservatoryComposer,
  createSynapseMaterial,
  createVolumetricCore,
} from './GalaxySpace';

const API = '/neural-api';
const TAU = Math.PI * 2;

const KIND_LABEL = {
  preference: '习惯', pitfall: '坑', decision: '决定',
  insight: '经验', progress: '进度', output: '交付',
};

const ARM_ROWS = [
  ['lex', '词法', '#9DC1FF'],
  ['act', '激活', '#7CC9F2'],
  ['graph', '图扩散', '#A8D8EA'],
  ['recency', '时效', '#E8EDF7'],
];

const ARM_COLOR_MAP = Object.fromEntries(ARM_ROWS.map(([key, , color]) => [key, color]));
const ARM_INDEX_MAP = Object.fromEntries(ARM_ROWS.map(([key], idx) => [key, idx]));

const SAMPLE_RECALL_DATA = {
  ok: true,
  items: [
    {
      id: 'sample-1',
      rank: 1,
      score: 0.892,
      title: '星图和召回台共用深空蓝灰配色',
      kind: 'decision',
      project: '个人博客',
      tags: ['配色', 'Three.js'],
      updatedAt: '2026-11-26T10:00:00Z',
      arms: { lex: 0.88, act: 0.62, graph: 0.41, recency: 0.74, hop: null, via: null, matched: ['星图', '召回', '配色'] },
    },
    {
      id: 'sample-2',
      rank: 2,
      score: 0.814,
      title: '整站保持深色背景，不在首屏外堆白色卡片',
      kind: 'preference',
      project: '个人博客',
      tags: ['设计', '排版', '习惯'],
      updatedAt: '2026-11-24T10:00:00Z',
      arms: { lex: 0.36, act: 0.96, graph: 0.48, recency: 0.82, hop: null, via: null, matched: ['深色'] },
    },
    {
      id: 'sample-3',
      rank: 3,
      score: 0.768,
      title: '443 端口用 nginx stream 按 TLS ClientHello 分流 SSH 和 HTTPS',
      kind: 'insight',
      project: 'server-ops',
      tags: ['Nginx', '部署', '443'],
      updatedAt: '2026-11-20T10:00:00Z',
      arms: { lex: 0.28, act: 0.54, graph: 0.91, recency: 0.65, hop: 1, via: 'sample-1', matched: ['分流'] },
    },
    {
      id: 'sample-4',
      rank: 4,
      score: 0.731,
      title: '首页风场星核改用 HDR Bloom 和流光管线',
      kind: 'output',
      project: '个人博客',
      tags: ['Three.js', 'Shader', 'Bloom'],
      updatedAt: '2026-11-27T10:00:00Z',
      arms: { lex: 0.42, act: 0.51, graph: 0.58, recency: 0.95, hop: null, via: null, matched: ['星核'] },
    },
    {
      id: 'sample-5',
      rank: 5,
      score: 0.684,
      title: '四路召回用 MMR 去掉重复条目',
      kind: 'insight',
      project: 'neural',
      tags: ['召回', 'MMR', '图扩散'],
      updatedAt: '2026-11-18T10:00:00Z',
      arms: { lex: 0.81, act: 0.44, graph: 0.52, recency: 0.61, hop: null, via: null, matched: ['四路', '召回'] },
    },
    {
      id: 'sample-6',
      rank: 6,
      score: 0.642,
      title: 'AURORA 在音轨末端挂六段均衡，避开蓝牙和原厂音效冲突',
      kind: 'pitfall',
      project: 'AURORA',
      tags: ['Android', '音频', 'Dolby'],
      updatedAt: '2026-11-12T10:00:00Z',
      arms: { lex: 0.22, act: 0.78, graph: 0.39, recency: 0.57, hop: null, via: null, matched: [] },
    },
    {
      id: 'sample-7',
      rank: 7,
      score: 0.605,
      title: '共享题库改成增量拉取，考试模式加上超时重试和断点恢复',
      kind: 'progress',
      project: '超星学习通插件',
      tags: ['题库', 'Windows', '同步'],
      updatedAt: '2026-11-20T10:00:00Z',
      arms: { lex: 0.19, act: 0.41, graph: 0.79, recency: 0.68, hop: 2, via: 'sample-5', matched: [] },
    },
    {
      id: 'sample-8',
      rank: 8,
      score: 0.572,
      title: '静态站发布用 rsync --delete 清掉带 hash 的旧文件',
      kind: 'decision',
      project: 'server-ops',
      tags: ['部署', 'Vite', 'Nginx'],
      updatedAt: '2026-11-25T10:00:00Z',
      arms: { lex: 0.25, act: 0.48, graph: 0.34, recency: 0.89, hop: null, via: null, matched: [] },
    },
  ],
  trace: {
    query: '四路召回与星图渲染',
    cleaned: '四路 召回 星图 渲染',
    weights: { lexical: 0.55, activation: 0.30, recency: 0.15 },
    counts: { corpus: 48, lexical: 14, activation: 12, graph: 9, profile: 3, droppedByMmr: 2 },
    ms: 1.84,
  },
};

function dominantArm(item) {
  const arms = item?.arms || {};
  const candidates = [
    ['lex', arms.lex ?? 0],
    ['act', arms.act ?? 0],
    ['graph', arms.graph ?? 0],
    ['recency', arms.recency ?? 0],
  ];
  candidates.sort((a, b) => b[1] - a[1]);
  return candidates[0][1] > 0 ? candidates[0][0] : 'lex';
}

// 把召回结果摆成星云：分数决定半径（越靠中心越相关），类别决定角度
function layoutPoints(items) {
  const points = new Map();
  const byKind = new Map();
  items.forEach((it) => {
    if (!byKind.has(it.kind)) byKind.set(it.kind, []);
    byKind.get(it.kind).push(it);
  });
  const kinds = [...byKind.keys()];
  kinds.forEach((kind, ki) => {
    const group = byKind.get(kind);
    const baseAngle = (ki / Math.max(1, kinds.length)) * TAU + 0.32;
    group.forEach((it, i) => {
      const r = 0.16 + 0.34 * Math.pow(1 - Math.min(1, it.score), 1.45);
      const a = baseAngle + (i - (group.length - 1) / 2) * 0.24;
      points.set(it.id, {
        x: 0.5 + Math.cos(a) * r,
        y: 0.5 + Math.sin(a) * r * 0.9,
      });
    });
  });
  return points;
}

function seededRandom(seed = 80421) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function createNebulaCloud(count = 1800) {
  const random = seededRandom(80421);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const palette = ARM_ROWS.map(([, , hex]) => new THREE.Color(hex));

  for (let i = 0; i < count; i += 1) {
    const arm = i % 4;
    const radial = 32 + Math.pow(random(), 0.85) * 235;
    const angle = (arm * TAU) / 4 + Math.log(1 + radial * 0.04) * 1.35 + (random() - 0.5) * 1.15;
    const height = (random() - 0.5) * (42 + radial * 0.28);

    positions[i * 3] = Math.cos(angle) * radial;
    positions[i * 3 + 1] = height;
    positions[i * 3 + 2] = Math.sin(angle) * radial;

    const c = palette[arm].clone().multiplyScalar(0.32 + random() * 0.68);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;

    const seed = random();
    seeds[i] = seed;
    sizes[i] = 2.2 + Math.pow(seed, 4.0) * 5.2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const uniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: 1 },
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

      uniform float uTime, uPixelRatio;

      varying vec3 vColor;
      varying float vTwinkle;

      void main() {
        vec3 p = position;
        float radius = length(p.xz);
        float rot = uTime * (0.032 - min(radius, 240.0) * 0.00008);
        float c = cos(rot);
        float s = sin(rot);
        p.xz = mat2(c, s, -s, c) * p.xz;

        vec4 viewPos = modelViewMatrix * vec4(p, 1.0);
        vTwinkle = 0.58 + 0.42 * sin(uTime * (1.2 + aSeed * 2.2) + aSeed * 110.0);
        vColor = aColor * (0.85 + pow(aSeed, 4.0) * 0.68);
        gl_PointSize = aSize * uPixelRatio * clamp(210.0 / max(-viewPos.z, 1.0), 0.35, 2.4);
        gl_Position = projectionMatrix * viewPos;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;

      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float light = exp(-r * r * 5.2) * (1.0 - smoothstep(0.65, 1.0, r));
        gl_FragColor = vec4(vColor, light * vTwinkle * 0.82);
      }
    `,
  });

  const object = new THREE.Points(geometry, material);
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

function buildRecallFilament(fromVec, toVec, armIndex = 0) {
  const mid = fromVec.clone().add(toVec).multiplyScalar(0.5);
  const delta = toVec.clone().sub(fromVec);
  const dist = delta.length();
  const perp = new THREE.Vector3(-delta.z, 0, delta.x);
  if (perp.lengthSq() > 1e-6) perp.normalize();
  const sign = armIndex % 2 === 0 ? 1 : -1;
  mid.addScaledVector(perp, dist * 0.16 * sign);
  mid.y += Math.max(12, dist * 0.16) + (armIndex - 1.5) * 3.5;
  return new THREE.QuadraticBezierCurve3(fromVec.clone(), mid, toVec.clone());
}

export default function RecallPage() {
  const [query, setQuery] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [live, setLive] = useState(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [error, setError] = useState('');
  const [previewMode, setPreviewMode] = useState(false);

  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const space3d = useRef(null);
  const labelsRef = useRef(new Map());
  const queryRef = useRef(query);
  queryRef.current = query;
  const [mode, setMode] = useState('loading');

  const items = data?.items || [];
  const points = useMemo(() => layoutPoints(items), [items]);

  const run = useCallback(async (q) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API}/recall?q=${encodeURIComponent(q)}&limit=14`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`接口返回 ${res.status}`);
      const json = await res.json().catch(() => null);
      if (!json || !json.ok) throw new Error((json && json.error) || '召回失败');
      setPreviewMode(false);
      setLiveConnected(true);
      setData(json);
      setSelectedId(json.items?.[0]?.id ?? null);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSampleRecall = useCallback(() => {
    setError('');
    setPreviewMode(true);
    setLiveConnected(false);
    setData(SAMPLE_RECALL_DATA);
    setSelectedId(SAMPLE_RECALL_DATA.items[0]?.id ?? null);
  }, []);

  useEffect(() => { run(''); }, [run]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: false,
        antialias: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setMode('flat');
      return undefined;
    }

    const touch = window.matchMedia('(pointer: coarse)');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const quality = !touch.matches && window.innerWidth >= 680;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, quality ? 1.5 : 1.15);
    renderer.setPixelRatio(pixelRatio);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#05070F');
    const camera = new THREE.PerspectiveCamera(46, 1, 1, 700);
    const getDefaultCam = (w, h) => {
      if (w <= 520) {
        const aspect = Math.max(0.58, w / Math.max(1, h));
        const scale = Math.min(1.72, Math.max(w < 440 ? 1.38 : 1.16, 1.02 / aspect));
        return new THREE.Vector3(0, 118 * scale, 175 * scale);
      }
      return new THREE.Vector3(0, 74, 198);
    };
    const defaultCam = getDefaultCam(stage.clientWidth || window.innerWidth, stage.clientHeight || 560);
    camera.position.copy(defaultCam);

    const controls = new OrbitControls(camera, canvas);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 85;
    controls.maxDistance = 420;

    const composer = createObservatoryComposer(renderer, scene, camera, {
      strength: 0.62,
      radius: 0.46,
      threshold: 0.45,
      exposure: 1.04,
      quality,
    });

    const backdrop = createObservatoryBackdrop();
    const core = createVolumetricCore({ coreRadius: 8.5, coronaRadius: 13.8, granScale: 3.6 });
    const nebula = createNebulaCloud(quality ? 1800 : 1100);
    nebula.uniforms.uPixelRatio.value = pixelRatio;

    const coreRingGeo = new THREE.BufferGeometry().setFromPoints(
      Array.from({ length: 64 }, (_, i) => new THREE.Vector3(Math.cos((i * TAU) / 64) * 18.5, Math.sin((i * TAU) / 64) * 18.5, 0)),
    );
    const coreRingMat = new THREE.LineBasicMaterial({
      color: '#9DC1FF',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreRing = new THREE.LineLoop(coreRingGeo, coreRingMat);
    coreRing.rotation.x = 1.12;

    const nodeOrbGeo = new THREE.SphereGeometry(1.9, 16, 16);
    const nodeHaloGeo = new THREE.PlaneGeometry(1, 1);
    const nodeRingGeo = new THREE.BufferGeometry().setFromPoints(
      Array.from({ length: 48 }, (_, i) => new THREE.Vector3(Math.cos((i * TAU) / 48), Math.sin((i * TAU) / 48), 0)),
    );
    const packetGeo = new THREE.SphereGeometry(1.45, 14, 14);
    const packetMat = new THREE.MeshBasicMaterial({
      color: '#E8EDF7',
      transparent: true,
      opacity: 0.95,
    });
    const packet = new THREE.Mesh(packetGeo, packetMat);
    packet.visible = false;

    const nodesGroup = new THREE.Group();
    const filamentsGroup = new THREE.Group();
    scene.add(backdrop.object, nebula.object, core.group, coreRing, filamentsGroup, nodesGroup, packet);

    const origin = new THREE.Vector3(0, 0, 0);
    const projected = new THREE.Vector3();
    const coreProjected = new THREE.Vector3();
    const targetGoal = new THREE.Vector3();
    const camGoal = defaultCam.clone();
    const prevTarget = new THREE.Vector3();
    const panDelta = new THREE.Vector3();
    const prevCamPos = new THREE.Vector3(NaN, NaN, NaN);
    const prevCamQuat = new THREE.Quaternion();
    const silverColor = new THREE.Color('#E8EDF7');
    const scratchColor = new THREE.Color();

    const selectedTubeMat = createSynapseMaterial({
      color: '#9DC1FF',
      accent: '#E8EDF7',
      baseAlpha: 0.62,
      highlight: 1.0,
      speed: 1.35,
    });
    const hopMat = createSynapseMaterial({
      color: '#A8D8EA',
      accent: '#E8EDF7',
      baseAlpha: 0.48,
      highlight: 0.75,
      speed: 1.15,
    });

    const current = new Map();
    const labelMetrics = new Map();
    const labelCache = new Map();
    const nodeRecords = [];
    const filamentRecords = [];
    const visibleLabelsPool = [];

    let selectedTubeMesh = null;
    let hopMesh = null;
    let itemsKey = '';
    let labelsDirty = true;
    let frame = 0;
    let inDraw = false;
    let W = 1;
    let H = 1;
    let simTime = 0;
    let lastNow = 0;
    let inView = true;
    let disposed = false;
    let reducedMotion = motion.matches;
    let focusActive = false;
    let resetCamActive = false;
    let userDragged = false;
    let selectedCurve = null;
    let lastSelId = null;

    function clearSelectionMeshes() {
      if (selectedTubeMesh) {
        filamentsGroup.remove(selectedTubeMesh);
        selectedTubeMesh.geometry?.dispose?.();
        selectedTubeMesh = null;
      }
      if (hopMesh) {
        filamentsGroup.remove(hopMesh);
        hopMesh.geometry?.dispose?.();
        hopMesh = null;
      }
      selectedCurve = null;
      packet.visible = false;
    }

    function clearDynamic() {
      clearSelectionMeshes();
      while (filamentsGroup.children.length > 0) {
        const mesh = filamentsGroup.children[0];
        filamentsGroup.remove(mesh);
        mesh.geometry?.dispose?.();
      }
      for (const rec of filamentRecords) rec.material.dispose();
      filamentRecords.length = 0;

      while (nodesGroup.children.length > 0) {
        nodesGroup.remove(nodesGroup.children[0]);
      }
      for (const rec of nodeRecords) {
        rec.orbMat.dispose();
        rec.ringMat.dispose();
        rec.haloMat.dispose();
      }
      nodeRecords.length = 0;
    }

    function measureLabels() {
      for (const [id, el] of labelsRef.current) {
        if (!el) continue;
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        if (w > 0 && h > 0) {
          labelMetrics.set(id, { w, h });
        }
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
        if (!reducedMotion) simTime += dt;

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
            const targetDone = controls.target.distanceTo(targetGoal) < 0.1;
            const camDone = !resetCamActive || camera.position.distanceTo(camGoal) < 0.15;
            if (targetDone && camDone) {
              applyFocusInstant();
            }
          }
        }

        controlsChanged = controls.update();

      core.uniforms.uTime.value = simTime;
      nebula.uniforms.uTime.value = simTime;
      coreRing.rotation.z = simTime * 0.28;
      coreRing.rotation.y = Math.sin(simTime * 0.22) * 0.24;

      selectedTubeMat.uniforms.uTime.value = simTime;
      hopMat.uniforms.uTime.value = simTime;
      for (const rec of filamentRecords) {
        rec.material.uniforms.uTime.value = simTime;
      }

      for (const rec of nodeRecords) {
        rec.halo.quaternion.copy(camera.quaternion);
        rec.ring.rotation.z = simTime * 0.58 + rec.index * 0.75;
        rec.ring.rotation.y = Math.sin(simTime * 0.35 + rec.index) * 0.4;
      }

      if (selectedCurve && !reducedMotion) {
        packet.visible = true;
        const t = (simTime * 0.42) % 1;
        selectedCurve.getPoint(t, packet.position);
        const pulseScale = 0.85 + 0.35 * Math.sin(t * Math.PI);
        packet.scale.setScalar(pulseScale);
      } else {
        packet.visible = false;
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

      if (labelsDirty || camMoved || focusActive) {
        labelsDirty = false;
        let visibleCount = 0;
        for (const [id, vec] of current) {
          projected.copy(vec).project(camera);
          const el = labelsRef.current.get(id);
          if (!el) continue;
          const rawX = (projected.x + 1) * W * 0.5;
          const rawY = (1 - projected.y) * H * 0.5;
          const visible = W > 1 && H > 1 && projected.z > -1 && projected.z < 1
            && rawX > -12 && rawY > -12 && rawX < W + 12 && rawY < H + 12;
          if (!visible) {
            const prev = labelCache.get(id);
            if (!prev || prev.vis !== false) {
              el.style.visibility = 'hidden';
              if (prev) prev.vis = false;
              else labelCache.set(id, { qx: NaN, qy: NaN, vis: false });
            }
            continue;
          }
          const metrics = labelMetrics.get(id);
          const w = metrics ? metrics.w : 140;
          const h = metrics ? metrics.h : 28;
          const halfW = w * 0.5;
          const halfH = h * 0.5;
          const minX = Math.min(W * 0.5, halfW + 8);
          const maxX = Math.max(W * 0.5, W - halfW - 8);
          const cx = THREE.MathUtils.clamp(rawX, minX, maxX);
          const topClear = cx + halfW > W - 195 ? Math.max(halfH + 8, 54 + halfH) : Math.max(halfH + 8, 52);
          const minY = Math.min(H * 0.5, topClear);
          const maxY = Math.max(H * 0.5, H - halfH - 10);
          const cy = THREE.MathUtils.clamp(rawY, minY, maxY);
          let slot = visibleLabelsPool[visibleCount];
          if (!slot) {
            slot = { id, el, x: cx, y: cy, w, h, minY, maxY };
            visibleLabelsPool[visibleCount] = slot;
          } else {
            slot.id = id;
            slot.el = el;
            slot.x = cx;
            slot.y = cy;
            slot.w = w;
            slot.h = h;
            slot.minY = minY;
            slot.maxY = maxY;
          }
          visibleCount += 1;
        }
        visibleLabelsPool.length = visibleCount;

        if (visibleCount > 1) {
          const cmpLabel = (a, b) => a.y - b.y || a.x - b.x || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
          visibleLabelsPool.sort(cmpLabel);
          for (let pass = 0; pass < 2; pass += 1) {
            for (let i = 0; i < visibleCount; i += 1) {
              for (let j = i + 1; j < visibleCount; j += 1) {
                const a = visibleLabelsPool[i];
                const b = visibleLabelsPool[j];
                if (Math.abs(a.x - b.x) >= (a.w + b.w) * 0.5 + 4) continue;
                const dy = b.y - a.y;
                const needY = (a.h + b.h) * 0.5 + 4;
                if (Math.abs(dy) < needY) {
                  const push = (needY - Math.abs(dy)) * 0.5;
                  const sign = dy >= 0 ? 1 : -1;
                  a.y = THREE.MathUtils.clamp(a.y - sign * push, a.minY, a.maxY);
                  b.y = THREE.MathUtils.clamp(b.y + sign * push, b.minY, b.maxY);
                }
              }
            }
            visibleLabelsPool.sort(cmpLabel);
          }
          for (let i = 0; i < visibleCount; i += 1) {
            const b = visibleLabelsPool[i];
            for (let j = 0; j < i; j += 1) {
              const a = visibleLabelsPool[j];
              if (Math.abs(a.x - b.x) < (a.w + b.w) * 0.5 + 4) {
                const needY = (a.h + b.h) * 0.5 + 4;
                if (b.y < a.y + needY) b.y = Math.min(b.maxY, a.y + needY);
              }
            }
          }
          for (let i = visibleCount - 1; i >= 0; i -= 1) {
            const a = visibleLabelsPool[i];
            for (let j = i + 1; j < visibleCount; j += 1) {
              const b = visibleLabelsPool[j];
              if (Math.abs(a.x - b.x) < (a.w + b.w) * 0.5 + 4) {
                const needY = (a.h + b.h) * 0.5 + 4;
                if (a.y > b.y - needY) a.y = Math.max(a.minY, b.y - needY);
              }
            }
          }
        }

        for (let i = 0; i < visibleCount; i += 1) {
          const lbl = visibleLabelsPool[i];
          const qx = Math.round(lbl.x * 10) / 10;
          const qy = Math.round(lbl.y * 10) / 10;
          const prev = labelCache.get(lbl.id);
          if (!prev || prev.qx !== qx || prev.qy !== qy) {
            lbl.el.style.transform = `translate3d(${qx.toFixed(1)}px, ${qy.toFixed(1)}px, 0) translate(-50%, -50%)`;
          }
          if (!prev || prev.vis !== true) {
            lbl.el.style.visibility = 'visible';
          }
          if (prev) {
            prev.qx = qx;
            prev.qy = qy;
            prev.vis = true;
          } else {
            labelCache.set(lbl.id, { qx, qy, vis: true });
          }
        }
      }
      } finally {
        inDraw = false;
      }

      if (!frame && !disposed && inView && !document.hidden && (!reducedMotion || focusActive || controlsChanged)) {
        frame = requestAnimationFrame(draw);
      }
    }

    const redraw = () => {
      if (inDraw || frame || disposed || !inView || document.hidden) return;
      frame = requestAnimationFrame(draw);
    };

    const handleControlStart = () => {
      userDragged = true;
      focusActive = false;
      resetCamActive = false;
      stage.dataset.dragging = 'true';
    };
    const handleControlEnd = () => {
      delete stage.dataset.dragging;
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

    const ro = new ResizeObserver(([entry]) => {
      W = Math.max(1, entry.contentRect.width);
      H = Math.max(1, entry.contentRect.height);
      const pr = Math.min(window.devicePixelRatio || 1, quality ? 1.5 : 1.15);
      renderer.setPixelRatio(pr);
      renderer.setSize(W, H, false);
      composer?.setSize(W, H, pr);
      nebula.uniforms.uPixelRatio.value = pr;
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
      defaultCam.copy(getDefaultCam(W, H));
      if (!userDragged && !resetCamActive) {
        camera.position.copy(defaultCam);
        controls.update();
      }
      measureLabels();
      labelsDirty = true;
      redraw();
    });

    const vo = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      lastNow = 0;
      if (inView) redraw();
    });

    ro.observe(stage);
    vo.observe(stage);
    controls.addEventListener('start', handleControlStart);
    controls.addEventListener('end', handleControlEnd);
    controls.addEventListener('change', redraw);
    document.addEventListener('visibilitychange', handleVisibility);
    motion.addEventListener('change', handleMotionChange);
    redraw();
    setMode('3d');

    space3d.current = {
      reset() {
        userDragged = false;
        defaultCam.copy(getDefaultCam(W, H));
        targetGoal.set(0, 0, 0);
        camGoal.copy(defaultCam);
        labelsDirty = true;
        if (reducedMotion) {
          controls.target.copy(targetGoal);
          camera.position.copy(camGoal);
          controls.update();
          redraw();
        } else {
          focusActive = true;
          resetCamActive = true;
          redraw();
        }
      },
      update(list, pts, selId) {
        const nextItemsKey = list
          .map((it) => {
            const p = pts.get(it.id);
            return p ? `${it.id}:${it.score}:${dominantArm(it)}:${p.x}:${p.y}` : '';
          })
          .join('|');

        if (nextItemsKey !== itemsKey) {
          itemsKey = nextItemsKey;
          clearDynamic();
          current.clear();

          list.forEach((it, index) => {
            const p = pts.get(it.id);
            if (!p) return;
            const armKey = dominantArm(it);
            const armColorHex = ARM_COLOR_MAP[armKey] || '#9DC1FF';
            const armIndex = ARM_INDEX_MAP[armKey] ?? 0;

            const x = (p.x - 0.5) * 300;
            const z = (p.y - 0.5) * 260;
            const y = Math.sin(x * 0.05 + z * 0.04) * 10 + (armIndex - 1.5) * 4.5;
            const vec = new THREE.Vector3(x, y, z);
            current.set(it.id, vec);

            const baseColor = new THREE.Color(armColorHex);
            const orbMat = new THREE.MeshBasicMaterial({ color: baseColor.clone() });
            const orb = new THREE.Mesh(nodeOrbGeo, orbMat);

            const ringMat = new THREE.LineBasicMaterial({
              color: armColorHex,
              transparent: true,
              opacity: 0.45,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            });
            const ring = new THREE.LineLoop(nodeRingGeo, ringMat);
            ring.rotation.x = 0.72;

            const haloMat = createHaloMaterial(armColorHex);
            const halo = new THREE.Mesh(nodeHaloGeo, haloMat);

            const nodeGroup = new THREE.Group();
            nodeGroup.position.copy(vec);
            nodeGroup.add(halo, orb, ring);
            nodesGroup.add(nodeGroup);

            const curve = buildRecallFilament(origin, vec, armIndex);
            const tubeMat = createSynapseMaterial({
              color: armColorHex,
              accent: '#E8EDF7',
              baseAlpha: 0.24,
              highlight: 0.15,
              speed: 0.75,
            });
            const tubeGeo = new THREE.TubeGeometry(curve, 28, 0.44, 6, false);
            const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
            tubeMesh.renderOrder = 2;
            filamentsGroup.add(tubeMesh);
            filamentRecords.push({ material: tubeMat });

            nodeRecords.push({
              id: it.id,
              score: it.score,
              armColorHex,
              baseColor,
              curve,
              index,
              orb,
              halo,
              ring,
              orbMat,
              ringMat,
              haloMat,
              tubeMesh,
            });
          });

          for (const id of labelMetrics.keys()) {
            if (!labelsRef.current.has(id)) labelMetrics.delete(id);
          }
          for (const id of labelCache.keys()) {
            if (!labelsRef.current.has(id)) labelCache.delete(id);
          }
          measureLabels();
          labelsDirty = true;
        }

        clearSelectionMeshes();

        for (const rec of nodeRecords) {
          const isSelected = rec.id === selId;
          scratchColor.copy(rec.baseColor).lerp(silverColor, isSelected ? 0.72 : 0.35);
          if (isSelected) scratchColor.multiplyScalar(1.42);
          else scratchColor.multiplyScalar(0.85 + rec.score * 0.4);
          rec.orbMat.color.copy(scratchColor);
          rec.orb.scale.setScalar(isSelected ? 1.48 : 0.85 + rec.score * 0.35);
          rec.ringMat.opacity = isSelected ? 0.92 : 0.45;
          rec.ring.scale.setScalar(isSelected ? 6.4 : 3.8);
          rec.haloMat.uniforms.uBoost.value = isSelected ? 1.55 : 0.85;
          rec.haloMat.uniforms.uAlpha.value = isSelected ? 0.76 : 0.5;
          rec.halo.scale.setScalar(isSelected ? 24 : 15);
          rec.tubeMesh.visible = !isSelected;

          if (isSelected) {
            selectedCurve = rec.curve;
            selectedTubeMat.uniforms.uColor.value.set(rec.armColorHex);
            const selGeo = new THREE.TubeGeometry(rec.curve, 28, 0.92, 6, false);
            selectedTubeMesh = new THREE.Mesh(selGeo, selectedTubeMat);
            selectedTubeMesh.renderOrder = 3;
            filamentsGroup.add(selectedTubeMesh);
          }
        }

        // If selected memory came via graph diffusion hop, also connect via -> selected
        const selItem = list.find((it) => it.id === selId);
        const selVec = current.get(selId);
        if (selItem?.arms?.via && selVec && current.has(selItem.arms.via)) {
          const viaVec = current.get(selItem.arms.via);
          const hopCurve = buildRecallFilament(viaVec, selVec, 2);
          const hopGeo = new THREE.TubeGeometry(hopCurve, 28, 0.56, 6, false);
          hopMesh = new THREE.Mesh(hopGeo, hopMat);
          hopMesh.renderOrder = 3;
          filamentsGroup.add(hopMesh);
        }

        if (selId && selId !== lastSelId && selVec) {
          lastSelId = selId;
          targetGoal.copy(selVec).multiplyScalar(0.22);
          resetCamActive = false;
          focusActive = true;
        }

        redraw();
      },
    };

    return () => {
      disposed = true;
      ro.disconnect();
      vo.disconnect();
      controls.removeEventListener('start', handleControlStart);
      controls.removeEventListener('end', handleControlEnd);
      controls.removeEventListener('change', redraw);
      delete stage.dataset.dragging;
      document.removeEventListener('visibilitychange', handleVisibility);
      motion.removeEventListener('change', handleMotionChange);
      controls.dispose();
      cancelAnimationFrame(frame);
      clearDynamic();
      selectedTubeMat.dispose();
      hopMat.dispose();
      nodeOrbGeo.dispose();
      nodeHaloGeo.dispose();
      nodeRingGeo.dispose();
      packetGeo.dispose();
      packetMat.dispose();
      coreRingGeo.dispose();
      coreRingMat.dispose();
      core.dispose();
      nebula.dispose();
      backdrop.dispose();
      composer?.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
      space3d.current = null;
    };
  }, []);

  // 数据变了就同步到星云
  useEffect(() => {
    if (mode !== '3d') return;
    if (!items.length) {
      space3d.current?.update([], points, null);
      return;
    }
    const selected = items.find((it) => it.id === selectedId) || items[0];
    space3d.current?.update(items, points, selected.id);
  }, [items, points, selectedId, mode]);

  // 知识库变更：订阅公开流，变了就重新召回
  useEffect(() => {
    if (!liveConnected) return undefined;
    let es;
    try {
      es = new EventSource(`${API}/stream-public`);
      es.addEventListener('knowledge', (ev) => {
        let action = 'updated';
        try { action = JSON.parse(ev.data).action || 'updated'; } catch { /* 保持默认 */ }
        setLive({ action, at: Date.now() });
        run(queryRef.current);
      });
    } catch {
      es = null;
    }
    return () => es?.close();
  }, [liveConnected, run]);

  const selected = items.find((it) => it.id === selectedId) || items[0] || null;
  const trace = data?.trace;

  return (
    <div className="rc-page">
      <style>{`
        .rc-page{padding:var(--sp-8) 0 var(--sp-9);min-height:100vh}
        .rc-head{display:flex;align-items:flex-end;justify-content:space-between;gap:var(--sp-4);flex-wrap:wrap}
        .rc-title{font-size:var(--fs-2xl);line-height:1.1;margin:0}
        .rc-title em{font-style:normal;color:var(--accent)}
        .rc-sub{margin:var(--sp-2) 0 0;color:var(--muted);font-size:var(--fs-sm);line-height:1.5;max-width:62ch}
        .rc-legend{display:flex;align-items:center;gap:var(--sp-3);font-size:var(--fs-xs);color:var(--muted);flex-wrap:wrap}
        .rc-dot{width:7px;height:7px;border-radius:50%;display:inline-block;margin-right:6px}
        .rc-form{display:flex;gap:var(--sp-2);margin:var(--sp-5) 0 var(--sp-4)}
        .rc-input{flex:1;min-width:0;height:44px;padding:0 var(--sp-3);border-radius:var(--radius);border:1px solid var(--line);
          background:var(--panel);color:var(--text);font-size:var(--fs-sm);transition:border-color var(--dur-ui) var(--ease-out)}
        .rc-input::placeholder{color:var(--muted)}
        .rc-input:focus{outline:none;border-color:var(--accent)}
        .rc-btn{height:44px;padding:0 var(--sp-4);border-radius:var(--radius);border:1px solid var(--line);background:var(--panel);
          color:var(--text);font-size:var(--fs-sm);display:inline-flex;align-items:center;gap:var(--sp-2);cursor:pointer;flex-shrink:0;white-space:nowrap;
          transition:border-color var(--dur-ui) var(--ease-out),color var(--dur-ui) var(--ease-out),background-color var(--dur-ui) var(--ease-out)}
        .rc-btn:hover:not(:disabled){border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}
        .rc-btn:disabled{opacity:.55;cursor:not-allowed}
        .rc-btn-sm{min-height:36px;height:auto;padding:0 var(--sp-3);font-size:var(--fs-xs)}
        .rc-spin{animation:rc-spin 1s linear infinite}
        @keyframes rc-spin{to{transform:rotate(360deg)}}
        .rc-grid{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(280px,1fr);gap:var(--sp-4);align-items:start}
        @media(max-width:900px){.rc-grid{grid-template-columns:minmax(0,1fr)}}
        .rc-stage{position:relative;contain:layout paint style;height:min(68vh,560px);border-radius:var(--radius);overflow:hidden;
          background:var(--bg);border:1px solid var(--line)}
        .rc-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab}
        .rc-canvas:active{cursor:grabbing}
        .rc-stage-tools{position:absolute;top:var(--sp-3);right:var(--sp-3);z-index:4;display:flex;align-items:center;gap:var(--sp-2)}
        .rc-stage-hint{font-family:var(--font-mono);font-size:var(--fs-xs);color:var(--muted);text-shadow:0 1px 4px var(--bg)}
        .rc-icon-btn{display:grid;place-items:center;width:38px;height:38px;border-radius:var(--radius);border:1px solid var(--line);
          background:var(--panel);color:var(--text);cursor:pointer;transition:border-color var(--dur-press) var(--ease-out),color var(--dur-press) var(--ease-out)}
        .rc-icon-btn:hover{border-color:var(--accent);color:var(--accent)}
        .rc-star{position:absolute;left:0;top:0;visibility:hidden;transform:translate(-50%,-50%);will-change:transform;font-size:var(--fs-xs);line-height:1.25;min-height:28px;
          display:inline-flex;align-items:center;color:var(--text);background:color-mix(in srgb,var(--panel) 90%,transparent);border:1px solid var(--line);
          font-family:inherit;text-shadow:0 1px 4px var(--bg);white-space:nowrap;cursor:pointer;
          padding:2px var(--sp-2);border-radius:var(--radius);max-width:min(260px,42vw);overflow:hidden;text-overflow:ellipsis;
          transition:background-color var(--dur-press) var(--ease-out),border-color var(--dur-press) var(--ease-out),box-shadow var(--dur-press) var(--ease-out)}
        .rc-stage[data-dragging="true"] .rc-star{pointer-events:none}
        .rc-star-label{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .rc-star:hover,.rc-star[data-selected="1"]{color:var(--text);background:color-mix(in srgb,var(--panel-2) 92%,transparent);border-color:var(--accent)}
        .rc-star[data-selected="1"]{box-shadow:0 0 0 1px var(--accent)}
        .rc-flat{position:absolute;inset:0;padding:var(--sp-4);overflow:auto;display:flex;flex-direction:column;gap:var(--sp-2)}
        .rc-card{border:1px solid var(--line);border-radius:var(--radius);padding:var(--sp-3) var(--sp-4);background:var(--panel)}
        .rc-card h3{font-size:var(--fs-base);line-height:1.45;margin:0 0 var(--sp-2);color:var(--text);overflow-wrap:anywhere}
        .rc-meta{display:flex;gap:var(--sp-2);align-items:center;font-size:var(--fs-xs);color:var(--muted);flex-wrap:wrap}
        .rc-pill{border:1px solid var(--line);border-radius:var(--radius);padding:1px var(--sp-2);font-family:var(--font-mono);font-size:var(--fs-xs);background:var(--panel-2)}
        .rc-badge-preview{border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}
        .rc-arms{display:grid;gap:var(--sp-2);margin-top:var(--sp-3)}
        .rc-arm{display:grid;grid-template-columns:52px 1fr 48px;gap:var(--sp-2);align-items:center;font-size:var(--fs-xs);color:var(--muted)}
        .rc-bar{height:4px;border-radius:var(--radius);background:var(--panel-2);overflow:hidden}
        .rc-bar i{display:block;height:100%;border-radius:var(--radius);transition:width var(--dur-ui) var(--ease-out)}
        .rc-rank{font-family:var(--font-mono);font-variant-numeric:tabular-nums}
        .rc-trace{margin-top:var(--sp-3);font-family:var(--font-mono);font-size:var(--fs-xs);color:var(--muted);line-height:1.85;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
        .rc-trace b{color:var(--text);font-weight:600}
        .rc-live{display:inline-flex;align-items:center;gap:var(--sp-1);font-family:var(--font-mono);font-size:var(--fs-xs);color:var(--accent)}
        .rc-err{margin:var(--sp-3) 0;padding:var(--sp-2) var(--sp-3);border-left:2px solid var(--accent);background:var(--panel);
          font-size:var(--fs-sm);color:var(--text);display:flex;align-items:center;justify-content:space-between;gap:var(--sp-3);flex-wrap:wrap}
        .rc-tip{margin-top:var(--sp-3);font-family:var(--font-mono);font-size:var(--fs-xs);color:var(--muted);overflow-wrap:anywhere}
        @media(max-width:480px){
          .rc-page{padding:var(--sp-6) 0 var(--sp-7)}
          .rc-star{max-width:122px;padding:3px 6px;font-size:11px}
        }
      `}</style>

      <div className="page-wrap">
        <header className="rc-head">
          <div>
            <h1 className="rc-title">记忆<em>召回台</em></h1>
            <p className="rc-sub">作者的记忆检索台：输一个问题，按词法、激活、图扩散和时效四路算分找相关记录。</p>
          </div>
          <div className="rc-legend">
            {ARM_ROWS.map(([key, label, color]) => (
              <span key={key}><i className="rc-dot" style={{ background: color }} />{label}</span>
            ))}
            {previewMode && <span className="rc-pill rc-badge-preview">示例数据</span>}
            {live && <span className="rc-live"><Radio size={11} />知识库刚更新</span>}
          </div>
        </header>

        <form className="rc-form" onSubmit={(e) => { e.preventDefault(); run(query); }}>
          <input
            className="rc-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜记忆，如「为什么不用 MCP」"
          />
          <button className="rc-btn" type="submit" disabled={loading}>
            {loading ? <Loader2 size={14} className="rc-spin" /> : <Search size={14} />}
            {loading ? '召回中' : '召回'}
          </button>
        </form>

        {error && (
          <div className="rc-err" role="alert">
            <span>召回失败：{error}</span>
            <button type="button" className="rc-btn rc-btn-sm" onClick={loadSampleRecall}>
              看示例数据
            </button>
          </div>
        )}

        <div className="rc-grid">
          <section className="rc-stage" ref={stageRef} aria-label="四路召回 3D 星云">
            <canvas className="rc-canvas" ref={canvasRef} />
            {mode === '3d' && (
              <div className="rc-stage-tools">
                <span className="rc-stage-hint">拖动旋转 · 滚轮缩放</span>
                <button
                  type="button"
                  className="rc-icon-btn"
                  aria-label="重置视角"
                  title="重置视角"
                  onClick={() => space3d.current?.reset?.()}
                >
                  <RotateCcw size={14} />
                </button>
              </div>
            )}
            {mode === 'flat' && (
              <div className="rc-flat">
                {items.map((it) => (
                  <article key={it.id} className="rc-card" onClick={() => setSelectedId(it.id)}>
                    <h3>{it.rank}. {it.title}</h3>
                    <div className="rc-meta">
                      <span className="rc-pill">{KIND_LABEL[it.kind] || it.kind}</span>
                      <span className="rc-rank">{it.score.toFixed(3)}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
            {mode === '3d' && items.map((it) => (
              <button
                key={it.id}
                type="button"
                className="rc-star"
                data-selected={it.id === selected?.id ? '1' : '0'}
                ref={(el) => { if (el) labelsRef.current.set(it.id, el); else labelsRef.current.delete(it.id); }}
                onClick={() => setSelectedId(it.id)}
                title={it.title}
              >
                <span className="rc-star-label">{it.title}</span>
              </button>
            ))}
          </section>

          <aside>
            <div className="rc-card">
              <h3>{selected ? selected.title : '暂无结果'}</h3>
              {selected && (
                <>
                  <div className="rc-meta">
                    <span className="rc-pill">{KIND_LABEL[selected.kind] || selected.kind}</span>
                    {selected.project && <span className="rc-pill">{selected.project}</span>}
                    {previewMode && <span className="rc-pill rc-badge-preview">示例数据</span>}
                    <span className="rc-rank">总分 {selected.score.toFixed(3)}</span>
                  </div>
                  <div className="rc-arms">
                    {ARM_ROWS.map(([key, label, color]) => {
                      const v = selected.arms?.[key] ?? 0;
                      return (
                        <div className="rc-arm" key={key}>
                          <span>{label}</span>
                          <span className="rc-bar"><i style={{ width: `${Math.round(v * 100)}%`, background: color }} /></span>
                          <span className="rc-rank">{v.toFixed(2)}</span>
                        </div>
                      );
                    })}
                  </div>
                  {selected.arms?.matched?.length > 0 && (
                    <p className="rc-tip">命中词元：{selected.arms.matched.join(' / ')}</p>
                  )}
                  {selected.arms?.hop && (
                    <p className="rc-tip">来自图扩散第 {selected.arms.hop} 跳</p>
                  )}
                </>
              )}
            </div>

            {trace && (
              <div className="rc-trace">
                语料 <b>{trace.counts.corpus}</b> 条 · 词法候选 <b>{trace.counts.lexical}</b> ·
                激活 <b>{trace.counts.activation}</b> · 图扩散 <b>{trace.counts.graph}</b> ·
                画像 <b>{trace.counts.profile}</b><br />
                融合权重 词法 <b>{trace.weights.lexical}</b> · 激活 <b>{trace.weights.activation}</b> ·
                时效 <b>{trace.weights.recency}</b>　耗时 <b>{trace.ms}ms</b>
                {trace.cleaned && <><br />查询清洗为「<b>{trace.cleaned}</b>」</>}
                {trace.counts.droppedByMmr > 0 && <><br />MMR 去掉重复 <b>{trace.counts.droppedByMrr ?? trace.counts.droppedByMmr}</b> 条</>}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
