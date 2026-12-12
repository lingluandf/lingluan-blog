import '@fontsource-variable/inter'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { HashRouter, Link, NavLink, Route, Routes, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Brain,
  BriefcaseBusiness,
  ChevronRight,
  Command,
  Layers3,
  ListFilter,
  Menu,
  Moon,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import './styles/tokens.css'
import './styles/base.css'
import './styles/components.css'
import './styles/pages.css'
import { PhotoGallery } from './components/Photography'
import AmbientField from './components/AmbientField'
import WindHero from './wind/WindHero'
import siteContent from './content/site-content.json'
import galleryContent from './content/gallery.json'

const siteBase = typeof window !== 'undefined' && window.location.pathname.startsWith('/lingluan-blog')
  ? '/lingluan-blog/'
  : import.meta.env.BASE_URL
const asset = (path) => `${siteBase}${path.replace(/^\/+/, '')}`

const { about, notes, agentPaper } = siteContent

const projects = [
  { name: 'chaoxing-ai', type: 'Python · Windows 桌面端', detail: '超星学习通 Windows 客户端：自动播课、AI 答题，加上考试作答（Beta）和本地题库，开源免费。', state: '已上线', icon: BookOpen, url: 'https://chaoxingxxt.lingluandf.online/', image: 'images/projects/chaoxing-ai.png', download: { href: 'https://lingluandf.online/dl/setup-3.9.2.exe', label: '下载 Windows 版', site: 'chaoxing' } },
  { name: 'AURORA', type: 'Android · LSPosed', detail: '给 Android 音轨末端挂上六段均衡，开着空间音频也能用。不改系统文件、不重启音频服务，关掉就恢复原样。', state: 'v1.5.0', icon: Layers3, url: 'https://github.com/shisjsji/AURORA', image: 'images/projects/aurora-pro-cover.jpg', download: { href: 'https://aurora.lingluandf.online/download/AURORA-1.5.0.apk', label: '下载 APK', site: 'aurora' } },
  { name: 'LumaCurve', type: 'Android · Fork', detail: '适配 HyperOS 的自动亮度工具，跟着上游维护。', state: '跟随上游', icon: Moon, url: 'https://github.com/shisjsji/LumaCurve' },
  { name: 'Agent 学习记录', type: '笔记 · 实验', detail: '平时和各类 Agent 一起写代码、查 bug 攒下来的做法。', state: '更新中', icon: Sparkles, to: '/paper' },
]

const gallery = galleryContent.map((item) => ({
  ...item,
  src: asset(`images/gallery/${item.file}`),
  thumbSrc: asset(`images/gallery/${item.thumb || item.file}`),
}))

const NeuralPage = lazy(() => import('./neural/NeuralPage'))
const RecallPage = lazy(() => import('./neural/RecallPage'))

const scrollMemory = new Map()

// 神经元页是全屏控制台，不叠页脚
function SiteFooter() {
  const { pathname } = useLocation()
  return pathname === '/neural' ? null : <Footer />
}

function Reveal({ children, className = '' }) {
  return <div className={`reveal ${className}`}>{children}</div>
}

function useRevealObserver(ref, watchKey) {
  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return undefined
    const targets = [...root.querySelectorAll('.reveal-item:not(.is-revealed)')]
    if (!targets.length) return undefined

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion || typeof IntersectionObserver !== 'function') {
      targets.forEach((el) => {
        el.classList.remove('is-reveal-pending')
        el.classList.add('is-revealed')
      })
      return undefined
    }

    const thresholdY = window.innerHeight * 0.96
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top <= window.innerHeight * 1.05) {
            entry.target.classList.remove('is-reveal-pending')
            entry.target.classList.add('is-revealed')
            observer.unobserve(entry.target)
          }
        }
      },
      { threshold: 0, rootMargin: '0px 0px 100px 0px' }
    )

    for (const el of targets) {
      if (el.getBoundingClientRect().top <= thresholdY) {
        el.classList.remove('is-reveal-pending')
        el.classList.add('is-revealed')
      } else {
        el.classList.add('is-reveal-pending')
        observer.observe(el)
      }
    }

    return () => observer.disconnect()
  }, [ref, watchKey])
}

