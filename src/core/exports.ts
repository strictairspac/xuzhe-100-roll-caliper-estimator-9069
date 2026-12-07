import type { DailyList, Handoff, Snapshot } from './types'
import { meta } from './workspace'

export function exportHandoff(run: Snapshot, handoff?: Handoff) {
  const text = JSON.stringify({ workspace: meta.title, run, handoff: handoff ?? null }, null, 2)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const anchor = Object.assign(document.createElement('a'), {
    href: url,
    download: meta.slug + '-' + run.id.slice(0, 8) + '.json',
  })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportDailyList(list: DailyList) {
  const payload = {
    workspace: meta.title,
    type: 'frozen-daily-list',
    listId: list.id,
    createdAt: list.at,
    frozenAt: list.frozenAt,
    target: list.target,
    slots: list.slots,
    entries: list.entries,
    readings: list.readings,
  }
  const text = JSON.stringify(payload, null, 2)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const day = list.frozenAt.slice(0, 10)
  const anchor = Object.assign(document.createElement('a'), {
    href: url,
    download: meta.slug + '-daily-list-' + day + '.json',
  })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
