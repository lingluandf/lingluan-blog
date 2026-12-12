import { useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ArrowUpRight, X } from 'lucide-react'

function Photo({ photo, small, imgRef, ...props }) {
  return (
    <img
      ref={imgRef}
      src={small ? photo.thumbSrc : photo.src}
      srcSet={!small && photo.thumb && photo.width > 720 ? `${photo.thumbSrc} 720w, ${photo.src} ${photo.width}w` : undefined}
      sizes="(max-width: 740px) 100vw, 1240px"
      width={photo.width}
      height={photo.height}
      alt={photo.title}
      {...props}
    />
  )
}

const adjacent = (index, step, length) => (index + step + length) % length

const canViewTransition = () =>
  typeof document !== 'undefined' &&
  typeof document.startViewTransition === 'function' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches

function PhotoViewer({ photo, index, count, onStep, onClose, viewerImgRef, stepped }) {
  const dialog = useRef(null)
  const touchStart = useRef(null)

  useLayoutEffect(() => {
    if (dialog.current && !dialog.current.open) {
      dialog.current.showModal()
    }
  }, [])

  const handleTouchStart = (event) => {
    if (count <= 1 || event.touches.length !== 1) {
      touchStart.current = null
      return
    }
    const touch = event.touches[0]
    touchStart.current = { x: touch.clientX, y: touch.clientY }
  }

  const handleTouchEnd = (event) => {
    const start = touchStart.current
    touchStart.current = null
    if (!start || count <= 1 || !event.changedTouches.length) return
    const touch = event.changedTouches[0]
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy)) {
      onStep(dx < 0 ? 1 : -1)
    }
  }

  return (
    <dialog
      className="photo-viewer"
      ref={dialog}
      aria-label="照片查看器"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          onStep(event.key === 'ArrowLeft' ? -1 : 1)
        }
      }}
    >
      <div className="photo-viewer-top">
        <span className="photo-count">{index + 1} / {count}</span>
        <button type="button" className="photo-control" onClick={onClose} aria-label="关闭照片">
          <X size={22} />
        </button>
      </div>
      <div
        className="photo-viewer-stage"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <Photo
          key={photo.file}
          photo={photo}
          imgRef={viewerImgRef}
          className={stepped ? 'photo-viewer-image is-stepping' : 'photo-viewer-image'}
        />
      </div>
      <div className="photo-viewer-bottom">
        <span aria-live="polite">{photo.title}{photo.note ? <small>{photo.note}</small> : null}</span>
        {count > 1 && (
          <div className="photo-controls">
            <button type="button" className="photo-control" onClick={() => onStep(-1)} aria-label="上一张照片">
              <ArrowLeft size={20} />
            </button>
            <button type="button" className="photo-control" onClick={() => onStep(1)} aria-label="下一张照片">
              <ArrowRight size={20} />
            </button>
          </div>
        )}
      </div>
    </dialog>
  )
}