function ScrollReveal({ children, className = '', watchKey = '' }) {
  const ref = useRef(null)
  useRevealObserver(ref, watchKey)
  return <div ref={ref} className={className}>{children}</div>
}

function useRouteTransitionNavigate() {
  const navigate = useNavigate()
  const { pathname } = useLocation()

  return (to) => (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      to === pathname
    ) {
      return
    }
    const canVT =
      typeof document !== 'undefined' &&
      typeof document.startViewTransition === 'function' &&
      typeof flushSync === 'function' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!canVT) return

    event.preventDefault()
    document.documentElement.dataset.vt = 'route'
    let transition
    try {
      transition = document.startViewTransition(() => {
        flushSync(() => {
          navigate(to)
        })
      })
    } catch {
      delete document.documentElement.dataset.vt
      navigate(to)
      return
    }
    transition?.finished?.finally(() => {
      delete document.documentElement.dataset.vt
    })
  }
}

function App() {
  const { pathname } = useLocation()
  return (
    <div className={pathname === '/' ? 'site-shell is-home' : 'site-shell'}>
      <AmbientField pathname={pathname} />
      <ScrollToTop />
      <Header />
      <main className="main-content page-transition" key={pathname}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/notes" element={<NotesPage />} />
          <Route path="/paper" element={<PaperPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route
            path="/neural"
            element={
              <Suspense fallback={<div className="neural-fallback">正在加载星图…</div>}>
                <NeuralPage />
              </Suspense>
            }
          />
          <Route
            path="/recall"
            element={
              <Suspense fallback={<div className="neural-fallback">正在加载召回台…</div>}>
                <RecallPage />
              </Suspense>
            }
          />
          <Route path="/gallery" element={<GalleryPage />} />
          <Route path="/guestbook" element={<GuestbookPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <SiteFooter />
    </div>
  )
}

function ScrollToTop() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const activeRef = useRef({
    key: location.key,
    path: location.pathname + location.search,
    locked: false,
  })
  const prevRouteRef = useRef({
    pathname: location.pathname,
    hash: location.hash,
  })

  useLayoutEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual'
    }
    const onScroll = () => {
      const active = activeRef.current
      if (active.locked) return
      scrollMemory.set(active.key, window.scrollY)
      scrollMemory.set(active.path, window.scrollY)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useLayoutEffect(() => {
    activeRef.current = {
      key: location.key,
      path: location.pathname + location.search,
      locked: true,
    }
    const prevRoute = prevRouteRef.current
    prevRouteRef.current = {
      pathname: location.pathname,
      hash: location.hash,
    }
    const routeKey = location.pathname + location.search
    let raf1 = 0
    let raf2 = 0

    const unlock = () => {
      activeRef.current.locked = false
    }

    if (navigationType === 'POP') {
      const saved = scrollMemory.get(location.key) ?? scrollMemory.get(routeKey) ?? 0
      window.scrollTo({ top: saved, left: 0, behavior: 'instant' })
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          window.scrollTo({ top: saved, left: 0, behavior: 'instant' })
          unlock()
        })
      })
    } else if (
      navigationType === 'REPLACE' &&
      prevRoute.pathname === location.pathname &&
      (!location.hash || prevRoute.hash === location.hash)
    ) {
      // 同路径下更新筛选或灯箱查询参数时保持当前滚动位置
      unlock()
    } else {
      const hashId = location.hash ? location.hash.slice(1) : ''
      const hashTarget = hashId ? document.getElementById(hashId) : null
      if (hashTarget) {
        if (prevRoute.pathname !== location.pathname) {
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
          hashTarget.scrollIntoView({ behavior: 'instant', block: 'nearest' })
        } else {
          hashTarget.scrollIntoView({ behavior: 'instant' })
        }
        scrollMemory.set(location.key, window.scrollY)
        scrollMemory.set(routeKey, window.scrollY)
        raf1 = requestAnimationFrame(unlock)
      } else {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
        scrollMemory.set(location.key, 0)
        scrollMemory.set(routeKey, 0)
        raf1 = requestAnimationFrame(unlock)
      }
    }

    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
    }
  }, [location.key, location.pathname, location.search, location.hash, navigationType])

  return null
}

