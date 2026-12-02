import {type ReactNode, useEffect, useRef, useState} from 'react'
import {Icon} from '@host/renderer/src/Icon'
import {createShelf} from './shelf-scene'
import {Welcome} from './Welcome'
import {type Cell, type ShelfEntry, type ShelfSections} from './shelf-sections'
import './shelf.css'

const first: Cell = {row: 0, slot: 0}
const welcomeSession = 'fdunav.archive.welcome'
const motionPreference = '(prefers-reduced-motion: reduce)'
const pad = (n: number, length = 2) => String(n).padStart(length, '0')

export default function ArchiveShelf({
                                         sections,
                                         entry,
                                         onOpen,
                                         onBack,
                                         backLabel,
                                         onSettings,
                                         unread,
                                         tools,
                                         children
                                     }: {
    sections: ShelfSections;
    entry: ShelfEntry | null; onOpen: (entry: ShelfEntry) => void; onBack: () => void; backLabel: string
    onSettings: () => void; unread: boolean; tools: ReactNode; children: ReactNode
}) {
    const {cells, rows, sectionAt, entryKey, entryMeta, cellFor, cellIndex} = sections
    const canvas = useRef<HTMLCanvasElement>(null)
    const controller = useRef<ReturnType<typeof createShelf> | null>(null)
    const [chosen, setChosen] = useState(first)
    const [hover, setHover] = useState<Cell | null>(null)
    const [opening, setOpening] = useState(false)
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
    const [intro, setIntro] = useState<'welcome' | 'arrival' | 'done'>(() =>
        entry || sessionStorage.getItem(welcomeSession) || matchMedia(motionPreference).matches ? 'done' : 'welcome')
    const pending = useRef<(() => void) | null>(null)
    const dialog = useRef<HTMLDialogElement>(null)
    const openButton = useRef<HTMLButtonElement>(null)
    const backButton = useRef<HTMLButtonElement>(null)
    const wasOpen = useRef(false)
    const drag = useRef<{ x: number; y: number; start: Cell; cell: Cell | null; moved: boolean } | null>(null)
    const track = useRef(first)
    const snapTimer = useRef(0)
    const section = sectionAt(hover ?? chosen)
    const entryId = entry ? entryKey(entry) : null
    const openCell = entry ? cellIndex.get(entryKey(entry)) : undefined
    const openMeta = entry ? entryMeta(entry) : null

    useEffect(() => {
        sessionStorage.setItem(welcomeSession, '1')
        const motion = matchMedia(motionPreference)
        const changed = () => {
            if (motion.matches) setIntro('done')
        }
        motion.addEventListener('change', changed)
        return () => motion.removeEventListener('change', changed)
    }, [])

    useEffect(() => {
        if (intro !== 'arrival') return
        const finish = () => setIntro('done')
        if (status === 'ready') {
            controller.current?.enter(finish)
            return () => controller.current?.endEntrance()
        }
        if (status === 'error') {
            finish();
            return
        }
        const timer = window.setTimeout(finish, 2200)
        return () => window.clearTimeout(timer)
    }, [intro, status])

    useEffect(() => {
        function fail() {
            setStatus('error')
            const action = pending.current
            pending.current = null
            action?.()
        }

        try {
            controller.current = createShelf(canvas.current!, first, sections, () => setStatus('ready'), fail)
        } catch {
            fail()
        }
        return () => {
            window.clearTimeout(snapTimer.current);
            controller.current?.dispose();
            controller.current = null;
            pending.current = null
        }
    }, [sections])

    function select(next: Cell, position = next) {
        window.clearTimeout(snapTimer.current)
        track.current = position
        controller.current?.select(next, position)
        controller.current?.hover(null)
        setChosen(current => next.row === current.row && next.slot === current.slot ? current : next)
        setHover(null)
    }

    useEffect(() => {
        if (entryId) {
            const next = cells.find(item => entryKey(item.entry) === entryId)
            if (next && entryKey(sectionAt(chosen).entry) !== entryId) select(next)
            controller.current?.surface(true)
            if (!wasOpen.current) backButton.current?.focus({preventScroll: true})
            wasOpen.current = true
        } else {
            controller.current?.surface(false)
            if (wasOpen.current) openButton.current?.focus({preventScroll: true})
            wasOpen.current = false
        }
    }, [entryId])

    useEffect(() => {
        if (intro === 'done' && document.activeElement === document.body) {
            openButton.current?.focus({preventScroll: true})
        }
    }, [intro])

    function preview(next: Cell | null) {
        controller.current?.hover(next)
        setHover(next)
    }

    function open(next: Cell) {
        if (pending.current || entry) return
        dialog.current?.close()
        select(next)
        const complete = () => {
            pending.current = null
            setOpening(false)
            onOpen(sectionAt(next).entry)
        }
        if (status === 'error') {
            complete();
            return
        }
        pending.current = complete
        setOpening(true)
        controller.current?.surface(true, complete)
    }

    function scrollTo(position: Cell) {
        const nearest = {row: Math.round(position.row), slot: Math.round(position.slot)}
        select(nearest, position)
        return nearest
    }

    function selectForOpening(next: Cell) {
        select(next)
        openButton.current?.focus({preventScroll: true})
    }

    function move(row: number, slot: number) {
        if (!pending.current) selectForOpening({row: chosen.row + row, slot: chosen.slot + slot})
    }

    useEffect(() => {
        function key(event: KeyboardEvent) {
            if (intro !== 'done') {
                if (event.key === 'Escape') {
                    setIntro('done');
                    event.preventDefault()
                }
                return
            }
            if (event.defaultPrevented || document.querySelector('dialog[open], [role="dialog"], [aria-expanded="true"]') ||
                (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest('input, textarea, select')))) return
            if (event.key === 'Escape') {
                if (opening) {
                    pending.current = null;
                    setOpening(false);
                    controller.current?.surface(false)
                } else if (entry) onBack()
                else return
            } else if (entry || opening || event.metaKey || event.ctrlKey || event.altKey) return
            else if (event.key === '/') dialog.current?.showModal()
            else if (event.key === 'ArrowLeft') move(0, -1)
            else if (event.key === 'ArrowRight') move(0, 1)
            else if (event.key === 'ArrowUp') move(1, 0)
            else if (event.key === 'ArrowDown') move(-1, 0)
            else if (event.key === 'Enter' && !(event.target instanceof HTMLElement && event.target.closest('button, a'))) open(hover ?? chosen)
            else return
            event.preventDefault()
        }

        window.addEventListener('keydown', key)
        return () => window.removeEventListener('keydown', key)
    })
    return <section className="shelf" data-intro={intro} data-view={entry ? 'document' : opening ? 'opening' : 'index'}>
        <canvas ref={canvas} aria-label="三维栏目档案架" onPointerMove={e => {
            if (entry || opening || !e.isPrimary) return
            const start = drag.current
            if (!start) {
                preview(controller.current?.pick(e.clientX, e.clientY) ?? null);
                return
            }
            const dx = e.clientX - start.x, dy = e.clientY - start.y
            if (!start.moved && Math.hypot(dx, dy) < 10) return
            start.moved = true
            const scale = e.currentTarget.clientHeight
            scrollTo({row: start.start.row - dy / (scale * .28), slot: start.start.slot - dx / (scale * .075)})
        }} onPointerLeave={() => {
            if (!opening) preview(null)
        }}
                onPointerDown={e => {
                    if (e.button !== 0 || !e.isPrimary || opening || entry) return
                    window.clearTimeout(snapTimer.current)
                    const cell = hover ?? controller.current?.pick(e.clientX, e.clientY) ?? null
                    drag.current = {x: e.clientX, y: e.clientY, start: track.current, cell, moved: false}
                    e.currentTarget.setPointerCapture(e.pointerId)
                }}
                onPointerCancel={() => {
                    drag.current = null;
                    select(chosen)
                }}
                onPointerUp={e => {
                    if (!e.isPrimary) return
                    const start = drag.current
                    drag.current = null
                    if (!start || entry || opening) return
                    if (start.moved) select({row: Math.round(track.current.row), slot: Math.round(track.current.slot)})
                    else if (start.cell) open(start.cell)
                }} onWheel={e => {
            if (entry || opening || drag.current || e.ctrlKey) return
            const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? e.currentTarget.clientHeight : 1
            const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY)
            const delta = Math.max(-3, Math.min(3, (horizontal ? e.deltaX : e.deltaY) * unit / 100))
            const nearest = scrollTo({
                row: track.current.row + (horizontal ? 0 : delta),
                slot: track.current.slot + (horizontal ? delta : 0)
            })
            snapTimer.current = window.setTimeout(() => select(nearest), 145)
        }}/>
        <div className="shelf-haze" aria-hidden="true"/>
        {intro !== 'done' && <Welcome leaving={intro === 'arrival'} onComplete={() => setIntro('arrival')}/>}
        {!entry && !opening && <>
            <header className="shelf-header">
                <div className="shelf-brand"><b>FDUNAV</b><small>CAMPUS
                    INFORMATION</small><span>ARCHIVE <strong>OS</strong></span></div>
                {intro === 'done' && <div className="shelf-tools">
                    <button type="button" className="shelf-index" aria-keyshortcuts="/"
                            onClick={() => dialog.current?.showModal()}>栏目索引
                    </button>
                    <button type="button" className="shelf-icon-button" aria-label="设置" onClick={onSettings}>
                        <Icon name="settings"/><span className="shelf-tooltip" aria-hidden="true">设置</span>
                    </button>
                </div>}
            </header>
        </>}
        {!entry && !opening && intro === 'done' && <>
            <div className="shelf-readout" aria-live="polite">
                <small>INTERNAL DATABASE / {section.group.title}</small>
                <div className="shelf-roll"><h1 key={section.number}>FILE NUMBER: X-{pad(section.number, 3)}</h1></div>
                <div className="shelf-record">
                    <div className="shelf-roll"><b
                        key={entryKey(section.entry)}>{entryMeta(section.entry).label}{section.entry.kind === 'page' && section.entry.page === 'notices' && unread && ' ·'}</b>
                    </div>
                    <small>REFERENCE AREA</small></div>
                <button type="button" className="shelf-open" ref={openButton} aria-keyshortcuts="Enter"
                        onClick={() => open(hover ?? chosen)}>打开栏目 ⟶
                </button>
            </div>
            <footer className="shelf-footer">
                <div><small>ARCHIVE / SELECT</small>
                    <div className="shelf-counter">{pad(section.slotIndex + 1)}
                        <span>/ {pad(section.group.entries.length)}</span></div>
                </div>
                <div className="shelf-step">
                    <button aria-label="上一份档案" onClick={() => move(0, -1)}>←</button>
                    {section.group.entries.map((item, i) => <button key={entryKey(item)}
                                                                    aria-label={entryMeta(item).label}
                                                                    aria-pressed={i === section.slotIndex}
                                                                    onClick={() => selectForOpening(cellFor(section.rowIndex, i, chosen))}>│</button>)}
                    <button aria-label="下一份档案" onClick={() => move(0, 1)}>→</button>
                </div>
                <div className="shelf-rows">
                    <button aria-label="上一行" onClick={() => move(1, 0)}>↑</button>
                    <div><small>ROW {pad(section.rowIndex + 1)} / {pad(rows.length)}</small><b>{section.group.title}</b>
                    </div>
                    <button aria-label="下一行" onClick={() => move(-1, 0)}>↓</button>
                </div>
                <strong>POWERED BY FDUNAV ━</strong>
            </footer>
            <small className="shelf-help">← → 前后档案 / ↑ ↓ 切换行 / ENTER 打开</small>
            {status !== 'ready' && <small className="shelf-status"
                                          role="status">{status === 'loading' ? '正在载入档案架…' : '三维视图不可用，可通过栏目索引打开档案'}</small>}
        </>}
        {opening && <span className="sr-only" role="status">正在打开{entryMeta(sectionAt(chosen).entry).label}</span>}
        {entry && openMeta &&
            <div className="shelf-document" key="document" data-static={entry.kind === 'plugin' ? '' : undefined}>
                <header className="document-bar">
                    <button type="button" ref={backButton} className="shelf-icon-button document-back"
                            aria-label={backLabel} aria-keyshortcuts="Escape" onClick={onBack}>
                        <Icon name="arrow"/><span className="shelf-tooltip" aria-hidden="true">{backLabel}</span>
                    </button>
                    <div className="document-name"><small>FDUNAV
                        / {entry.kind === 'setting' ? 'SYSTEM' : `${entry.kind === 'plugin' ? 'EXT' : 'NO'}.${pad(openCell?.number ?? 0, 3)}`}</small>
                        <strong>{entry.kind === 'setting' ? `设置 / ${openMeta.label}` : openMeta.label}</strong></div>
                    <div className="document-tools">{tools}</div>
                </header>
                {children}
            </div>}
        <dialog className="shelf-directory" ref={dialog} aria-labelledby="shelf-directory-title">
            <header><h2 id="shelf-directory-title">栏目索引</h2>
                <button onClick={() => dialog.current?.close()}>关闭</button>
            </header>
            <div className="shelf-directory-list">
                {rows.map((group, row) => <section key={group.title}>
                    <h3><span>ROW {pad(row + 1)}</span>{group.title}</h3>
                    {cells.filter(item => item.row === row).map(item =>
                        <button key={entryKey(item.entry)} onClick={() => open(item)}>
                            <small>NO.{pad(item.number, 3)}</small><b>{item.meta.label}</b><span>↗</span>
                        </button>)}
                </section>)}
            </div>
        </dialog>
    </section>
}
