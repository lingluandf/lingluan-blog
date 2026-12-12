import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { createGalaxySpace } from './GalaxySpace';

const colors = ['#9DC1FF', '#E8EDF7', '#6FA8FF', '#7CC9F2', '#A8D8EA'];

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function paintGalaxy(canvas, width, height) {
  const density = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(density, density);
  ctx.fillStyle = '#05070F';
  ctx.fillRect(0, 0, width, height);
  const rng = randomSequence(20261126);

  const cloud = (x, y, radius, center, edge) => {
    const fill = ctx.createRadialGradient(x, y, 0, x, y, radius);
    fill.addColorStop(0, center);
    fill.addColorStop(1, edge);
    ctx.fillStyle = fill;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  };
  cloud(width * .44, height * .48, width * .65, 'rgba(17, 24, 39, 0.85)', 'rgba(5, 7, 15, 0)');
  cloud(width * .82, height * .20, width * .43, 'rgba(111, 168, 255, 0.14)', 'rgba(5, 7, 15, 0)');

  for (let index = 0; index < 560; index += 1) {
    const x = rng() * width;
    const y = rng() * height;
    const light = rng();
    ctx.fillStyle = `rgba(232,237,247,${.10 + light * .38})`;
    const size = light > .96 ? 1.55 : .55;
    ctx.fillRect(x, y, size, size);
  }

  ctx.save();
  ctx.translate(width * .50, height * .50);
  ctx.rotate(-.42);
  ctx.scale(1, .64);
  const scale = Math.min(width * .52, height * .76);
  const arms = ['157,193,255', '111,168,255', '124,201,242'];
  const near = (value, spread) => (value + rng() + rng() - 1.5) * spread;

  for (let index = 0; index < 410; index += 1) {
    const distance = .10 + rng() ** .85 * .98;
    const arm = index % 3;
    const angle = arm * Math.PI * 2 / 3 + distance * 4.6 + near(rng(), .46);
    const radius = distance * scale;
    const color = distance < .26 ? '232,237,247' : arms[arm];
    cloud(Math.cos(angle) * radius, Math.sin(angle) * radius, scale * (.029 + rng() * .09),
      `rgba(${color},${(1.1 - distance) * .071})`, `rgba(${color},0)`);
  }

  cloud(0, 0, scale * .27, 'rgba(157, 193, 255, 0.42)', 'rgba(157, 193, 255, 0)');
  cloud(0, 0, scale * .12, 'rgba(232, 237, 247, 0.62)', 'rgba(232, 237, 247, 0)');

  for (let index = 0; index < 6100; index += 1) {
    const distance = rng() ** 1.16 * 1.16;
    const arm = index % 3;
    const angle = arm * Math.PI * 2 / 3 + distance * 4.6 + near(rng(), .4 + distance * .7);
    const radius = distance * scale + near(rng(), scale * .10);
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    const light = rng();
    const color = distance < .24 ? '232,237,247' : arms[arm];
    const size = light ** 5 * 1.4 + .38;
    ctx.fillStyle = `rgba(${color},${(.09 + light ** 2 * .6) * (1 - distance * .42)})`;
    ctx.fillRect(x, y, size, size);
  }
  ctx.restore();
}

function layout(entries) {
  const projects = [...new Set(entries.map(entry => entry.project))].sort();
  const points = new Map();
  const compact = entries.length <= 15;
  projects.forEach((project, projectIndex) => {
    const angle = projectIndex * 2.4 - .6;
    const spread = projects.length === 1 ? 0 : Math.min(.35, (compact ? .27 : .2) + projectIndex * (compact ? .024 : .018));
    const centerX = .5 + Math.cos(angle) * spread;
    const centerY = .49 + Math.sin(angle) * spread * .77;
    const group = entries.filter(entry => entry.project === project).sort((a, b) => a.id.localeCompare(b.id));
    group.forEach((entry, index) => {
        let radius = 0;
        if (group.length > 1) {
          if (compact) {
            radius = group.length > 8
              ? .26 * Math.sqrt((index + .65) / (group.length - .35))
              : Math.min(.26, Math.sqrt(index + .85) * .112);
          } else {
            radius = group.length > 8 ? .24 * Math.sqrt(index / (group.length - 1)) : Math.min(.22, Math.sqrt(index) * .087);
          }
        }
        points.set(entry.id, {
          x: centerX + Math.cos(index * 2.4 + angle) * radius,
          y: centerY + Math.sin(index * 2.4 + angle) * radius,
          color: colors[projectIndex % colors.length],
        });
      });
  });
  return { points, projectColors: new Map(projects.map((project, index) => [project, colors[index % colors.length]])) };
}