function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  const transitionNav = useRouteTransitionNavigate()
  useEffect(() => setMenuOpen(false), [location.pathname])
  const nav = [
    { to: '/projects', label: '项目', icon: BriefcaseBusiness },
    { to: '/notes', label: '笔记', icon: BookOpen },
    { to: '/gallery', label: '摄影', icon: Layers3 },
    { to: '/neural', label: '星图', icon: Brain },
  ]
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link
          to="/"
          className="brand"
          aria-label="凌乱的风，回到首页"
          onClick={(event) => {
            setMenuOpen(false)
            transitionNav('/')(event)
          }}
        >
          <span className="stellar-mark" aria-hidden="true">&amp;</span>
          <span>凌乱的风</span>
        </Link>
        <nav className="desktop-nav" aria-label="主导航">
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={transitionNav(to)}
              className={({ isActive }) => isActive || (to === '/notes' && location.pathname === '/paper') ? 'nav-link active' : 'nav-link'}
            >
              <Icon size={15} strokeWidth={1.8} />{label}
            </NavLink>
          ))}
        </nav>
        <div className="topbar-actions">
          <Link className="header-about" to="/about" onClick={transitionNav('/about')}>关于</Link>
          <button className="icon-button menu-button" onClick={() => setMenuOpen((value) => !value)} aria-label={menuOpen ? '关闭菜单' : '打开菜单'} aria-expanded={menuOpen} aria-controls={menuOpen ? 'mobile-navigation' : undefined}>
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav id="mobile-navigation" aria-label="移动端主导航" className="mobile-nav">
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={(event) => {
                setMenuOpen(false)
                transitionNav(to)(event)
              }}
              className="mobile-nav-link"
            >
              <Icon size={17} />{label}<ChevronRight size={15} />
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  )
}

function HomePage() {
  const aurora = projects.find((project) => project.name === 'AURORA')
  const chaoxing = projects.find((project) => project.name === 'chaoxing-ai')
  const curatedPhotos = ['portfolio-01.webp', 'portfolio-02.webp', 'portfolio-05.webp', 'portfolio-03.webp']
    .map((file) => gallery.find((photo) => photo.file === file))
    .filter(Boolean)
  const photos = curatedPhotos.length === 4 ? curatedPhotos : gallery.filter((photo) => photo.cover).slice(0, 4)

  return (
    <div className="personal-home">
      <WindHero />
      <ScrollReveal className="home-library page-wrap">
        <section aria-labelledby="work-title">
          <div className="library-heading reveal-item" style={{ '--stagger': 0 }}>
            <h2 id="work-title" tabIndex={-1}>在做</h2>
            <Link to="/projects" className="home-link">全部项目 <ArrowUpRight size={16} /></Link>
          </div>
          <div className="library-projects">
            <FeaturedProject project={aurora} title="AURORA" description="给 Android 音轨末端加六段均衡，开着空间音频也能直接用。" linkLabel="GitHub 仓库" stagger={0} />
            <FeaturedProject project={chaoxing} title="超星 AI" description="超星学习通 Windows 客户端，支持自动播课、AI 答题和共享题库。" linkLabel="访问项目站" stagger={1} />
          </div>
        </section>

        <div className="library-columns">
          <section className="library-col-notes reveal-item" style={{ '--stagger': 0 }} aria-labelledby="writing-title">
            <div className="library-heading">
              <h2 id="writing-title">笔记</h2>
              <Link to="/notes" className="home-link">全部笔记 <ArrowUpRight size={16} /></Link>
            </div>
            <div className="library-notes-list">
              {notes.map((note) => (
                <Link to={note.title === agentPaper.title ? '/paper' : '/notes#note-pc'} className="library-row" key={note.title}>
                  <div className="library-row-copy">
                    <div className="library-row-meta mono">
                      <time dateTime={note.date.replaceAll('.', '-')}>{note.date}</time>
                      <span>·</span>
                      <span>{note.read}</span>
                    </div>
                    <h3>{note.title}</h3>
                    {note.excerpt ? <p>{note.excerpt}</p> : null}
                  </div>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </Link>
              ))}
            </div>
          </section>
          <section className="library-col-photos reveal-item" style={{ '--stagger': 1 }} aria-labelledby="photography-title">
            <div className="library-heading">
              <h2 id="photography-title">摄影</h2>
              <Link to="/gallery" className="home-link">完整图库 <ArrowUpRight size={16} /></Link>
            </div>
            <div className="library-photos">
              {photos.map((photo) => (
                <Link key={photo.file} to={`/gallery?photo=${encodeURIComponent(photo.file)}`} aria-label={`查看摄影作品：${photo.title}`}>
                  <img src={photo.thumbSrc} alt={photo.title} width={photo.width} height={photo.height} loading="lazy" />
                </Link>
              ))}
            </div>
          </section>
        </div>

        <Link to="/neural" className="library-atlas reveal-item" style={{ '--stagger': 0 }}>
          <span className="atlas-orbit" aria-hidden="true"><Brain size={27} strokeWidth={1.25} /></span>
          <span><strong>神经元星图</strong><span>把做过的项目、踩过的坑和记下的东西连成一张星图。</span></span>
          <ArrowUpRight size={22} aria-hidden="true" />
        </Link>
      </ScrollReveal>
    </div>
  )
}

