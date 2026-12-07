export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type PlotBlock = { x: number; y: number; width: number; height: number; label?: string; tone?: Tone }
export type PlotPath = { points: [number, number][]; tone?: Tone; color?: string; filled?: boolean }
export type PlotLayout = { width: number; height: number; blocks?: PlotBlock[]; paths?: PlotPath[] }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack'; layout?: PlotLayout }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; result: Result }
export type Handoff = { runId: string; at: string; note: string }
export type RemeasureVerdict = 'ready' | 'borderline' | 'short'
export type Remeasurement = {
  id: string
  itemId: string
  itemName: string
  at: string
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
  center: number
  low: number
  high: number
  verdict: RemeasureVerdict
}
export type ConflictGroup = { itemId: string; itemName: string; ids: string[]; reason: string }
export type ListEntry = {
  itemId: string
  itemName: string
  remeasureId: string
  at: string
  verdict: RemeasureVerdict
  outerX: number
  outerY: number
  coreX: number
  coreY: number
  thickness: number
  center: number
  low: number
  high: number
  target: number
}
export type DailyList = {
  id: string
  at: string
  frozenAt: string
  target: number
  slots: number
  entries: ListEntry[]
  readings: Remeasurement[]
}
export type State = {
  items: Item[]
  runs: Snapshot[]
  handoffs: Handoff[]
  remeasurements: Remeasurement[]
  dailyList: DailyList | null
  role: Role
}
