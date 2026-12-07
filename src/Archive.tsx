import {useEffect, useRef, useState} from 'react'
import type {PluginClient} from '@host/plugin-sdk'
import type {PluginPageLink} from '@host/shared/plugins'
import {Icon} from '@host/renderer/src/Icon'
import {type SettingsRequirement, type SettingsTab, settingsTabs, tabAllowed} from './Settings'
import type {PluginPageRoute} from './viewer/shelf-sections'

export const pages = {
    daily: {label: '日报', icon: 'news', keyword: 'daily 日报 每日 概览 建议'},
    dashboard: {label: '仪表盘', icon: 'dashboard', keyword: 'dashboard 首页 校园'},
    notices: {label: '通知', icon: 'notices', keyword: 'notices 消息 公告 摘要'},
    chat: {label: '聊天', icon: 'chat', keyword: 'chat 会话 对话 助手'},
    mail: {label: '邮箱', icon: 'mail', keyword: 'mail 邮件 收件箱'},
    calendar: {label: '日历', icon: 'calendar', keyword: 'calendar 课表 考试 日程'},
    todos: {label: '待办', icon: 'todo', keyword: 'todos 任务 待办事项'}
} as const

export type ArchivePage = keyof typeof pages

export function WindowBar({client, onAction}: {
    client: PluginClient;
    onAction: (action: () => Promise<void>) => void
}) {
    const dragArea = useRef<HTMLDivElement>(null)
    const [maximized, setMaximized] = useState(false)

    useEffect(() => {
        const area = dragArea.current!
        let active = true
        let changed = false
        const stop = client.window.onMaximizedChanged(value => {
            changed = true
            if (active) setMaximized(value)
        })
        void client.window.isMaximized().then(value => {
            if (active && !changed) setMaximized(value)
        }).catch(() => undefined)

        function publish() {
            const {x, y, width, height} = area.getBoundingClientRect()
            void client.window.setDragRegions([{x, y, width, height}]).catch(() => undefined)
        }

        const observer = new ResizeObserver(publish)
        observer.observe(area)
        return () => {
            active = false
            observer.disconnect()
            void stop.then(dispose => dispose(), () => undefined)
        }
    }, [client])

    const maximizeLabel = maximized ? '还原窗口' : '最大化'
    return <header className="archive-window">
        <div className="archive-identity" ref={dragArea}>
            <span className="archive-mark" aria-hidden="true"><span/><span/><span/></span>
            <span className="archive-wordmark">FduNav</span>
            <span className="archive-edition">校园档案终端</span>
        </div>
        <div className="archive-window-controls" aria-label="窗口控制"
             onMouseDown={event => {
                 if (event.button === 0) event.preventDefault()
             }}>
            <button type="button" className="window-button" aria-label="最小化" title="最小化"
                    onClick={() => onAction(client.window.minimize)}><Icon name="minimize"/></button>
            <button type="button" className="window-button" aria-label={maximizeLabel} title={maximizeLabel}
                    onClick={() => onAction(client.window.toggleMaximize)}><Icon
                name={maximized ? 'restore' : 'maximize'}/></button>
            <button type="button" className="window-button window-close" aria-label="关闭窗口" title="关闭窗口"
                    onClick={() => onAction(client.window.close)}><Icon name="close"/></button>
        </div>
    </header>
}