function FeaturedProject({ project, title, description, linkLabel, stagger = 0 }) {
  return (
    <article className="library-project reveal-item" style={{ '--stagger': stagger }}>
      <a className="library-project-image" data-project={project.download.site} href={project.url} target="_blank" rel="noreferrer" aria-label={`打开 ${title} 项目`}>
        <img src={asset(project.image)} alt={`${title} 界面预览`} loading="lazy" />
        <span aria-hidden="true"><ArrowUpRight size={18} /></span>
      </a>
      <div className="library-project-copy">
        <span className="library-project-meta mono">{project.type} · {project.state}</span>
        <h3><a href={project.url} target="_blank" rel="noreferrer">{title}</a></h3>
        <p>{description}</p>
        <div className="library-project-actions">
          <div className="project-dl-line"><a className="project-dl mono" href={project.download.href} data-download-badge={project.download.site}>{project.download.label}</a></div>
          <a className="home-link" href={project.url} target="_blank" rel="noreferrer">{linkLabel} <ArrowUpRight size={15} /></a>
        </div>
      </div>
    </article>
  )
}

function NoteRow({ note, index, id, plain = false, to, revealStagger }) {
  const Wrap = plain ? 'div' : Link
  const wrapProps = plain ? {} : { to: to || '/notes' }
  const revealClass = revealStagger !== undefined ? ' reveal-item' : ''
  const style = revealStagger !== undefined ? { '--stagger': revealStagger } : undefined
  return (
    <Wrap id={id} {...wrapProps} className={`${plain ? 'note-row is-plain' : 'note-row'}${revealClass}`} style={style}>
      <span className="note-bullet" aria-hidden="true" />
      <span className="note-index">{String(index + 1).padStart(2, '0')}</span>
      <div className="note-main">
        <h3>{note.title}</h3>
        <p>{note.excerpt}</p>
        <div className="note-mobile-meta mono">
          {note.category} · {note.date} · {note.read}
        </div>
      </div>
      <div className="note-detail">
        <span>{note.category}</span>
        <small>{note.date} · {note.read}</small>
      </div>
      {!plain && (
        <span className="note-action mono">
          <span>长文 · 读全文</span>
          <ArrowUpRight className="note-arrow" size={17} aria-hidden="true" />
        </span>
      )}
    </Wrap>
  )
}