export function PhotoGallery({ photos }) {
  const [params, setParams] = useSearchParams()
  const [stepped, setStepped] = useState(false)
  const tileRefs = useRef(new Map())
  const openerRef = useRef(null)
  const viewerImgRef = useRef(null)
  const isTransitioningRef = useRef(false)

  const categories = [...new Set(photos.map((photo) => photo.series).filter(Boolean))]
  const rawSeries = params.get('series') ?? ''
  const series = categories.includes(rawSeries) ? rawSeries : ''
  const visible = series ? photos.filter((photo) => photo.series === series) : photos
  const selected = photos.find((photo) => photo.file === params.get('photo'))
  const queue = visible.includes(selected) ? visible : photos
  const selectedIndex = queue.indexOf(selected)

  const setTileRef = (file, key, el) => {
    const entry = tileRefs.current.get(file) || { buttonEl: null, imgEl: null }
    entry[key] = el
    if (!entry.buttonEl && !entry.imgEl) tileRefs.current.delete(file)
    else tileRefs.current.set(file, entry)
  }

  const selectSeries = (nextSeries) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (nextSeries) next.set('series', nextSeries)
      else next.delete('series')
      return next
    }, { replace: true })
  }

  const setPhotoParam = (photo) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (photo) next.set('photo', photo.file)
      else next.delete('photo')
      return next
    }, { replace: true })
  }

  const openPhoto = (photo, buttonEl) => {
    openerRef.current = buttonEl || tileRefs.current.get(photo.file)?.buttonEl || null
    setStepped(false)
    const tileImg = tileRefs.current.get(photo.file)?.imgEl
    if (!canViewTransition() || !tileImg || isTransitioningRef.current) {
      setPhotoParam(photo)
      return
    }

    isTransitioningRef.current = true
    tileRefs.current.forEach(({ imgEl }) => {
      if (imgEl) imgEl.style.viewTransitionName = ''
    })
    tileImg.style.viewTransitionName = 'gallery-active-photo'
    document.documentElement.dataset.vt = 'gallery'

    let transition
    try {
      transition = document.startViewTransition(() => {
        flushSync(() => {
          tileImg.style.viewTransitionName = ''
          setPhotoParam(photo)
        })
        if (viewerImgRef.current) {
          viewerImgRef.current.style.viewTransitionName = 'gallery-active-photo'
        }
      })
    } catch {
      tileImg.style.viewTransitionName = ''
      delete document.documentElement.dataset.vt
      isTransitioningRef.current = false
      setPhotoParam(photo)
      return
    }

    transition.finished.finally(() => {
      if (viewerImgRef.current) {
        viewerImgRef.current.style.viewTransitionName = ''
      }
      delete document.documentElement.dataset.vt
      isTransitioningRef.current = false
    })
  }

  const closePhoto = () => {
    if (isTransitioningRef.current) return
    const opener = openerRef.current
    const activeTile = selected ? tileRefs.current.get(selected.file) : null
    const openerFile = opener?.dataset?.photoFile
    const targetImg = activeTile?.imgEl || (openerFile ? tileRefs.current.get(openerFile)?.imgEl : null) || null
    const focusTarget = (opener?.isConnected ? opener : activeTile?.buttonEl) || null
    const viewerImg = viewerImgRef.current

    if (!canViewTransition() || !viewerImg || !targetImg) {
      setPhotoParam(null)
      requestAnimationFrame(() => {
        if (focusTarget?.isConnected) focusTarget.focus()
      })
      return
    }

    isTransitioningRef.current = true
    tileRefs.current.forEach(({ imgEl }) => {
      if (imgEl) imgEl.style.viewTransitionName = ''
    })
    viewerImg.style.viewTransitionName = 'gallery-active-photo'
    document.documentElement.dataset.vt = 'gallery'

    let transition
    try {
      transition = document.startViewTransition(() => {
        flushSync(() => {
          viewerImg.style.viewTransitionName = ''
          setPhotoParam(null)
        })
        targetImg.style.viewTransitionName = 'gallery-active-photo'
      })
    } catch {
      viewerImg.style.viewTransitionName = ''
      targetImg.style.viewTransitionName = ''
      delete document.documentElement.dataset.vt
      isTransitioningRef.current = false
      setPhotoParam(null)
      if (focusTarget?.isConnected) focusTarget.focus()
      return
    }

    transition.finished.finally(() => {
      targetImg.style.viewTransitionName = ''
      delete document.documentElement.dataset.vt
      isTransitioningRef.current = false
      if (focusTarget?.isConnected) {
        focusTarget.focus()
      }
    })
  }

  const stepPhoto = (step) => {
    setStepped(true)
    setPhotoParam(queue[adjacent(selectedIndex, step, queue.length)])
  }

  return (
    <section className="page-wrap photo-page" aria-labelledby="photo-page-title">
      <div className="photo-page-heading">
        <h1 id="photo-page-title">摄影</h1>
        <p aria-live="polite">共 {visible.length} 张</p>
      </div>
      {categories.length > 0 && (
        <div className="photo-filters" aria-label="照片分类">
          <button type="button" aria-pressed={!series} onClick={() => selectSeries('')}>全部</button>
          {categories.map((category) => (
            <button type="button" key={category} aria-pressed={series === category} onClick={() => selectSeries(category)}>
              {category}
            </button>
          ))}
        </div>
      )}
      <div className="photo-grid">
        {visible.map((photo) => (
          <button
            type="button"
            className="photo-tile"
            key={photo.file}
            data-photo-file={photo.file}
            ref={(el) => setTileRef(photo.file, 'buttonEl', el)}
            onClick={(event) => openPhoto(photo, event.currentTarget)}
          >
            <div className="photo-tile-image">
              <Photo
                photo={photo}
                small
                loading="lazy"
                alt=""
                imgRef={(el) => setTileRef(photo.file, 'imgEl', el)}
              />
            </div>
            <span>{photo.title}<ArrowUpRight size={16} aria-hidden="true" /></span>
          </button>
        ))}
      </div>
      {selected && (
        <PhotoViewer
          photo={selected}
          index={selectedIndex}
          count={queue.length}
          viewerImgRef={viewerImgRef}
          stepped={stepped}
          onClose={closePhoto}
          onStep={stepPhoto}
        />
      )}
    </section>
  )
}
