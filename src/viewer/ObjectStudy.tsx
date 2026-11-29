import {useEffect, useRef, useState} from 'react'
import type {BuiltinPage} from '@host/shared/plugins'
import {createAssembly} from './assembly'
import {layers} from './layers'
import './viewer.css'

const routes = [
    ['todos', '待办'], ['notices', '通知'], ['calendar', '日历'],
    ['chat', '聊天'], ['mail', '邮箱'], ['dashboard', '仪盘表']
] as const

export default function ObjectStudy({onBack, onOpen}: { onBack: () => void; onOpen: (page: BuiltinPage) => void }) {
    const canvas = useRef<HTMLCanvasElement>(null)
    const assembly = useRef<ReturnType<typeof createAssembly> | null>(null)
    const [attempt, setAttempt] = useState(0)
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
    const [clear, setClear] = useState(true)
    const [exploded, setExploded] = useState(true)
    useEffect(() => {
        try {
            assembly.current = createAssembly(canvas.current!, () => setStatus('ready'), () => setStatus('error'))
        } catch {
            setStatus('error')
        }
        return () => {
            assembly.current?.dispose();
            assembly.current = null
        }
    }, [attempt])
    useEffect(() => {
        assembly.current?.surface(clear)
    }, [clear, status])
    useEffect(() => {
        assembly.current?.explode(exploded)
    }, [exploded, status])
    useEffect(() => {
        const keydown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onBack()
            if (event.key === 'Home') {
                event.preventDefault();
                assembly.current?.reset()
            }
        }
        window.addEventListener('keydown', keydown)
        return () => window.removeEventListener('keydown', keydown)
    }, [onBack])

    return <section className="object-study" aria-label="校园档案三维查看器">
        <canvas key={attempt} ref={canvas} tabIndex={0} onPointerDown={event => event.currentTarget.focus()}
                aria-label="档案模型，拖动旋转，方向键平移，滚轮缩放"/>
        <div className="study-atmosphere" aria-hidden="true"/>
        <header className="study-header">
            <button className="study-back" onClick={onBack}>← <span>返回档案架</span><kbd>ESC</kbd></button>
            <div className="study-heading"><small>FDUNAV / OBJECT STUDY</small><h1>校园档案</h1><small>FILE X-001 /
                INTERNAL DATABASE</small></div>
            <div className="study-angle">360<sup>°</sup></div>
        </header>
        <div className="study-surface" role="group" aria-label="玻璃材质">
            <button aria-pressed={clear} disabled={status !== 'ready'} onClick={() => setClear(true)}>清晰</button>
            <button aria-pressed={!clear} disabled={status !== 'ready'} onClick={() => setClear(false)}>磨砂</button>
        </div>
        <nav className="study-parts" aria-label="装配结构与校园功能">
            <h2>ASSEMBLY / 装配结构</h2>
            {layers.map((layer, index) => <button key={layer.id} title={'打开' + routes[index][1]}
                                                  aria-label={layer.title + '，打开' + routes[index][1]}
                                                  onClick={() => onOpen(routes[index][0])}>
                <span>{String(index + 1).padStart(2, '0')}</span><b>{layer.title}</b>
                <small>{layer.english}</small><em>打开{routes[index][1]} ↗</em>
            </button>)}
        </nav>
        {status !== 'ready' && <div className="study-status" role="status">{status === 'loading' ? '正在载入档案模型…' :
            <>三维视图暂时不可用 <button onClick={() => {
                setStatus('loading');
                setAttempt(n => n + 1)
            }}>重新载入 ↗</button></>}</div>}
        <footer className="study-footer">
            <small>拖动旋转 ↑ ↓ ← → 平移 滚轮缩放</small>
            <div className="study-actions" role="group" aria-label="装配状态">
                <button disabled={status !== 'ready'} aria-pressed={exploded} onClick={() => setExploded(true)}>＋
                    拆解档案
                </button>
                <button disabled={status !== 'ready'} aria-pressed={!exploded} onClick={() => setExploded(false)}>−
                    一键重组
                </button>
            </div>
            <button className="study-reset" disabled={status !== 'ready'} onClick={() => assembly.current?.reset()}>复位视角
                ↗
            </button>
        </footer>
        {status === 'ready' && <small className="study-state" role="status">{exploded ? '已拆解' : '已组装'}</small>}
    </section>
}