export function ArchiveIndex({
                                 canOpenPages,
                                 requiredTab,
                                 pluginPages,
                                 onPage,
                                 onPluginPage,
                                 onSettings,
                                 disabled = false
                             }: {
    canOpenPages: boolean; requiredTab: SettingsRequirement; pluginPages: readonly PluginPageLink[];
    onPage: (page: ArchivePage) => void; onPluginPage: (route: PluginPageRoute) => void;
    onSettings: (tab: SettingsTab) => void; disabled?: boolean
}) {
    const dialog = useRef<HTMLDialogElement>(null)
    const input = useRef<HTMLInputElement>(null)
    const [query, setQuery] = useState('')
    const term = query.trim().toLowerCase()
    const availablePages = canOpenPages ? (Object.keys(pages) as ArchivePage[]).filter(page => {
        const {label, keyword} = pages[page]
        return `${label} ${keyword}`.includes(term)
    }) : []
    const availablePlugins = canOpenPages ? pluginPages.filter(({title, pluginName, route}) =>
        `${title} ${pluginName} ${route}`.toLowerCase().includes(term)) : []
    const availableSettings = settingsTabs.filter(({id, label}) =>
        tabAllowed(id, requiredTab) && `设置 ${label} ${id}`.includes(term))

    function openIndex() {
        if (disabled) return
        const modal = dialog.current
        if (modal && !modal.open) modal.showModal()
        input.current?.focus()
    }

    useEffect(() => {
        function keyboard(event: KeyboardEvent) {
            const modal = dialog.current
            if (disabled || !modal || event.defaultPrevented || event.repeat || !(event.ctrlKey || event.metaKey) ||
                event.key.toLowerCase() !== 'k' || (document.querySelector('dialog:modal') && !modal.open)) return
            event.preventDefault()
            openIndex()
        }

        window.addEventListener('keydown', keyboard)
        return () => window.removeEventListener('keydown', keyboard)
    }, [disabled])

    function select(action: () => void) {
        dialog.current?.close()
        action()
    }

    if (disabled) return null

    return <>
        <button type="button" className="archive-index-trigger" aria-label="搜索"
                aria-keyshortcuts="Control+K Meta+K" onClick={openIndex}>
            <Icon name="search"/><span>搜索</span>
        </button>
        <dialog className="archive-index" aria-labelledby="archive-index-title" ref={dialog} onClose={() => {
            if (!dialog.current?.open) setQuery('')
        }}>
            <header className="archive-index-head">
                <div className="archive-index-title-group">
                    <span className="archive-code">INDEX / SEARCH</span>
                    <h2 id="archive-index-title">档案检索</h2>
                </div>
                <button type="button" className="archive-icon-button" aria-label="关闭搜索"
                        onClick={() => dialog.current?.close()}><Icon name="close"/></button>
            </header>
            <form className="archive-index-input" onSubmit={event => {
                event.preventDefault()
                if (!term) return
                const [page] = availablePages
                const [plugin] = availablePlugins
                const [setting] = availableSettings
                if (page) select(() => onPage(page))
                else if (plugin) select(() => onPluginPage(plugin.route))
                else if (setting) select(() => onSettings(setting.id))
            }}>
                <Icon name="search"/>
                <input type="search" ref={input} aria-label="输入功能名称" placeholder="输入栏目或设置名称"
                       value={query} onChange={event => setQuery(event.target.value)}/>
                <button type="submit" className="archive-icon-button" aria-label="打开第一个结果"
                        disabled={!term || (!availablePages.length && !availablePlugins.length && !availableSettings.length)}>
                    <Icon name="chevron"/>
                </button>
            </form>
            <div className="archive-index-results">
                {availablePages.map((page, index) => <button type="button" key={page}
                                                             onClick={() => select(() => onPage(page))}>
                    <span className="archive-index-code">NO.{String(index + 1).padStart(3, '0')}</span>
                    <Icon name={pages[page].icon}/>
                    <span className="archive-index-label">{pages[page].label}</span>
                    <span className="archive-index-arrow" aria-hidden="true">↗</span>
                </button>)}
                {availablePlugins.map((page, index) => <button type="button" key={page.route}
                                                               onClick={() => select(() => onPluginPage(page.route))}>
                    <span className="archive-index-code">EXT.{String(index + 1).padStart(2, '0')}</span>
                    <Icon name="panel"/>
                    <span className="archive-index-label">{page.title}</span>
                    <span className="archive-index-source">{page.pluginName}</span>
                    <span className="archive-index-arrow" aria-hidden="true">↗</span>
                </button>)}
                {availableSettings.map(({id, label, icon}, index) =>
                    <button type="button" key={id} onClick={() => select(() => onSettings(id))}>
                        <span className="archive-index-code">SYS.{String(index + 1).padStart(2, '0')}</span>
                        <Icon name={icon}/>
                        <span className="archive-index-label">设置 / {label}</span>
                        <span className="archive-index-arrow" aria-hidden="true">↗</span>
                    </button>)}
                {!availablePages.length && !availablePlugins.length && !availableSettings.length &&
                    <p role="status">没有找到匹配的功能。</p>}
            </div>
        </dialog>
    </>
}
