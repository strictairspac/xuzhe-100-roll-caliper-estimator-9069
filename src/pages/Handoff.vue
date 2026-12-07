<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff } from '../core/exports'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const error = ref('')
const run = computed(() => app.state.runs.find(row => row.id === selected.value) ?? app.state.runs[0])
const signed = computed(() => app.state.handoffs.find(item => item.runId === run.value?.id))
const conflicts = computed(() => (app.state.dailyList ? [] : workspace.conflicts()))
const frozen = computed(() => app.state.dailyList)
function choose(id: string) {
  selected.value = id
  note.value = ''
  error.value = ''
}
function attemptSign() {
  error.value = workspace.sign(run.value.id, note.value)
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="检查输入快照和演算结论，签发并导出交接凭证。" />
    <section v-if="conflicts.length" class="panel conflict-panel" data-testid="sign-blocked">
      <h2>待签单已拦住</h2>
      <div v-for="group in conflicts" :key="group.itemId" class="conflict-item">
        <strong>{{ group.itemName }}</strong>
        <p class="feedback" style="margin:4px 0 0">{{ group.reason }}</p>
      </div>
      <p class="muted">两处及以上复量同时提交且结论不一致时，签发会被拦截。请先到「{{ meta.modules[5] }}」由复核员裁定采用版本并冻结当日清单。</p>
      <div class="actions action-row"><RouterLink class="app-link" to="/remeasure">前往{{ meta.modules[5] }} →</RouterLink></div>
    </section>
    <section v-if="frozen" class="panel" data-testid="frozen-banner">
      <div class="actions"><h2>当日清单已冻结</h2><StatusPill tone="good">{{ rowTime(frozen.frozenAt) }}</StatusPill></div>
      <p class="muted">清单含 {{ frozen.entries.length }} 条采用记录与 {{ frozen.readings.length }} 条复量读数；同批复量重跑不能新增清单或凭证。</p>
    </section>
    <div v-if="run" class="work-grid">
      <div class="result-stack">
        <section class="panel"><h2>演算历史</h2><div class="run-list">
          <button v-for="row in app.state.runs" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id" @click="choose(row.id)">
            <strong>{{ row.scenario }}</strong><small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 条输入</small>
          </button>
        </div></section>
        <section class="panel">
          <div class="actions"><h2>交接凭证</h2><StatusPill :tone="signed ? 'good' : 'neutral'">{{ signed ? '已签发' : '待签发' }}</StatusPill></div>
          <p v-if="signed" class="signed-note">{{ signed.note }}<br /><small>{{ rowTime(signed.at) }}</small></p>
          <label v-else class="field"><span>交接说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'" /></label>
          <div class="actions action-row">
            <AppButton v-if="!signed" primary :disabled="app.state.role !== 'reviewer' || conflicts.length > 0" @click="attemptSign">{{ meta.handoff }}</AppButton>
            <AppButton :disabled="!signed || app.state.role === 'reader'" @click="exportHandoff(run, signed)">导出凭证</AppButton>
          </div>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
          <p v-if="!signed && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
          <p v-else-if="!signed && conflicts.length" class="feedback">冲突未裁定，签发按钮已锁定。</p>
        </section>
      </div>
      <ResultPanel :result="run.result" />
    </div>
    <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
  </main>
</template>
