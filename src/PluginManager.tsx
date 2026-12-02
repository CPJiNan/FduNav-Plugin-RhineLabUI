import {useEffect, useRef, useState} from 'react'
import type {PluginClient} from '@host/plugin-sdk'
import type {Result} from '@host/shared/accounts'
import type {PluginManifest, PluginState} from '@host/shared/plugins'
import {Icon} from '@host/renderer/src/Icon'
import './PluginManager.css'

export function PluginManager({client, onInstall}: { client: PluginClient; onInstall: () => void }) {
    const [state, setState] = useState<PluginState | null>(null)
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    const [restarting, setRestarting] = useState(false)
    const [pending, setPending] = useState<PluginManifest | null>(null)
    const dialog = useRef<HTMLDialogElement>(null)

    async function load() {
        setError('')
        try {
            const result = await client.plugins.get()
            if (result.ok) setState(result.data)
            else setError(result.error)
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : '无法读取插件列表。')
        }
    }

    useEffect(() => {
        void load()
    }, [client])

    useEffect(() => {
        if (pending) dialog.current?.showModal()
    }, [pending])

    async function mutate(action: () => Promise<Result<unknown>>) {
        if (busy || restarting) return
        setBusy(true)
        setError('')
        try {
            const result = await action()
            if (result.ok) {
                setRestarting(true)
                return
            }
            setError(result.error)
            setBusy(false)
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : '插件操作失败。')
            setBusy(false)
        }
    }

    const installed = state?.installed ?? []
    const enabled = installed.filter(item => item.enabled).length
    const application = state?.application ?? null

    return <section className="archive-plugins" aria-labelledby="archive-plugins-title">
        <header className="archive-plugins-head">
            <div>
                <h2 id="archive-plugins-title">插件</h2>
                <p>{state ? `已安装 ${installed.length} 个 · 启用 ${enabled} 个` : '正在读取…'}</p>
            </div>
            <button type="button" className="archive-icon-button" title="刷新" aria-label="刷新插件列表"
                    disabled={busy || restarting} onClick={() => void load()}>
                <Icon name="refresh"/>
            </button>
        </header>
        {error && <p className="archive-plugins-error" role="alert">{error}</p>}
        {restarting && <p className="archive-plugins-restart" role="status">正在重启界面…</p>}
        {!!state?.issues.length && <ul className="archive-plugins-issues">
            {state.issues.map((issue, index) => <li key={index}>{issue}</li>)}
        </ul>}
        {state && <ul className="archive-plugins-list">
            {installed.map(({manifest, enabled: on}) => {
                const current = application === manifest.id
                return <li key={manifest.id} className={`archive-plugin-card${on ? '' : ' is-disabled'}`}>
                    <div className="archive-plugin-card-head">
                        <strong>{manifest.name}</strong>
                        <small>v{manifest.version}</small>
                        {current && <span className="archive-plugin-tag">整窗界面</span>}
                        {!on && <span className="archive-plugin-tag is-off">已禁用</span>}
                    </div>
                    {manifest.description && <p className="archive-plugin-card-desc">{manifest.description}</p>}
                    <div className="archive-plugin-meta">
                        <span>{manifest.permissions.length} 项权限</span>
                        <span>{manifest.pages?.length ?? 0} 个页面</span>
                        <span>{manifest.views?.app ? '含整窗界面' : '无整窗界面'}</span>
                    </div>
                    <div className="archive-plugin-actions">
                        <button type="button" className="secondary-button" disabled={busy || restarting}
                                onClick={() => void mutate(() => client.plugins.setEnabled(manifest.id, !on))}>
                            {on ? '禁用' : '启用'}
                        </button>
                        {manifest.views?.app && on && !current &&
                            <button type="button" className="secondary-button" disabled={busy || restarting}
                                    onClick={() => void mutate(() => client.plugins.selectApplication(manifest.id))}>
                                使用整窗界面
                            </button>}
                        {current && <button type="button" className="secondary-button" disabled={busy || restarting}
                                            onClick={() => void mutate(() => client.plugins.selectApplication(null))}>
                            恢复默认界面
                        </button>}
                        <button type="button" className="secondary-button archive-plugin-remove"
                                disabled={busy || restarting} onClick={() => setPending(manifest)}>卸载
                        </button>
                    </div>
                </li>
            })}
        </ul>}
        <footer className="archive-plugins-foot">
            <button type="button" className="primary-button" disabled={busy || restarting} onClick={onInstall}>
                <Icon name="puzzle"/>安装 / 插件市场
            </button>
            <small>将重启到默认界面，可安装、更新或浏览插件市场。</small>
        </footer>
        {pending && <dialog className="archive-plugins-dialog" ref={dialog} aria-label="卸载插件"
                            onClose={() => setPending(null)}>
            <header>
                <strong>卸载 {pending.name}</strong>
                <button type="button" className="archive-icon-button" aria-label="关闭"
                        onClick={() => dialog.current?.close()}><Icon name="close"/></button>
            </header>
            <p>卸载后插件目录会被删除，操作完成后界面将重启。</p>
            <div className="archive-plugins-dialog-actions">
                <button type="button" className="secondary-button"
                        onClick={() => dialog.current?.close()}>取消
                </button>
                <button type="button" className="primary-button" onClick={() => {
                    setPending(null)
                    void mutate(() => client.plugins.remove(pending.id))
                }}>卸载
                </button>
            </div>
        </dialog>}
    </section>
}
