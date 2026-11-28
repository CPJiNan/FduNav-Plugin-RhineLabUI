import type {BuiltinPage} from '@host/shared/plugins'

export const rows = [
    {title: '综合服务', pages: ['dashboard', 'chat']},
    {title: '日程管理', pages: ['calendar', 'todos']},
    {title: '校园通信', pages: ['notices', 'mail']}
] as const satisfies ReadonlyArray<{title: string; pages: readonly BuiltinPage[]}>

export type Cell = {row: number; slot: number}
export function wrap(value: number, size: number) {
    return ((value % size) + size) % size
}

export function sectionAt({row, slot}: Cell) {
    const rowIndex = wrap(row, rows.length)
    const group = rows[rowIndex]
    const slotIndex = wrap(slot, group.pages.length)
    return {group, rowIndex, slotIndex, page: group.pages[slotIndex], number: rowIndex * group.pages.length + slotIndex + 1}
}
