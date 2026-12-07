import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState, seedRemeasurements } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import { buildRemeasurement, conflictingIds, detectConflicts, validateRemeasurement } from '../domain/remeasure'
import type {
  DailyList, Item, ListEntry, Parameters, Remeasurement, Role, Snapshot, State,
} from './types'

const TODAY_SLOTS = 1
const LONG_TARGET = 1.2

export function createWorkspace() {
  let current: State = readState() ?? {
    items: structuredClone(seedRecords),
    runs: [],
    handoffs: [],
    remeasurements: seedRemeasurements(),
    dailyList: null,
    role: 'operator',
  }
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run: Snapshot = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          result: evaluate(items, parameters),
        }
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      // 已冻结当日清单即视为复核员已裁定版本，冲突按清单采用结果解除；未冻结时一律拦住。
      const conflicts = current.dailyList ? [] : detectConflicts(current.remeasurements)
      if (conflicts.length) {
        return '待签单已拦住：' + conflicts.map(group => `${group.itemName}（${group.reason}）`).join('；') + ' 请先在当日清单中裁定采用版本。'
      }
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
    addRemeasurement(input: Parameters & { itemId: string; calibrated: boolean }) {
      if (current.role === 'reader') return '访客仅可查看已有复量留痕。'
      if (current.dailyList) return '当日清单已冻结，同批复量重跑不能再新增复量凭证。'
      const item = current.items.find(row => row.id === input.itemId)
      if (!item) return '请选择要复量的盘卷。'
      const parsed = {
        itemId: input.itemId,
        outerX: Number(input.outerX),
        outerY: Number(input.outerY),
        coreX: Number(input.coreX),
        coreY: Number(input.coreY),
        thickness: Number(input.thickness),
        trim: Number(input.trim),
        target: Number(input.target),
        diameterError: Number(input.diameterError),
        thicknessError: Number(input.thicknessError),
        calibrated: Boolean(input.calibrated),
      }
      const error = validateRemeasurement(parsed)
      if (error) return error
      const remeasurement = buildRemeasurement({ ...parsed, itemName: item.name })
      return commit({ ...current, remeasurements: [remeasurement, ...current.remeasurements] })
    },
    conflicts() {
      return detectConflicts(current.remeasurements)
    },
    blockedIds() {
      return conflictingIds(current.remeasurements)
    },
    generateDailyList(selectedIds: string[]) {
      if (current.role !== 'reviewer') return '请切换到复核员后生成当日清单。'
      if (current.dailyList) return '当日清单已冻结，同批复量重跑不能新增清单。'
      const chosen = current.remeasurements.filter(row => selectedIds.includes(row.id))
      if (!chosen.length) return '请至少选择一条复量留痕进入当日清单。'
      const conflictSet = conflictingIds(current.remeasurements)
      const pickedGroups = new Set<string>()
      for (const row of chosen) {
        if (conflictSet.has(row.id)) {
          if (pickedGroups.has(row.itemId)) {
            return `${row.itemName} 存在相互冲突的多版复量，同一卷只能采用一版，请取消其余版本。`
          }
          pickedGroups.add(row.itemId)
        }
      }
      const entries: ListEntry[] = chosen.map(row => ({
        itemId: row.itemId,
        itemName: row.itemName,
        remeasureId: row.id,
        at: row.at,
        verdict: row.verdict,
        outerX: row.outerX,
        outerY: row.outerY,
        coreX: row.coreX,
        coreY: row.coreY,
        thickness: row.thickness,
        center: row.center,
        low: row.low,
        high: row.high,
        target: row.target,
      }))
      const readings = current.remeasurements
        .filter(row => new Set(entries.map(entry => entry.remeasureId)).has(row.id))
        .map(row => structuredClone(row))
      const list: DailyList = {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        frozenAt: new Date().toISOString(),
        target: LONG_TARGET,
        slots: TODAY_SLOTS,
        entries,
        readings,
      }
      return commit({ ...current, dailyList: list })
    },
    chosenRemeasurements(): Remeasurement[] {
      if (!current.dailyList) return []
      const ids = new Set(current.dailyList.entries.map(entry => entry.remeasureId))
      return current.dailyList.readings.filter(row => ids.has(row.id))
    },
  }
}

export const workspace = createWorkspace()