function AboutPage() {
  const age = about.age ?? 18
  const works = [
    { name: 'AURORA', meta: 'Android · LSPosed', detail: '给 Android 音轨末端挂六段均衡，开着空间音频也能直接用。', href: 'https://github.com/shisjsji/AURORA', external: true },
    { name: '超星 AI', meta: 'Python · Windows', detail: '超星学习通 Windows 客户端，支持自动播课、AI 答题和本地题库。', href: 'https://chaoxingxxt.lingluandf.online/', external: true },
    { name: 'LumaCurve', meta: 'Android · Fork', detail: '适配 HyperOS 的自动亮度工具，跟着上游同步。', href: 'https://github.com/shisjsji/LumaCurve', external: true },
    { name: '笔记', meta: '装机 · Agent', detail: '装机排障和用 AI 工具时顺手记的笔记。', to: '/notes' },
    { name: '摄影', meta: '图库', detail: `共 ${gallery.length} 张照片，拍的主要是猫、街景和风景。`, to: '/gallery' },
    { name: '星图', meta: '3D 节点', detail: '按项目和时间串起来的项目记忆星图。', to: '/neural' },
  ]
  const links = [
    { name: '访客留言', meta: '免登录', detail: '不用登录，随便留句话，或者看看别人写了什么。', to: '/guestbook' },
    { name: 'GitHub', meta: '@shisjsji', detail: '放代码和提 issue 的地方。', href: 'https://github.com/shisjsji', external: true },
  ]

  const renderRow = (item, idx) => {
    const content = (
      <>
        <div className="about-row-main">
          <strong>{item.name}</strong>
          <p>{item.detail}</p>
        </div>
        <span className="about-row-aside">
          <span className="about-row-meta mono">{item.meta}</span>
          <ArrowUpRight size={16} aria-hidden="true" />
        </span>
      </>
    )
    if (item.external) {
      return (
        <a key={item.name} className="about-row reveal-item" style={{ '--stagger': Math.min(idx, 6) }} href={item.href} target="_blank" rel="noreferrer">
          {content}
        </a>
      )
    }
    return (
      <Link key={item.name} className="about-row reveal-item" style={{ '--stagger': Math.min(idx, 6) }} to={item.to}>
        {content}
      </Link>
    )
  }

  return (
    <div className="page-wrap inner-page about-page">
      <PageIntro
        kicker="关于"
        title="凌乱的风&amp;"
        intro={`${age} 岁。平时写写软件和脚本，调调手机音效，也拿相机拍点猫和街景。`}
      />
      <ScrollReveal className="about-sections">
        <section className="about-section" aria-labelledby="about-works-title">
          <div className="about-section-head">
            <h2 id="about-works-title">做过的东西</h2>
          </div>
          <div className="about-list">{works.map(renderRow)}</div>
        </section>
        <section className="about-section" aria-labelledby="about-links-title">
          <div className="about-section-head">
            <h2 id="about-links-title">找我</h2>
          </div>
          <div className="about-list">{links.map(renderRow)}</div>
        </section>
      </ScrollReveal>
    </div>
  )
}

function PageIntro({ kicker, title, intro }) {
  return <Reveal className="page-intro">{kicker ? <span className="section-kicker">{kicker}</span> : null}<h1>{title}</h1><p>{intro}</p></Reveal>
}

