import { useEffect, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowDown, Minimize2, Pause, Play, RotateCcw } from 'lucide-react'
import siteContent from '../content/site-content.json'
import galleryContent from '../content/gallery.json'
import './wind.css'

export default function WindHero() {
  const hero = useRef(null)
  const navigate = useNavigate()

  const nodes = useMemo(() => {
    const latestNote = siteContent.notes?.[0]?.title || '笔记'
    const photoCount = Array.isArray(galleryContent) ? galleryContent.length : 13
    return [
      { label: '项目', preview: 'AURORA 和超星 AI', to: '/projects' },
      { label: '笔记', preview: latestNote, to: '/notes' },
      { label: '摄影', preview: `共 ${photoCount} 张照片`, to: '/gallery' },
      { label: '星图', preview: '做过的项目和记录', to: '/neural' },
    ]
  }, [])

  useEffect(() => {
    const element = hero.current
    if (!element) return
    let detached = false
    let unmount
    import('./main.js')
      .then(({ mountWindField }) => {
        if (!detached) {
          unmount = mountWindField(element, {
            nodes,
            onNavigate: (to) => navigate(to),
          })
        }
      })
      .catch(() => {
        if (!detached) {
          element.dataset.state = 'fallback'
          element.querySelectorAll('[data-wind-node]').forEach((el) => {
            el.tabIndex = 0
            el.removeAttribute('aria-hidden')
          })
        }
      })
    return () => {
      detached = true
      unmount?.()
    }
  }, [navigate, nodes])

  function showContents() {
    const heading = document.getElementById('work-title')
    heading?.focus({ preventScroll: true })
    heading?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }

  return (
    <section ref={hero} className="wind" data-state="loading" aria-labelledby="wind-title">
      <div className="wind-stage" aria-hidden="true" />
      <div className="wind-shade" aria-hidden="true" />

      <button
        className="wind-target"
        type="button"
        aria-label="点亮星核"
        title="点一下展开"
        disabled
      >
        <span className="wind-target-ring" aria-hidden="true" />
        <span className="wind-target-pulse" aria-hidden="true" />
        <span className="wind-core-cue">
          <i aria-hidden="true" />点一下展开
        </span>
      </button>

      <nav className="wind-nodes" aria-label="星核导航节点">
        {nodes.map((node, index) => (
          <a
            key={node.to}
            className="wind-node"
            data-wind-node={index}
            data-to={node.to}
            href={`#${node.to}`}
            tabIndex={-1}
            aria-hidden="true"
          >
            <span className="wind-node-dot" aria-hidden="true" />
            <span className="wind-node-label">{node.label}</span>
            <span className="wind-node-preview">{node.preview}</span>
          </a>
        ))}
      </nav>

      <div className="wind-intro">
        <h1 id="wind-title">凌乱的风&amp;</h1>
        <p className="wind-subtitle">18 岁 · 写软件、调声音，也拍点照片</p>
        <p className="wind-hint">晃晃鼠标 · 拖一拖 · 点中间那颗星</p>
      </div>

      <div className="wind-controls">
        <button className="wind-pill wind-replay" type="button" aria-label="重播星核展开">
          <RotateCcw size={13} aria-hidden="true" />
          <span>重播</span>
        </button>
        <button className="wind-pill wind-collapse" type="button" aria-label="收起星核节点">
          <Minimize2 size={13} aria-hidden="true" />
          <span>收起</span>
        </button>
        <button
          className="wind-motion"
          type="button"
          aria-label="暂停或恢复风场动画"
          aria-pressed="false"
          disabled
        >
          <Pause size={15} aria-hidden="true" />
          <Play size={15} aria-hidden="true" />
        </button>
      </div>

      <button className="wind-explore" type="button" onClick={showContents}>
        浏览作品 <ArrowDown size={15} aria-hidden="true" />
      </button>

      <div className="wind-divider" aria-hidden="true" />
    </section>
  )
}
