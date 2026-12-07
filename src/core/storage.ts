import { meta } from './workspace'
import type { State } from './types'
import { seedRemeasurements } from '../domain/remeasure'

const key = meta.slug + ':workspace:v2'

export function readState(): State | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return
    if (!['operator', 'reviewer', 'reader'].includes(data.role)) return
    if (!Array.isArray(data.remeasurements)) data.remeasurements = []
    if (!('dailyList' in data)) data.dailyList = null
    if (data.dailyList !== null && (typeof data.dailyList !== 'object' || !Array.isArray(data.dailyList.entries))) return
    return data as State
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(key, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}

export { seedRemeasurements }