function NotesPage() {
  const [params, setParams] = useSearchParams()
  const categories = ['全部', '装机排障', 'Agent']
  const linkedQuery = params.get('q') ?? ''
  const rawCategory = params.get('cat') ?? '全部'
  const active = categories.includes(rawCategory) ? rawCategory : '全部'
  const [query, setQuery] = useState(linkedQuery)
  const searchInputRef = useRef(null)
  const shortcutHint = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent) ? '⌘K' : 'Ctrl K'

  useEffect(() => setQuery(linkedQuery), [linkedQuery])

  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInputRef.current?.focus()
        searchInputRef.current?.select()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const updateQuery = (nextValue) => {
    setQuery(nextValue)
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (nextValue) next.set('q', nextValue)
      else next.delete('q')
      return next
    }, { replace: true })
  }

  const selectCategory = (category) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (category && category !== '全部') next.set('cat', category)
      else next.delete('cat')
      return next
    }, { replace: true })
  }

  const filtered = useMemo(
    () => notes.filter((note) => (active === '全部' || note.category === active) && `${note.title}${note.excerpt}`.toLowerCase().includes(query.toLowerCase())),
    [active, query]
  )

  const groupedByYear = useMemo(() => {
    const groups = new Map()
    filtered.forEach((note, index) => {
      const year = String(note.date || '').split('.')[0] || '其他'
      if (!groups.has(year)) groups.set(year, [])
      groups.get(year).push({ note, index })
    })
    return [...groups.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [filtered])

  return (
    <div className="page-wrap inner-page">
      <PageIntro title="笔记" intro="平时踩过的坑和记下来的过程，留着以后自己翻。" />
      <section className="notes-toolbar">
        <div className="filter-tabs">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              className={active === category ? 'filter-tab active' : 'filter-tab'}
              onClick={() => selectCategory(category)}
            >
              {category}
            </button>
          ))}
        </div>
        <label className="search-field">
          <Search size={16} aria-hidden="true" />
          <input
            ref={searchInputRef}
            value={query}
            onChange={(event) => updateQuery(event.target.value)}
            placeholder="搜索笔记"
            aria-label="搜索笔记"
          />
          <kbd className="search-kbd mono" aria-hidden="true">{shortcutHint}</kbd>
        </label>
      </section>
      <ScrollReveal className="notes-page-list" watchKey={`${active}|${query}`}>
        {filtered.length ? (
          groupedByYear.map(([year, items]) => (
            <div className="notes-year-group" key={year}>
              <h2 className="notes-year mono">{year}</h2>
              <div className="notes-year-rows">
                {items.map(({ note, index }) => (
                  <NoteRow
                    key={note.title}
                    note={note}
                    index={index}
                    id={note.title === agentPaper.title ? 'note-agent' : note.title === '把一台旧电脑重新装好的晚上' ? 'note-pc' : undefined}
                    to={note.title === agentPaper.title ? '/paper' : undefined}
                    plain={note.title !== agentPaper.title}
                    revealStagger={Math.min(index, 8)}
                  />
                ))}
              </div>
            </div>
          ))
        ) : (
          <div className="empty-state">
            <ListFilter size={20} />
            <p>没搜到相关笔记</p>
          </div>
        )}
      </ScrollReveal>
      <div className="notes-footnote"><Command size={15} />共 {notes.length} 篇 <span>·</span> 更新于 2026.09</div>
    </div>
  )
}

function PaperPage() {
  const [activeSection, setActiveSection] = useState(0)

  useEffect(() => {
    if (typeof IntersectionObserver !== 'function') return undefined
    const elements = agentPaper.sections
      .map((_, index) => document.getElementById(`paper-sec-${index}`))
      .filter(Boolean)
    if (!elements.length) return undefined

    const visibleIndices = new Set()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const idx = Number(entry.target.id.replace('paper-sec-', ''))
          if (Number.isNaN(idx)) continue
          if (entry.isIntersecting) visibleIndices.add(idx)
          else visibleIndices.delete(idx)
        }
        if (visibleIndices.size > 0) {
          setActiveSection(Math.min(...visibleIndices))
        }
      },
      { rootMargin: '-18% 0px -55% 0px', threshold: [0, 0.25, 0.5, 1] }
    )

    elements.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])

  const scrollToSection = (index) => {
    setActiveSection(index)
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    document.getElementById(`paper-sec-${index}`)?.scrollIntoView({ behavior, block: 'start' })
  }

  return (
    <div className="page-wrap inner-page paper-page">
      <Link to="/notes" className="back-link"><ArrowLeft size={16} /> 返回笔记</Link>
      <PageIntro
        kicker="长文"
        title={agentPaper.title}
        intro="用 AI 辅助写代码和自学时，自己是怎么拆任务、怎么把关的一份记录。"
      />
      <div className="paper-layout">
        <article className="paper-body">
          <p className="paper-lead">{agentPaper.lead}</p>
          {agentPaper.sections.map((section, index) => (
            <section className="paper-section" id={`paper-sec-${index}`} key={section.title}>
              <span className="paper-index mono">{String(index + 1).padStart(2, '0')}</span>
              <div>
                <h2>{section.title}</h2>
                <p>{section.body}</p>
              </div>
            </section>
          ))}
          <p className="paper-conclusion">{agentPaper.conclusion}</p>
        </article>
        <aside className="paper-toc" aria-label="章节导航">
          <span className="paper-toc-label mono">目录</span>
          {agentPaper.sections.map((section, index) => (
            <button
              key={section.title}
              type="button"
              className={activeSection === index ? 'paper-toc-link is-active' : 'paper-toc-link'}
              aria-current={activeSection === index ? 'true' : undefined}
              onClick={() => scrollToSection(index)}
            >
              <span className="mono">{String(index + 1).padStart(2, '0')}</span>
              {section.title}
            </button>
          ))}
        </aside>
      </div>
    </div>
  )
}

