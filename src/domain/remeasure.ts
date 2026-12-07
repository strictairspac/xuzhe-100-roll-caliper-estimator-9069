import type { ConflictGroup, Remeasurement, RemeasureVerdict } from '../core/types'

export type RemeasureInput = {
  itemId: string
  itemName: string
  outerX: number
  outerY: number
  coreX: number
  coreY: number
  thickness: number
  trim: number
  target: number
  diameterError: number
  thicknessError: number
  calibrated: boolean
}

function continuous(outerX: number, outerY: number, coreX: number, coreY: number, thickness: number, trim: number) {
  return Math.max(0, Math.PI * (outerX * outerY - coreX * coreY) / (4 * thickness) - trim)
}

export function verdictOf(low: number, high: number, target: number): RemeasureVerdict {
  if (low + 1e-9 >= target) return 'ready'
  if (high + 1e-9 >= target) return 'borderline'
  return 'short'
}

export const verdictLabel: Record<RemeasureVerdict, string> = {
  ready: '可排',
  borderline: '临界',
  short: '不足',
}

export function buildRemeasurement(input: RemeasureInput): Remeasurement {
  const { outerX, outerY, coreX, coreY, thickness, trim, target, diameterError, thicknessError } = input
  const center = continuous(outerX, outerY, coreX, coreY, thickness, trim)
  const low = continuous(Math.max(0, outerX - diameterError), Math.max(0, outerY - diameterError),
    coreX + diameterError, coreY + diameterError, thickness + thicknessError, trim)
  const high = continuous(outerX + diameterError, outerY + diameterError,
    Math.max(0, coreX - diameterError), Math.max(0, coreY - diameterError),
    Math.max(1, thickness - thicknessError), trim)
  return {
    id: crypto.randomUUID(),
    itemId: input.itemId,
    itemName: input.itemName,
    at: new Date().toISOString(),
    outerX, outerY, coreX, coreY, thickness, trim,
    target, diameterError, thicknessError,
    calibrated: input.calibrated,
    center, low, high,
    verdict: verdictOf(low, high, target),
  }
}

export function validateRemeasurement(input: Omit<RemeasureInput, 'itemName'>): string {
  const numbers = [input.outerX, input.outerY, input.coreX, input.coreY, input.thickness, input.trim, input.target]
  if (numbers.some(value => !Number.isFinite(value))) return '请填写全部读数和所需片长。'
  if (input.coreX < 5 || input.coreY < 5) return '卷芯外径须不小于 5 mm。'
  if (input.outerX < input.coreX || input.outerY < input.coreY) return '外卷径须不小于同向卷芯外径。'
  if (input.outerX > 500 || input.outerY > 500) return '外卷径超出 500 mm 量程。'
  if (input.thickness < 20 || input.thickness > 1200) return '膜厚应在 20–1200 μm 之间。'
  if (input.trim < 0 || input.trim > 50) return '首尾去除长度应在 0–50 m 之间。'
  if (input.target <= 0) return '所需连续片长须大于零。'
  if (input.diameterError < 0 || input.thicknessError < 0) return '卡尺余量和厚度余量不能为负。'
  if (!input.itemId) return '请选择要复量的盘卷。'
  if (!input.calibrated) return '卡尺校准未通过，本次复量不能留痕入册。'
  return ''
}

/** 同一卷存在两次及以上留痕复量，且判定不一致（如一次临界、一次可排）时即为冲突。 */
export function detectConflicts(remeasurements: Remeasurement[]): ConflictGroup[] {
  const groups = new Map<string, Remeasurement[]>()
  for (const row of remeasurements) {
    const list = groups.get(row.itemId) ?? []
    list.push(row)
    groups.set(row.itemId, list)
  }
  const conflicts: ConflictGroup[] = []
  for (const [itemId, list] of groups) {
    if (list.length < 2) continue
    const verdicts = new Set(list.map(row => row.verdict))
    if (verdicts.size > 1) {
      conflicts.push({
        itemId,
        itemName: list[0].itemName,
        ids: list.map(row => row.id),
        reason: `同一卷的 ${list.length} 次复量结论不一致：${[...verdicts].map(v => verdictLabel[v]).join('、')}，需复核员裁定采用哪一版。`,
      })
    }
  }
  return conflicts
}

export function conflictingIds(remeasurements: Remeasurement[]): Set<string> {
  const ids = new Set<string>()
  for (const group of detectConflicts(remeasurements)) {
    for (const id of group.ids) ids.add(id)
  }
  return ids
}

/** 当天演练：象牙透光膜（R5）上午 56.0 判临界、午后新尺 56.4 判可排，两次校准均有效。 */
export function seedRemeasurements(): Remeasurement[] {
  const today = new Date()
  const stamp = (hour: number, minute: number) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate(), hour, minute, 0, 0)
    return date.toISOString()
  }
  const base = {
    itemId: 'R5',
    itemName: '象牙透光膜',
    coreX: 53,
    coreY: 53,
    thickness: 170,
    trim: 0.18,
    target: 1.2,
    diameterError: 0.25,
    thicknessError: 5,
    calibrated: true,
  }
  const morning = buildRemeasurement({ ...base, outerX: 56, outerY: 56 })
  const afternoon = buildRemeasurement({ ...base, outerX: 56.4, outerY: 56.4 })
  morning.id = 'seed-remeasure-morning'
  morning.at = stamp(10, 12)
  afternoon.id = 'seed-remeasure-afternoon'
  afternoon.at = stamp(14, 37)
  return [morning, afternoon]
}
