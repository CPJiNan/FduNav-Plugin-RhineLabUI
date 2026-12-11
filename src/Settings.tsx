import type {KeyboardEvent, ReactNode} from 'react'
import type {AccountState} from '@host/shared/accounts'
import type {MessagePreferences} from '@host/shared/message-preferences'
import {type BuiltinSetting, pluginApiVersion, type PluginManagerTab, type PluginPageLink} from '@host/shared/plugins'
import {AboutPanel} from '@host/renderer/src/AboutPanel'
import {AccountPanel} from '@host/renderer/src/AccountPanel'
import {DailySettingsPanel} from '@host/renderer/src/DailyReportPage'
import {GeneralPanel} from '@host/renderer/src/GeneralPanel'
import {Icon} from '@host/renderer/src/Icon'
import {LlmPanel} from '@host/renderer/src/LlmPanel'
import {MailPanel} from '@host/renderer/src/MailPanel'
import {MessagePreferencesPanel} from '@host/renderer/src/MessagePreferencesPanel'
import {NotificationSettingsPanel} from '@host/renderer/src/NotificationSettingsPanel'
import {PluginPanel} from '@host/renderer/src/plugins/PluginPanel'
import {emptyPluginState, PluginRuntime} from '@host/renderer/src/plugins/runtime'
import {ResearchPanel} from '@host/renderer/src/ResearchPanel'
import {SourcesPanel} from '@host/renderer/src/SourcesPanel'

export type SettingsTab = BuiltinSetting | 'plugins'
export type SettingsRequirement = 'account' | 'messages' | null

export const settingsTabs = [
    {id: 'general', label: '通用', icon: 'settings'},
    {id: 'daily', label: '日报', icon: 'news'},
    {id: 'notifications', label: '通知', icon: 'notices'},
    {id: 'account', label: '账号', icon: 'user'},
    {id: 'messages', label: '消息偏好', icon: 'tag'},
    {id: 'sources', label: '消息来源', icon: 'folder'},
    {id: 'llm', label: 'LLM', icon: 'processor'},
    {id: 'research', label: '旦挞', icon: 'cup'},
    {id: 'mail', label: '邮箱', icon: 'mail'},
    {id: 'plugins', label: '插件', icon: 'puzzle'},
    {id: 'about', label: '关于', icon: 'info'}
] as const satisfies readonly { id: SettingsTab; label: string; icon: string }[]

export function tabAllowed(tab: SettingsTab, required: SettingsRequirement) {
    return !required || tab === required || tab === 'account' || tab === 'plugins' || tab === 'about'
}

function sidebarRuntime(pluginPages: readonly PluginPageLink[]) {
    const runtime = new PluginRuntime(emptyPluginState)
    for (const page of pluginPages) {
        runtime.pages.set(page.route, {
            manifest: {
                apiVersion: pluginApiVersion,
                id: page.pluginId,
                name: page.pluginName,
                version: '',
                permissions: []
            },
            surface: page.route,
            entry: '',
            title: page.title,
            icon: page.icon
        })
    }
    return runtime
}

function GeneralSettingsPanel({pluginPages}: { pluginPages: readonly PluginPageLink[] }) {
    return <GeneralPanel runtime={sidebarRuntime(pluginPages)}/>
}

export function Settings({
                             tab,
                             requiredTab,
                             signedIn,
                             account,
                             pluginTab,
                             managerSequence,
                             pluginPages,
                             onTab,
                             onAccount,
                             onProfileChange
                         }: {
    tab: SettingsTab;
    requiredTab: SettingsRequirement;
    signedIn: boolean;
    account: AccountState | null;
    pluginTab: PluginManagerTab;
    managerSequence?: number;
    pluginPages: readonly PluginPageLink[];
    onTab: (tab: SettingsTab) => void;
    onAccount: (state: AccountState) => void;
    onProfileChange: (value: MessagePreferences) => void
}) {
    function navigateTabs(event: KeyboardEvent<HTMLButtonElement>) {
        const available = settingsTabs.filter(item => tabAllowed(item.id, requiredTab))
        const current = available.findIndex(item => item.id === tab)
        const offsets: Record<string, number> = {
            ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1, Home: -current, End: available.length - 1 - current
        }
        const offset = offsets[event.key]
        if (offset === undefined) return
        event.preventDefault()
        const next = available[(current + offset + available.length) % available.length].id
        onTab(next)
        document.getElementById(`archive-setting-${next}`)?.focus()
    }

    const panels: Record<SettingsTab, ReactNode> = {
        general: <GeneralSettingsPanel pluginPages={pluginPages}/>,
        daily: <DailySettingsPanel key={account?.username}/>,
        notifications: <NotificationSettingsPanel/>,
        account: <AccountPanel account={account} onChange={onAccount}/>,
        messages: <MessagePreferencesPanel key={account?.username} requiredProfile={signedIn}
                                           onChange={onProfileChange}/>,
        sources: <SourcesPanel active/>,
        llm: <LlmPanel key={account?.username} active/>,
        research: <ResearchPanel key={account?.username ?? 'signed-out'} active/>,
        mail: <MailPanel key={account?.username} active campusUsername={account?.username ?? undefined}/>,
        plugins: <PluginPanel initialTab={pluginTab} managerSequence={managerSequence}/>,
        about: <AboutPanel/>
    }

    return <section className="archive-settings" aria-label="设置">
        <div className="archive-settings-layout">
            <div className="archive-settings-tabs" role="tablist" aria-orientation="vertical" aria-label="设置分类">
                {settingsTabs.map(({id, label, icon}, index) => <button key={id} type="button" role="tab"
                                                                        id={`archive-setting-${id}`}
                                                                        aria-controls="archive-setting-panel"
                                                                        aria-selected={id === tab}
                                                                        disabled={!tabAllowed(id, requiredTab)}
                                                                        tabIndex={id === tab ? 0 : -1}
                                                                        onClick={() => onTab(id)}
                                                                        onKeyDown={navigateTabs}>
                    <span className="archive-setting-code">{String(index + 1).padStart(2, '0')}</span>
                    <Icon name={icon}/>
                    <span className="archive-setting-label">{label}</span>
                </button>)}
            </div>
            <section key={tab} id="archive-setting-panel" className="archive-settings-panel" role="tabpanel"
                     aria-labelledby={`archive-setting-${tab}`} tabIndex={0}>
                {tab === 'messages' && requiredTab === 'messages' && <h2>完善消息偏好</h2>}
                {panels[tab]}
            </section>
        </div>
    </section>
}