export function useGalaxyLayout(entries) {
  return useMemo(() => layout(entries), [entries]);
}

export default function GalaxyMap({ entries, points, selected, related, onSelect, children }) {
  const spaceRef = useRef(null);
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const flatRef = useRef(null);
  const stars = useRef(new Map());
  const projCache = useRef(new Map());
  const entriesRef = useRef(entries);
  const modeRef = useRef('loading');
  const hoveredIdRef = useRef(null);
  const hoverRafRef = useRef(0);
  const [mode, setMode] = useState('loading');
  const [flatHoveredId, setFlatHoveredId] = useState(null);

  entriesRef.current = entries;
  modeRef.current = mode;

  const computeHoverPair = (id, list) => {
    const hovered = id ? list.find(entry => entry.id === id) || null : null;
    if (!hovered) return { hoveredEntry: null, hoveredRelated: [] };
    const rel = list.flatMap(entry => {
      if (entry.id === hovered.id || entry.project !== hovered.project) return [];
      const topics = hovered.topics.filter(topic => entry.topics.includes(topic));
      return topics.length ? [{ entry, topics }] : [];
    });
    return { hoveredEntry: hovered, hoveredRelated: rel };
  };

  const scheduleHoverSync = (nextId) => {
    if (stageRef.current?.dataset.dragging === 'true') return;
    if (hoveredIdRef.current === nextId) return;
    hoveredIdRef.current = nextId;
    if (modeRef.current === 'flat') {
      setFlatHoveredId(nextId);
      return;
    }
    if (hoverRafRef.current) cancelAnimationFrame(hoverRafRef.current);
    hoverRafRef.current = requestAnimationFrame(() => {
      hoverRafRef.current = 0;
      if (modeRef.current !== '3d') return;
      const { hoveredEntry, hoveredRelated } = computeHoverPair(hoveredIdRef.current, entriesRef.current);
      spaceRef.current?.setHover?.(hoveredEntry, hoveredRelated);
    });
  };

  const { hoveredEntry: flatHoveredEntry, hoveredRelated: flatHoveredRelated } = useMemo(() => {
    if (mode !== 'flat') return { hoveredEntry: null, hoveredRelated: [] };
    return computeHoverPair(flatHoveredId, entries);
  }, [entries, flatHoveredId, mode]);

  useEffect(() => {
    projCache.current.clear();
  }, [entries, mode]);

  useEffect(() => {
    let space;
    try {
      space = createGalaxySpace(canvasRef.current, stageRef.current, (id, x, y, depth, visible, stageWidth, stageHeight) => {
        const star = stars.current.get(id);
        if (!star) return;
        const qx = Math.round(x * 10) / 10;
        const qy = Math.round(y * 10) / 10;
        const stageW = stageWidth || stageRef.current?.clientWidth || 0;
        const stageH = stageHeight || stageRef.current?.clientHeight || 0;
        const edges = [];
        if (stageH && y > stageH - 110) edges.push('bottom');
        if (stageW) {
          if (x < 95) edges.push('left');
          else if (x > stageW - 95) edges.push('right');
        }
        const edge = edges.join(' ');
        const prev = projCache.current.get(id);
        if (prev && prev.qx === qx && prev.qy === qy && prev.visible === visible && prev.edge === edge) {
          return;
        }
        if (!prev || prev.visible !== visible) {
          star.style.visibility = visible ? 'visible' : 'hidden';
        }
        if (!prev || prev.qx !== qx || prev.qy !== qy) {
          star.style.transform = `translate3d(${qx.toFixed(1)}px, ${qy.toFixed(1)}px, 0) translate(-50%, -50%)`;
        }
        if (!prev || prev.edge !== edge) {
          if (edge) star.dataset.edge = edge;
          else delete star.dataset.edge;
        }
        if (prev) {
          prev.qx = qx;
          prev.qy = qy;
          prev.visible = visible;
          prev.edge = edge;
        } else {
          projCache.current.set(id, { qx, qy, visible, edge });
        }
      });
    } catch {
      space = null;
    }
    spaceRef.current = space;
    setMode(space ? '3d' : 'flat');
    return () => {
      if (hoverRafRef.current) cancelAnimationFrame(hoverRafRef.current);
      space?.dispose();
    };
  }, []);

  useEffect(() => {
    if (mode !== '3d') return;
    spaceRef.current?.sync(entries, points, selected, related);
    if (hoveredIdRef.current && !entries.some(entry => entry.id === hoveredIdRef.current)) {
      hoveredIdRef.current = null;
      spaceRef.current?.setHover?.(null, []);
    }
  }, [entries, points, selected, related, mode]);

  useEffect(() => {
    if (mode !== 'flat') return undefined;
    const canvas = flatRef.current;
    const updateFlatEdges = (width, height) => {
      for (const entry of entries) {
        const star = stars.current.get(entry.id);
        const point = points.get(entry.id);
        if (!star || !point) continue;
        const x = point.x * width;
        const y = point.y * height;
        const edges = [];
        if (height && y > height - 110) edges.push('bottom');
        if (width) {
          if (x < 95) edges.push('left');
          else if (x > width - 95) edges.push('right');
        }
        if (edges.length) star.dataset.edge = edges.join(' ');
        else delete star.dataset.edge;
      }
    };
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) {
        paintGalaxy(canvas, width, height);
        updateFlatEdges(width, height);
      }
    });
    observer.observe(stageRef.current);
    return () => observer.disconnect();
  }, [mode, entries, points]);

  const origin = selected ? points.get(selected.id) : flatHoveredEntry && points.get(flatHoveredEntry.id);
  const flatRelated = selected ? related : flatHoveredRelated;
  return (
    <div className="atlas-map" ref={stageRef} data-renderer={mode} data-dense={entries.length > 30}>
      {mode === 'flat' ? <canvas className="atlas-sky" ref={flatRef} aria-hidden="true" /> :
        <canvas className="atlas-sky atlas-sky--3d" ref={canvasRef} aria-hidden="true" />}
      <div className="atlas-map-frame" aria-hidden="true" />
      {mode === '3d' && <div className="atlas-camera">
        <span>拖动旋转 · 滚轮缩放</span>
        <button type="button" aria-label="缩小星图" title="缩小" onClick={() => spaceRef.current?.zoom(1.2)}><Minus size={16} /></button>
        <button type="button" aria-label="放大星图" title="放大" onClick={() => spaceRef.current?.zoom(.83)}><Plus size={16} /></button>
        <button type="button" aria-label="重置视角" title="重置视角" onClick={() => spaceRef.current?.reset()}><RotateCcw size={16} /></button>
      </div>}
      {mode === 'flat' && <div className="atlas-camera"><span>当前浏览器暂不支持 3D 视图</span></div>}
      {mode === 'flat' && origin && flatRelated.map(({ entry }) => {
        const point = points.get(entry.id);
        if (!point) return null;
        const dx = point.x - origin.x;
        const dy = point.y - origin.y;
        return <div key={entry.id} className="atlas-relationship" aria-hidden="true" data-rising={dx * dy < 0} style={{
          left: `${Math.min(point.x, origin.x) * 100}%`, top: `${Math.min(point.y, origin.y) * 100}%`,
          width: `${Math.abs(dx) * 100}%`, height: `${Math.abs(dy) * 100}%`,
        }} />;
      })}
      {entries.map(entry => {
        const point = points.get(entry.id);
        if (!point) return null;
        const active = selected?.id === entry.id;
        return (
          <button key={entry.id} type="button" className="atlas-star" aria-label={entry.title} aria-pressed={active}
            ref={element => { if (element) stars.current.set(entry.id, element); else stars.current.delete(entry.id); }}
            onPointerEnter={() => scheduleHoverSync(entry.id)}
            onPointerLeave={() => { if (hoveredIdRef.current === entry.id) scheduleHoverSync(null); }}
            onFocus={() => scheduleHoverSync(entry.id)}
            onBlur={() => { if (hoveredIdRef.current === entry.id) scheduleHoverSync(null); }}
            onClick={event => onSelect(entry.id, event.currentTarget)} style={mode === 'flat' ? {
              left: `${point.x * 100}%`, top: `${point.y * 100}%`, '--star': point.color,
            } : { '--star': point.color }}>
            <span className="atlas-star-core" />
            <span className="atlas-star-name" aria-hidden="true">{entry.title}</span>
          </button>
        );
      })}
      {children}
    </div>
  );
}
