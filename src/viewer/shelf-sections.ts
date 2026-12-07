import type {PluginPageLink} from '@host/shared/plugins'
import {type ArchivePage, pages} from '../Archive'
import {type SettingsTab, settingsTabs} from '../Settings'

export type PluginPageRoute = `plugin.${string}`

export type ShelfEntry =
    | { kind: 'page'; page: ArchivePage }
    | { kind: 'plugin'; route: PluginPageRoute; title: string }
    | { kind: 'setting'; tab: SettingsTab }

const featurePages = ['daily', 'dashboard', 'notices', 'chat', 'mail', 'calendar', 'todos'] as const

export type Cell = { row: number; slot: number }

function wrap(value: number, size: number) {
    return ((value % size) + size) % size
}

export function createSections(pluginPages: readonly PluginPageLink[]) {
    const rows: Array<{ title: string; entries: readonly ShelfEntry[] }> = [
        {title: '功能', entries: featurePages.map(page => ({kind: 'page', page}))}
    ]
    if (pluginPages.length) {
        rows.push({
            title: '插件',
            entries: pluginPages.map(page => ({kind: 'plugin', route: page.route, title: page.title}))
        })
    }
    rows.push({title: '设置', entries: settingsTabs.map(({id}) => ({kind: 'setting', tab: id}))})
    const settings = new Map(settingsTabs.map(item => [item.id, item]))
    const offsets = rows.map((_, index) =>
        rows.slice(0, index).reduce((total, group) => total + group.entries.length, 0))

    function entryMeta(entry: ShelfEntry) {
        if (entry.kind === 'page') {
            const {label, icon} = pages[entry.page]
            return {id: entry.page, label, icon: icon as string}
        }
        if (entry.kind === 'plugin') return {id: entry.route, label: entry.title, icon: 'panel'}
        const {label, icon} = settings.get(entry.tab)!
        return {id: entry.tab, label, icon: icon as string}
    }

    function entryKey(entry: ShelfEntry) {
        return `${entry.kind}:${entryMeta(entry).id}`
    }

    function sectionAt({row, slot}: Cell) {
        const rowIndex = wrap(row, rows.length)
        const group = rows[rowIndex]
        const slotIndex = wrap(slot, group.entries.length)
        return {
            group,
            rowIndex,
            slotIndex,
            entry: group.entries[slotIndex],
            number: offsets[rowIndex] + slotIndex + 1
        }
    }

    const cells = rows.flatMap((group, row) => group.entries.map((entry, slot) => ({
        row,
        slot,
        entry,
        meta: entryMeta(entry),
        number: offsets[row] + slot + 1
    })))
    const cellIndex = new Map(cells.map(item => [entryKey(item.entry), item]))

    function cellFor(rowIndex: number, slotIndex: number, from: Cell): Cell {
        const base = sectionAt(from)
        return {
            row: from.row + wrap(rowIndex - base.rowIndex, rows.length),
            slot: from.slot + slotIndex - base.slotIndex
        }
    }

    return {rows, cells, cellIndex, entryMeta, entryKey, sectionAt, cellFor}
}

export type ShelfSections = ReturnType<typeof createSections>