function ProjectsPage() {
  return (
    <div className="page-wrap inner-page">
      <PageIntro kicker="项目" title="做出来的一些东西" intro="自己平时要用到、顺手写出来的小软件和工具，代码都放在 GitHub。" />
      <ScrollReveal>
        <section className="projects-list">
          {projects.map((project, index) => {
            const rowContent = (
              <>
                <span className="project-number">{String(index + 1).padStart(2, '0')}</span>
                {project.image ? (
                  <img className="project-thumb" src={asset(project.image)} alt={`${project.name} 截图`} loading="lazy" />
                ) : (
                  <div className="project-icon"><project.icon size={21} /></div>
                )}
                <div className="project-copy">
                  <div className="project-title">
                    <h2>{project.name}</h2>
                    <span>{project.type}</span>
                  </div>
                  <p>{project.detail}</p>
                </div>
                <span className="project-state"><span className="status-dot" />{project.state}</span>
                <ArrowUpRight className="project-arrow" size={18} />
              </>
            )
            return (
              <div className="project-item reveal-item" style={{ '--stagger': Math.min(index, 8) }} key={project.name}>
                {project.to ? (
                  <Link to={project.to} className="project-row">{rowContent}</Link>
                ) : (
                  <a href={project.url} target="_blank" rel="noreferrer" className="project-row">{rowContent}</a>
                )}
                {project.download ? (
                  <div className="project-dl-line">
                    <a className="project-dl" href={project.download.href} data-download-badge={project.download.site}>{project.download.label}</a>
                  </div>
                ) : null}
              </div>
            )
          })}
        </section>
        <section className="project-cta reveal-item" style={{ '--stagger': 0 }}>
          <div><h2>有想法或者遇到 bug，欢迎交流</h2></div>
          <a href="https://github.com/shisjsji" target="_blank" rel="noreferrer" className="button button-primary">去 GitHub <ArrowUpRight size={16} /></a>
        </section>
      </ScrollReveal>
    </div>
  )
}

function GalleryPage() {
  return <PhotoGallery photos={gallery} />
}

function GuestbookPage() {
  return (
    <div className="page-wrap inner-page guestbook-page">
      <PageIntro kicker="留言" title="访客留言" intro="不用登录，写下来就会直接显示在下面。别填手机号、住址这些隐私信息。" />
      <GuestbookWidget showHeading={false} />
    </div>
  )
}

