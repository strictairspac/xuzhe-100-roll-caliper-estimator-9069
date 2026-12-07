<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import { scenarios } from '../domain/controls'
import { verdictLabel } from '../domain/remeasure'
import { exportDailyList } from '../core/exports'
import type { InputValue, Remeasurement } from '../core/types'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const longStrip = scenarios.find(scenario => scenario.name === '长片排产') ?? scenarios[0]

const blank = () => ({
  itemId: 'R5',
  outerX: 56, outerY: 56, coreX: 53, coreY: 53,
  thickness: 170, trim: 0.18,
  target: Number(longStrip.values.target),
  diameterError: Number(longStrip.values.diameterError),
  thicknessError: Number(longStrip.values.thicknessError),
  calibrated: true,
})
const form = ref<Record<string, InputValue | boolean>>(blank())
const error = ref('')
const chosen = ref<string[]>([])
const listError = ref('')

const isReviewer = computed(() => app.state.role === 'reviewer')
const frozen = computed(() => app.state.dailyList)
const conflicts = computed(() => workspace.conflicts())
const blocked = computed(() => workspace.blockedIds())
const selectedItem = computed(() => app.state.items.find(item => item.id === form.value.itemId))

function prefill(itemId: string) {
  const item = app.state.items.find(row => row.id === itemId)
  if (!item) return
  form.value = {
    ...form.value,
    itemId,
    outerX: Number(item.values.outerX), outerY: Number(item.values.outerY),
    coreX: Number(item.values.coreX), coreY: Number(item.values.coreY),
    thickness: Number(item.values.thickness), trim: Number(item.values.trim),
  }
}
function submitRemeasure() {
  error.value = workspace.addRemeasurement(form.value as never)
}
function toggleChosen(id: string) {
  chosen.value = chosen.value.includes(id)
    ? chosen.value.filter(value => value !== id)
    : [...chosen.value, id]
}
function generate() {
  listError.value = workspace.generateDailyList(chosen.value)
}
function verdictTone(row: Remeasurement) {
  return row.verdict === 'ready' ? 'good' : row.verdict === 'borderline' ? 'warn' : 'neutral'
}
const entryCount = computed(() => frozen.value?.entries.length ?? 0)
const fillsSheet = computed(() => (frozen.value ? entryCount.value >= frozen.value.slots : false))
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[5]" hint="每次复量留痕、校准有效方可入册；复核员据此生成并冻结当日清单，冲突未裁定前签发会被拦住。" />

    <!-- 已冻结的当日清单 -->
    <section v-if="frozen" class="panel frozen-panel" data-testid="frozen-list">
      <div class="actions">
        <h2>当日清单 · 已冻结</h2>
        <StatusPill tone="good">冻结于 {{ rowTime(frozen.frozenAt) }}</StatusPill>
      </div>
      <p>清单与读数已冻结，同批复量重跑不能新增清单或凭证。本张长片工作单需 {{ frozen.target }} m，共 {{ frozen.slots }} 条，
        当前排入 {{ entryCount }} 条，<strong :class="fillsSheet ? 'ok-text' : 'warn-text'">{{ fillsSheet ? '已排满当天工作单' : '尚未排满' }}</strong>。</p>
      <div class="table-scroll">
        <table aria-label="冻结当日清单">
          <thead><tr>
            <th scope="col">盘卷</th><th scope="col">采用读数</th><th scope="col">判定</th>
            <th scope="col">点估计 (m)</th><th scope="col">保守区间 (m)</th><th scope="col">留痕时间</th>
          </tr></thead>
          <tbody>
            <tr v-for="entry in frozen.entries" :key="entry.remeasureId">
              <th scope="row">{{ entry.itemName }}</th>
              <td>外径 {{ entry.outerX }} / {{ entry.outerY }} mm · 卷芯 {{ entry.coreX }} / {{ entry.coreY }} mm · {{ entry.thickness }} μm</td>
              <td><StatusPill :tone="entry.verdict === 'ready' ? 'good' : 'warn'">{{ verdictLabel[entry.verdict] }}</StatusPill></td>
              <td>{{ entry.center.toFixed(2) }}</td>
              <td>{{ entry.low.toFixed(2) }}–{{ entry.high.toFixed(2) }}</td>
              <td>{{ rowTime(entry.at) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="muted">冻结快照含 {{ frozen.readings.length }} 条复量读数，与清单一并封存，导出后可离线核对。</p>
      <div class="actions action-row">
        <AppButton :disabled="app.state.role === 'reader'" @click="exportDailyList(frozen)">导出冻结清单 JSON</AppButton>
      </div>
    </section>

    <div v-else class="work-grid">
      <!-- 复量录入 -->
      <form class="panel" novalidate @submit.prevent="submitRemeasure">
        <h2>复量留痕</h2>
        <label class="field"><span>盘卷</span>
          <select :value="form.itemId" :disabled="app.state.role === 'reader'" @change="prefill(($event.target as HTMLSelectElement).value)">
            <option v-for="item in app.state.items" :key="item.id" :value="item.id">{{ item.name }}（{{ item.id }}）</option>
          </select>
        </label>
        <div class="form-grid compact">
          <label v-for="key in ['outerX','outerY','coreX','coreY']" :key="key" class="field">
            <span>{{ { outerX: '外卷径甲向', outerY: '外卷径乙向', coreX: '卷芯外径甲向', coreY: '卷芯外径乙向' }[key] }}<small>mm</small></span>
            <input v-model.number="form[key]" type="number" step="0.1" :disabled="app.state.role === 'reader'" />
          </label>
          <label class="field"><span>膜与底纸合计厚度<small>μm</small></span>
            <input v-model.number="form.thickness" type="number" step="1" :disabled="app.state.role === 'reader'" /></label>
          <label class="field"><span>须去掉的首尾合计<small>m</small></span>
            <input v-model.number="form.trim" type="number" step="0.01" :disabled="app.state.role === 'reader'" /></label>
          <label class="field"><span>所需连续片长<small>m</small></span>
            <input v-model.number="form.target" type="number" step="0.1" :disabled="app.state.role === 'reader'" /></label>
          <label class="field"><span>单次卡尺余量<small>mm</small></span>
            <input v-model.number="form.diameterError" type="number" step="0.1" :disabled="app.state.role === 'reader'" /></label>
          <label class="field"><span>材料厚度余量<small>μm</small></span>
            <input v-model.number="form.thicknessError" type="number" step="1" :disabled="app.state.role === 'reader'" /></label>
        </div>
        <label class="checkline"><input v-model="form.calibrated" type="checkbox" :disabled="app.state.role === 'reader'" />
          卡尺校准有效（校准未通过的复量不予留痕）</label>
        <p v-if="selectedItem" class="muted">台账当前值：外径 {{ selectedItem.values.outerX }} / {{ selectedItem.values.outerY }} mm，
          卷芯 {{ selectedItem.values.coreX }} / {{ selectedItem.values.coreY }} mm，膜厚 {{ selectedItem.values.thickness }} μm。</p>
        <div class="actions action-row">
          <AppButton primary type="submit" :disabled="app.state.role === 'reader'">提交复量留痕</AppButton>
        </div>
        <p v-if="error" class="feedback" role="alert">{{ error }}</p>
      </form>

      <!-- 留痕列表与清单生成 -->
      <div class="result-stack">
        <section v-if="conflicts.length" class="panel conflict-panel" data-testid="conflict-banner">
          <h2>待裁定冲突</h2>
          <div v-for="group in conflicts" :key="group.itemId" class="conflict-item">
            <strong>{{ group.itemName }}</strong>
            <p class="feedback" style="margin:4px 0 0">{{ group.reason }}</p>
          </div>
          <p class="muted">两处及以上复量同时提交后，待签单会拦住并说明冲突；由复核员在下方选定一版进入当日清单。</p>
        </section>

        <section class="panel">
          <div class="actions"><h2>复量留痕（{{ app.state.remeasurements.length }}）</h2>
            <StatusPill v-if="conflicts.length" tone="warn">{{ conflicts.length }} 卷待裁定</StatusPill>
            <StatusPill v-else tone="good">无冲突</StatusPill>
          </div>
          <div v-if="!app.state.remeasurements.length" class="empty">还没有复量留痕。</div>
          <ul v-else class="remeasure-list">
            <li v-for="row in app.state.remeasurements" :key="row.id" :class="{ blocked: blocked.has(row.id) }">
              <label v-if="isReviewer" class="pick-row">
                <input type="checkbox" :checked="chosen.includes(row.id)" @change="toggleChosen(row.id)" />
                <span>
                  <strong>{{ row.itemName }}</strong>
                  <small>{{ rowTime(row.at) }} · 外径 {{ row.outerX }}/{{ row.outerY }} mm · 校准{{ row.calibrated ? '有效' : '无效' }}</small>
                </span>
                <StatusPill :tone="verdictTone(row)">{{ verdictLabel[row.verdict] }}</StatusPill>
              </label>
              <div v-else class="pick-row static">
                <span>
                  <strong>{{ row.itemName }}</strong>
                  <small>{{ rowTime(row.at) }} · 外径 {{ row.outerX }}/{{ row.outerY }} mm · 校准{{ row.calibrated ? '有效' : '无效' }}</small>
                </span>
                <StatusPill :tone="verdictTone(row)">{{ verdictLabel[row.verdict] }}</StatusPill>
              </div>
              <small class="muted">点估 {{ row.center.toFixed(2) }} m · 区间 {{ row.low.toFixed(2) }}–{{ row.high.toFixed(2) }} m · 需 {{ row.target }} m</small>
            </li>
          </ul>
        </section>

        <section class="panel">
          <h2>生成当日清单</h2>
          <p class="muted">长片工作单需 {{ longStrip.values.target }} m、共 1 条；当天排产中仅本卷可分配给这条长片。复核员勾选采用的复量版本；同一冲突卷只能选一版，临界卷不得错报为可排。</p>
          <div class="actions action-row">
            <AppButton primary :disabled="!isReviewer || !chosen.length" @click="generate">生成并冻结当日清单</AppButton>
            <span v-if="!isReviewer" class="muted">请切换到复核员生成清单。</span>
          </div>
          <p v-if="listError" class="feedback" role="alert">{{ listError }}</p>
        </section>
      </div>
    </div>
  </main>
</template>
