import { useLayoutEffect, useMemo, useRef, useState, type MouseEventHandler } from 'react'
import { ArrowLeft, BookOpen, ChevronLeft, ChevronRight } from 'lucide-react'
import type { Node as JournalNode } from '@tiptap/pm/model'
import type { ApiDocument } from './api'
import { paginateBook } from './bookPagination'
import { journalSnapshot } from './HeadingPrefix'
import { JournalSelect } from './JournalSelect'
import './book.css'

type Direction = -1 | 1
type Turn = { from: number; direction: Direction }

type BookViewProps = {
  documents: ApiDocument[]
  active?: ApiDocument
  draft?: JournalNode
  loadState: 'loading' | 'ready' | 'error'
  onSelect: (id: string) => void
  onRetry: () => void
  onEdit: MouseEventHandler<HTMLAnchorElement>
}

function BookPage({ title, side, html, number, className = '' }: {
  title: string
  side: 'left' | 'right'
  html?: string
  number: number
  className?: string
}) {
  return (
    <article className={`book-page book-page--${side} ${className}`} aria-label={side === 'left' ? '左页' : '右页'}>
      <header className="book-running-title">{title}</header>
      <div className="book-page-body" dangerouslySetInnerHTML={{ __html: html ?? '' }} />
      <div className="book-page-number">{html ? number : null}</div>
    </article>
  )
}

function BookPages({ journal, draft }: { journal: ApiDocument; draft?: JournalNode }) {
  const { title } = journal
  const content = useMemo(() => draft ? journalSnapshot(draft).content_json : journal.content_json, [draft, journal.content_json])
  const gaugeRef = useRef<HTMLDivElement>(null)
  const [pages, setPages] = useState<string[] | null>(null)
  const [readingPage, setReadingPage] = useState<number | null>(null)
  const [turn, setTurn] = useState<Turn | null>(null)

  useLayoutEffect(() => {
    const gauge = gaugeRef.current
    if (!gauge) return
    let frame = 0
    let disposed = false
    const measure = () => {
      if (!gauge.clientWidth || !gauge.clientHeight) return
      setTurn(null)
      const next = paginateBook(content, gauge)
      setPages((current) => current?.length === next.length && current.every((page, i) => page === next[i]) ? current : next)
    }
    const schedule = () => {
      if (disposed) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    measure()
    const observer = new ResizeObserver(schedule)
    observer.observe(gauge)
    void document.fonts.ready.then(schedule)
    return () => {
      disposed = true
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [content, title])

  const total = pages?.length ?? 0
  const lastSpread = Math.max(0, Math.floor((total - 1) / 2) * 2)
  const position = Math.min(readingPage ?? lastSpread, lastSpread)

  const flip = (direction: Direction) => {
    const next = position + direction * 2
    if (turn || next < 0 || next >= total) return
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTurn({ from: position, direction })
    }
    setReadingPage(next)
  }

  const left = turn?.direction === 1 ? turn.from : position
  const right = (turn?.direction === -1 ? turn.from : position) + 1
  const forward = turn?.direction === 1
  const range = position + 1 < total ? `${position + 1}–${position + 2}` : position + 1

  return (
    <div className="book-stage">
      <div className="book-gauge-track" aria-hidden="true">
        <div className="book-page book-page--gauge">
          <header className="book-running-title">{title}</header>
          <div className="book-page-body" ref={gaugeRef} />
          <div className="book-page-number" />
        </div>
      </div>
      {total > 0 && pages ? (
        <>
          <button className="book-turn-button book-previous" type="button" disabled={position === 0} onClick={() => flip(-1)}>
            <span className="book-turn-icon"><ChevronLeft size={19} aria-hidden="true" /></span><span>上一页</span>
          </button>
          <div className="book-binding" aria-label="摊开的书">
            <div className="book-open">
              <BookPage title={title} side="left" html={pages[left]} number={left + 1} />
              <BookPage title={title} side="right" html={pages[right]} number={right + 1} />
              {turn && (
                <div className={`book-turning-leaf ${forward ? 'book-turning-forward' : 'book-turning-back'}`} aria-hidden="true" onAnimationEnd={() => setTurn(null)}>
                  <BookPage className="book-turn-face" title={title} side={forward ? 'right' : 'left'}
                    html={pages[turn.from + (forward ? 1 : 0)]} number={turn.from + (forward ? 2 : 1)} />
                  <BookPage className="book-turn-face book-turn-reverse" title={title} side={forward ? 'left' : 'right'}
                    html={pages[position + (forward ? 0 : 1)]} number={position + (forward ? 1 : 2)} />
                </div>
              )}
            </div>
            <div className="book-ribbon" aria-hidden="true" />
          </div>
          <button className="book-turn-button book-next" type="button" disabled={position >= lastSpread} onClick={() => flip(1)}>
            <span className="book-turn-icon"><ChevronRight size={19} aria-hidden="true" /></span><span>下一页</span>
          </button>
          <div className="book-folio" aria-live="polite">第 {range} 页 / 共 {total} 页</div>
        </>
      ) : pages && <p className="book-message">这个栏目还没有正文。</p>}
    </div>
  )
}

export function BookView({ documents, active, draft, loadState, onSelect, onRetry, onEdit }: BookViewProps) {
  useLayoutEffect(() => { window.scrollTo(0, 0) }, [])

  return (
    <main className="book-reader" aria-label="翻阅日记">
      <header className="book-header">
        <a className="book-edit-link" href="/content" onClick={onEdit}>
          <ArrowLeft size={17} aria-hidden="true" />返回编辑
        </a>
        <h1><BookOpen size={19} aria-hidden="true" />我的人生这本书</h1>
        {documents.length > 1 && active ? (
          <JournalSelect className="book-column-select" aria-label="日记栏目" value={active.id} onChange={(event) => onSelect(event.target.value)}>
            {documents.map((journal) => <option key={journal.id} value={journal.id}>{journal.title}</option>)}
          </JournalSelect>
        ) : <span />}
      </header>
      {loadState === 'loading' && <p className="book-message" role="status">正在打开日记…</p>}
      {loadState === 'error' && (
        <div className="book-message" role="status">
          <p>暂时无法读取日记。</p>
          <button className="toolbar-button" type="button" onClick={onRetry}>重试</button>
        </div>
      )}
      {loadState === 'ready' && (active
        ? <BookPages key={active.id} journal={active} draft={draft} />
        : <p className="book-message">还没有日记。可以返回编辑页新建栏目。</p>)}
    </main>
  )
}