function GuestbookWidget({ compact = false, showHeading = true }) {
  const [items, setItems] = useState([])
  const [status, setStatus] = useState('loading')
  const [name, setName] = useState('')
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [justSent, setJustSent] = useState(false)

  const load = () => {
    setStatus('loading')
    fetch('/neural-api/messages?limit=50')
      .then((r) => r.json())
      .then((d) => {
        setItems(d.items || [])
        setStatus('ready')
      })
      .catch(() => setStatus('error'))
  }

  useEffect(() => { load() }, [])

  const submit = async (event) => {
    event.preventDefault()
    const text = body.trim()
    if (!text) { setError('写点什么再发吧'); return }
    if (sending) return
    setSending(true)
    setError('')
    try {
      const res = await fetch('/neural-api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), body: text }),
      })
      const data = await res.json()
      if (data.ok) {
        setItems((prev) => [data.item, ...prev])
        setBody('')
        setJustSent(true)
        setTimeout(() => setJustSent(false), 4000)
      } else {
        setError(data.error || '没发出去，稍后再试')
      }
    } catch {
      setError('网络不通，稍后再试')
    } finally {
      setSending(false)
    }
  }

  return (
    <section className={`guestbook-widget ${compact ? 'is-compact' : ''}`}>
      {showHeading ? (
        <>
          <div className="guestbook-heading">
            <h2>留句话</h2>
            <span className="guestbook-count">{status === 'ready' ? `${items.length} 条` : ''}</span>
          </div>
          <p className="guestbook-disclaimer">不用登录，写点什么都能直接看见，别留个人隐私。</p>
        </>
      ) : status === 'ready' ? (
        <div className="guestbook-status-bar">
          <span className="guestbook-count">{items.length} 条</span>
        </div>
      ) : null}

      <form className="guestbook-form" onSubmit={submit}>
        <input
          className="guestbook-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="昵称（可不填）"
          maxLength={20}
        />
        <textarea
          className="guestbook-body"
          value={body}
          onChange={(e) => { setBody(e.target.value); if (error) setError('') }}
          placeholder="想说点什么…"
          maxLength={50}
          rows={compact ? 2 : 3}
        />
        <div className="guestbook-form-foot">
          <span className="guestbook-counter">{body.length}/50</span>
          <button type="submit" className="button button-primary" disabled={sending || !body.trim()}>
            {sending ? '发送中…' : '发送'}
          </button>
        </div>
        {error && <p className="guestbook-error">{error}</p>}
        {justSent && <p className="guestbook-ok">已发出</p>}
      </form>

      {status === 'loading' && <div className="guestbook-state">正在读取…</div>}
      {status === 'error' && (
        <div className="guestbook-state">
          留言没读出来 <button type="button" className="button button-quiet guestbook-retry" onClick={load}>重试</button>
        </div>
      )}
      {status === 'ready' && items.length === 0 && (
        <div className="guestbook-state">还没有留言</div>
      )}
      {status === 'ready' && items.length > 0 && (
        <ul className="guestbook-list">
          {items.map((item) => (
            <li className="guestbook-entry" key={item.id}>
              <div className="guestbook-entry-meta">
                <span>{item.name || '路过的'}</span>
                <time dateTime={item.createdAt}>
                  {new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric' }).format(new Date(item.createdAt))}
                </time>
              </div>
              <p>{item.body}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function NotFoundPage() {
  const navigate = useNavigate()
  return (
    <div className="not-found page-wrap">
      <span className="section-kicker">404</span>
      <h1>找不到这个页面</h1>
      <p>链接可能改过了，或者这页本来就不存在。</p>
      <button type="button" className="button button-primary" onClick={() => navigate('/')}>回首页 <ArrowUpRight size={16} /></button>
    </div>
  )
}

function Footer() {
  return (
    <footer className="footer page-wrap">
      <Link to="/" className="brand"><span className="stellar-mark" aria-hidden="true">&amp;</span><span>凌乱的风</span></Link>
      <nav className="footer-links" aria-label="其他入口">
        <Link className="footer-gallery" to="/guestbook">访客留言</Link>
        <Link className="footer-gallery" to="/recall">召回台</Link>
        <a className="footer-gallery" href="https://github.com/shisjsji" target="_blank" rel="noreferrer">GitHub <ArrowUpRight size={13} /></a>
      </nav>
      <span className="footer-copy">© 2026 凌乱的风</span>
    </footer>
  )
}

export default function Root() { return <HashRouter><App /></HashRouter> }

createRoot(document.getElementById('root')).render(<Root />)
