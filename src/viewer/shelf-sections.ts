import type {BuiltinPage} from '@host/shared/plugins'
import {pages} from '../Archive'
import {type SettingsTab, settingsTabs} from '../Settings'

export type ShelfEntry =
    | { kind: 'page'; page: BuiltinPage }
    | { kind: 'setting'; tab: SettingsTab }

const featurePages = ['dashboard', 'notices', 'chat', 'mail', 'calendar', 'todos'] as const

export const rows: ReadonlyArray<{ title: string; entries: readonly ShelfEntry[] }> = [
    {
        title: '功能',
        entries: featurePages.map(page => ({kind: 'page', page}))
    },
    {
        title: '设置',
        entries: settingsTabs.map(({id}) => ({kind: 'setting', tab: id}))
    }
]

const settings = new Map(settingsTabs.map(item => [item.id, item]))

export function entryMeta(entry: ShelfEntry) {
    if (entry.kind === 'page') {
        const {label, icon} = pages[entry.page]
        return {id: entry.page, label, icon}
    }
    const {label, icon} = settings.get(entry.tab)!
    return {id: entry.tab, label, icon}
}

export function entryKey(entry: ShelfEntry) {
    return `${entry.kind}:${entryMeta(entry).id}`
}

export type Cell = { row: number; slot: number }

export function wrap(value: number, size: number) {
    return ((value % size) + size) % size
}

const offsets = rows.map((_, index) =>
    rows.slice(0, index).reduce((total, group) => total + group.entries.length, 0))

export function sectionAt({row, slot}: Cell) {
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

export const cells = rows.flatMap((group, row) => group.entries.map((entry, slot) => ({
    row,
    slot,
    entry,
    meta: entryMeta(entry),
    number: offsets[row] + slot + 1
})))

export function cellFor(rowIndex: number, slotIndex: number, from: Cell): Cell {
    const base = sectionAt(from)
    return {
        row: from.row + wrap(rowIndex - base.rowIndex, rows.length),
        slot: from.slot + slotIndex - base.slotIndex
    }
}
