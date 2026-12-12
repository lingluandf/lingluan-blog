import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUpRight, ChevronRight, Search, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import GalaxyMap, { useGalaxyLayout } from './GalaxyMap';
import './neural.css';

const dateLabel = date => date.replaceAll('-', '.');
const searchKey = text => text.toLowerCase().replace(/\s+/gu, '');
const empty = [];

const SAMPLE_ATLAS_ENTRIES = [
  {
    id: 'blog-notes-agent',
    project: '个人博客',
    date: '2026-09-16',
    title: '让 Agent 帮着自学的几个习惯',
    summary: '背景写清楚，任务拆小，盯住每一步工具输出，最后对一遍结果；也记下 AI 帮不上忙的地方。',
    topics: ['Agent', '笔记'],
    href: '/#/notes',
  },
  {
    id: 'blog-notes-pc',
    project: '个人博客',
    date: '2026-09-28',
    title: '把一台旧电脑重新装好的晚上',
    summary: '从拆机清灰到重装系统，记一下这台老机器是怎么救回来的。',
    topics: ['装机排障', '笔记'],
    href: '/#/notes',
  },
  {
    id: 'blog-gallery',
    project: '个人博客',
    date: '2026-10-21',
    title: '摄影集放上 13 张猫和街景',
    summary: '挑了 13 张调好色的照片，分「猫」和「街景」两组放上摄影页。',
    topics: ['摄影', '个人博客'],
    href: '/#/gallery',
  },
  {
    id: 'blog-paper',
    project: '个人博客',
    date: '2026-11-04',
    title: 'Agent 自学笔记单独成页',
    summary: '把平时用 Agent 的习惯拆成先说清楚要什么、拆开一步步跑、拿结果去对账三部分。',
    topics: ['Agent', '个人博客'],
    href: '/#/paper',
  },
  {
    id: 'blog-neural',
    project: '个人博客',
    date: '2026-11-04',
    title: '博客加上神经元星图',
    summary: '把做过的项目、踩过的坑和记下的东西放进一个 3D 星图里。',
    topics: ['星图', '个人博客'],
    href: '/#/neural',
  },
  {
    id: 'blog-guestbook',
    project: '个人博客',
    date: '2026-11-05',
    title: '留言板支持免登录留言',
    summary: '不用登录就能直接留言，发出来后可以在后台管理。',
    topics: ['留言板', '个人博客'],
    href: '/#/guestbook',
  },
  {
    id: 'aurora-listing',
    project: 'AURORA',
    date: '2026-11-09',
    title: '项目页更新 AURORA v1.5.0',
    summary: '博客项目页同步了 AURORA v1.5.0，给正在播放的 Android 音轨挂上六段均衡。',
    topics: ['Android 音频', 'LSPosed'],
    href: '/#/projects',
  },
  {
    id: 'aurora-endpoint',
    project: 'AURORA',
    date: '2026-11-12',
    title: 'AURORA 空间音频末端挂载',
    summary: '按播放会话实时挂六段均衡，开着空间音频也能在音轨末端生效，关掉就恢复原样。',
    topics: ['Android 音频', 'LSPosed'],
    href: '/#/projects',
  },
  {
    id: 'chaoxing-sync',
    project: '超星学习通插件',
    date: '2026-11-20',
    title: '题库增量拉取与考试兜底',
    summary: '共享题库改成增量拉取，考试模式加上了超时重试和中断恢复。',
    topics: ['Windows 客户端', '共享题库'],
    href: 'https://chaoxingxxt.lingluandf.online/',
  },
  {
    id: 'chaoxing-392',
    project: '超星学习通插件',
    date: '2026-11-26',
    title: '超星 AI 桌面客户端 3.9.2',
    summary: '超星 AI 官网提供 Windows 3.9.2 安装包，支持自动播课、AI 答题和共享题库。',
    topics: ['Windows 客户端', '共享题库'],
    href: 'https://chaoxingxxt.lingluandf.online/',
  },
];

export default function NeuralPage() {
  const [entries, setEntries] = useState(empty);
  const [localPreview, setLocalPreview] = useState(false);
  const [status, setStatus] = useState('loading');
  const [request, setRequest] = useState(0);
  const [project, setProject] = useState('');
  const [search, setSearch] = useState('');
  const [cutoff, setCutoff] = useState('');
  const [selection, setSelection] = useState(null);
  const detailRef = useRef(null);
  const triggerRef = useRef(null);
  const { points, projectColors } = useGalaxyLayout(entries);

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    fetch('/neural-api/atlas', { signal: controller.signal, cache: 'no-store' })
      .then(response => {
        if (!response.ok) throw new Error('星图读取失败');
        return response.json();
      })
      .then(data => {
        if (!Array.isArray(data.entries)) throw new Error('星图记录格式有误');
        setEntries(data.entries);
        setLocalPreview(data.localPreview === true);
        setStatus('ready');
      })
      .catch(error => {
        if (error.name !== 'AbortError') setStatus('error');
      });
    return () => controller.abort();
  }, [request]);

  const dates = useMemo(() => [...new Set(entries.map(entry => entry.date))].sort(), [entries]);
  const latestIndex = dates.length - 1;
  const dateIndex = cutoff ? Math.max(0, dates.indexOf(cutoff)) : latestIndex;
  const needleDate = dates[dateIndex];
  const query = useMemo(() => searchKey(search), [search]);
  const visible = useMemo(() => entries.filter(entry => (!project || entry.project === project) &&
    (!needleDate || entry.date <= needleDate) &&
    (!query || [entry.title, entry.summary, entry.project, ...entry.topics].some(text => searchKey(text).includes(query)))),
    [entries, project, needleDate, query]);
  const selected = useMemo(() => visible.find(entry => entry.id === selection) || null, [visible, selection]);
  const related = useMemo(() => (selected ? visible.flatMap(entry => {
    if (entry.id === selected.id || entry.project !== selected.project) return [];
    const topics = selected.topics.filter(topic => entry.topics.includes(topic));
    return topics.length ? [{ entry, topics }] : [];
  }) : empty), [selected, visible]);

  useEffect(() => {
    if (!selection || !detailRef.current) return;
    detailRef.current.focus({ preventScroll: true });
    const rect = detailRef.current.getBoundingClientRect();
    if (rect.top < 72 || rect.bottom > window.innerHeight - 16) {
      detailRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selection]);

  function selectEntry(id, trigger) {
    triggerRef.current = trigger;
    setSelection(id);
  }

  function closeDetail() {
    setSelection(null);
    if (triggerRef.current?.isConnected) triggerRef.current.focus();
  }

  function resetFilters() {
    setProject('');
    setSearch('');
    setCutoff('');
    setSelection(null);
  }

  function loadSamplePreview() {
    setEntries(SAMPLE_ATLAS_ENTRIES);
    setLocalPreview(true);
    resetFilters();
    setStatus('ready');
  }

  function retryLiveAtlas() {
    setLocalPreview(false);
    setSelection(null);
    setRequest(value => value + 1);
  }

  return (
    <article className="atlas-page" onKeyDown={event => { if (event.key === 'Escape' && selected) closeDetail(); }}>
      <div className="atlas-shell">
        <header className="atlas-header">
          <div>
            <h1>神经元星图</h1>
            <p>{localPreview ? '离线示例数据，仅作 3D 效果预览。' : '按项目和时间记录做过的东西，点亮星点可以打开详情。'}</p>
          </div>
          <button type="button" className="atlas-jump" onClick={() => {
            document.getElementById('atlas-directory')?.scrollIntoView({ block: 'start' });
            document.getElementById('atlas-search')?.focus({ preventScroll: true });
          }}>查找记录 <ArrowDown size={16} /></button>
        </header>
        <div className="atlas-workspace">
          <section className="atlas-observatory" aria-label="星图与时间轴">
            <div className="atlas-toolbar">
              <label htmlFor="atlas-project">项目</label>
              <select id="atlas-project" value={project} onChange={event => {
                setProject(event.target.value);
                setSelection(null);
              }}>
                <option value="">所有项目</option>
                {[...projectColors.keys()].map(name => <option key={name}>{name}</option>)}
              </select>
              {status === 'ready' && <span className="atlas-counter" aria-live="polite">{visible.length} 条记录</span>}
            </div>
            {localPreview && status === 'ready' && (
              <div className="atlas-preview-banner" role="status">
                <span>本地示例（非线上实时数据）</span>
                <button type="button" onClick={retryLiveAtlas}>重试接口</button>
              </div>
            )}
            <GalaxyMap entries={visible} points={points} selected={selected} related={related} onSelect={selectEntry}>
              {status === 'ready' && entries.length > 0 && <div className="atlas-legend">
                {[...projectColors].filter(([name]) => visible.some(entry => entry.project === name)).map(([name, color]) => (
                  <span key={name}><i style={{ '--star': color }} />{name}</span>
                ))}
              </div>}
              {status === 'loading' && <p className="atlas-map-notice" role="status">正在加载星图…</p>}
              {status === 'error' && <div className="atlas-map-notice" role="alert">
                <p>星图接口暂不可用</p>
                <div className="atlas-notice-actions">
                  <button type="button" onClick={retryLiveAtlas}>重试</button>
                  <button type="button" className="atlas-preview-btn" onClick={loadSamplePreview}>看本地示例</button>
                </div>
              </div>}
              {status === 'ready' && !visible.length && (
                <div className="atlas-map-notice">
                  <p>{entries.length ? '当前筛选下没有记录' : '暂时还没有公开记录'}</p>
                  {entries.length > 0 && <button type="button" onClick={resetFilters}>清空筛选</button>}
                </div>
              )}
            </GalaxyMap>
            {status === 'ready' && needleDate && (
              <div className="atlas-timeline">
                <div className="atlas-timeline-head">
                  <label htmlFor="atlas-date">截至 <strong>{dateLabel(needleDate)}</strong></label>
                  {dateIndex !== latestIndex && <button type="button" onClick={() => { setCutoff(''); setSelection(null); }}>回到最新</button>}
                </div>
                <input id="atlas-date" type="range" min="0" max={latestIndex} value={dateIndex} disabled={!latestIndex}
                  aria-valuetext={needleDate} onChange={event => {
                    setCutoff(dates[Number(event.target.value)]);
                    setSelection(null);
                  }} />
                {latestIndex > 0 && <div className="atlas-timeline-dates"><time dateTime={dates[0]}>{dateLabel(dates[0])}</time><time dateTime={dates[latestIndex]}>{dateLabel(dates[latestIndex])}</time></div>}
              </div>
            )}
          </section>

          <section className="atlas-directory" id="atlas-directory" aria-labelledby="atlas-directory-title">
            <h2 id="atlas-directory-title">项目记录</h2>
            <label className="atlas-search">
              <Search size={17} aria-hidden="true" />
              <input id="atlas-search" type="search" value={search} placeholder="搜索标题、摘要或主题" aria-label="搜索记录"
                onChange={event => { setSearch(event.target.value); setSelection(null); }} />
            </label>
            {selected && (
              <section className="atlas-detail" tabIndex="-1" ref={detailRef} aria-labelledby="atlas-record-title">
                <button type="button" className="atlas-close" aria-label="关闭详情" onClick={closeDetail}><X size={18} /></button>
                <div className="atlas-record-meta"><time dateTime={selected.date}>{dateLabel(selected.date)}</time> <span>{selected.project}</span></div>
                <h3 id="atlas-record-title">{selected.title}</h3>
                <p>{selected.summary}</p>
                {selected.topics.length > 0 && <ul className="atlas-topics" aria-label="主题">{selected.topics.map(topic => <li key={topic}>{topic}</li>)}</ul>}
                {selected.href?.startsWith('/#/') && <Link to={selected.href.slice(2)} className="atlas-source">查看出处 <ArrowUpRight size={15} /></Link>}
                {selected.href?.startsWith('https://') && <a href={selected.href} target="_blank" rel="noreferrer" className="atlas-source">查看项目官网 <ArrowUpRight size={15} /></a>}
                {related.length > 0 && <div className="atlas-related">
                  <h4>相关记录</h4>
                  {related.map(({ entry, topics }) => (
                    <button key={entry.id} type="button" onClick={() => setSelection(entry.id)}>
                      {entry.title}<small>共同主题 · {topics.join('、')}</small>
                    </button>
                  ))}
                </div>}
              </section>
            )}
            {visible.length > 0 ? (
              <ul className="atlas-records">
                {visible.map(entry => (
                  <li key={entry.id}>
                    <button type="button" aria-pressed={entry.id === selection} onClick={event => selectEntry(entry.id, event.currentTarget)}>
                      <i className="atlas-record-dot" style={{ '--star': points.get(entry.id).color }} />
                      <span className="atlas-record-text">
                        <span className="atlas-record-meta"><time dateTime={entry.date}>{dateLabel(entry.date)}</time> {entry.project}</span>
                        <strong>{entry.title}</strong>
                      </span>
                      <ChevronRight size={17} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : status === 'ready' && <p className="atlas-directory-empty">{entries.length ? '换个项目、时间或关键词试试' : '公开记录会显示在这里'}</p>}
          </section>
        </div>
      </div>
    </article>
  );
}
