<template>
  <div>
    <!-- 统计卡片 -->
    <el-row :gutter="16">
      <el-col :span="4" v-for="c in cards" :key="c.label">
        <el-card shadow="hover" class="stat">
          <div class="stat-num" :style="{ color: c.color }">{{ c.value ?? 0 }}</div>
          <div class="stat-label">{{ c.label }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="16" style="margin-top:16px">
      <!-- 环境/能耗概览 -->
      <el-col :span="8">
        <el-card shadow="never" header="环境概览（近1小时均值）">
          <div class="kv"><span>平均温度</span><b>{{ fmt(env.avgTemp, 1) }} ℃</b></div>
          <div class="kv"><span>平均湿度</span><b>{{ fmt(env.avgHum, 1) }} %</b></div>
          <div class="kv"><span>平均 PM2.5</span><b>{{ fmt(env.avgPm, 0) }} μg/m³</b></div>
          <div class="kv"><span>平均 CO₂</span><b>{{ fmt(env.avgCo2, 0) }} ppm</b></div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card shadow="never" header="今日能耗（全校累计）">
          <div class="kv"><span>用水量</span><b>{{ fmt(energy.water, 1, '0') }} m³</b></div>
          <div class="kv"><span>用电量</span><b>{{ fmt(energy.electricity, 1, '0') }} kWh</b></div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card shadow="never" header="快捷入口">
          <el-button type="primary" @click="go('/alerts')">处理告警 ({{ summary.alertCount }})</el-button><br/><br/>
          <el-button type="warning" @click="go('/repairs')">待办报修 ({{ summary.repairCount }})</el-button><br/><br/>
          <el-button type="success" @click="go('/payments')">欠费账单 ({{ summary.unpaidCount }})</el-button>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="16" style="margin-top:16px">
      <el-col :span="14">
        <el-card shadow="never" header="1 号宿舍楼 101 室 · 温湿度趋势（24h）">
          <div ref="chart" style="height:280px"></div>
        </el-card>
      </el-col>
      <el-col :span="10">
        <el-card shadow="never" header="最新告警">
          <el-table :data="recentAlerts" size="small" max-height="280">
            <el-table-column prop="type" label="类型" width="100" />
            <el-table-column label="位置" width="130">
              <template #default="{ row }">{{ row.buildingName || '' }}{{ row.room_no || '' }}</template>
            </el-table-column>
            <el-table-column prop="message" label="说明" show-overflow-tooltip />
            <el-table-column prop="level" label="等级" width="80">
              <template #default="{ row }">
                <el-tag :type="row.level === 'danger' ? 'danger' : row.level === 'warning' ? 'warning' : 'info'" size="small">{{ row.level }}</el-tag>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted, reactive, computed } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import * as echarts from 'echarts'
import { dashboardApi, monitorApi } from '@/api'

const router = useRouter()
const summary = reactive({ buildingCount: 0, roomCount: 0, studentCount: 0, alertCount: 0, repairCount: 0, unpaidCount: 0 })
const env = reactive({})
const energy = reactive({})
const recentAlerts = ref([])
const chart = ref(null)

// 安全格式化：后端 MySQL 聚合值(AVG/SUM)可能是字符串，先转 Number 再 toFixed，
// 直接对字符串调 .toFixed() 会抛 TypeError 导致整个页面渲染中断(表现为数据全是 0)。
const fmt = (v, digits = 1, fallback = '-') => {
  if (v === null || v === undefined || v === '') return fallback
  const n = Number(v)
  return Number.isNaN(n) ? fallback : n.toFixed(digits)
}

const cards = computed(() => [
  { label: '宿舍楼', value: summary.buildingCount, color: '#409eff' },
  { label: '房间', value: summary.roomCount, color: '#67c23a' },
  { label: '在读学生', value: summary.studentCount, color: '#e6a23c' },
  { label: '待处理告警', value: summary.alertCount, color: '#f56c6c' },
  { label: '待办报修', value: summary.repairCount, color: '#e6a23c' },
  { label: '欠费账单', value: summary.unpaidCount, color: '#909399' }
])

const go = (p) => router.push(p)

function renderChart(rows) {
  if (!chart.value) return
  const times = (rows || []).map(r => (r.recorded_at || '').slice(11, 16))
  const temps = (rows || []).map(r => r.temperature)
  const hums = (rows || []).map(r => r.humidity)
  const inst = echarts.init(chart.value)
  inst.setOption({
    tooltip: { trigger: 'axis' },
    legend: { data: ['温度', '湿度'] },
    xAxis: { type: 'category', data: times },
    yAxis: { type: 'value' },
    series: [
      { name: '温度', type: 'line', smooth: true, data: temps },
      { name: '湿度', type: 'line', smooth: true, data: hums }
    ]
  })
}

onMounted(async () => {
  // 汇总与趋势图各自独立处理，任何一个失败都不影响另一个
  try {
    const res = await dashboardApi.summary()
    if (res && res.status === 0 && res.data) {
      Object.assign(summary, res.data)
      Object.assign(env, res.data.env || {})
      Object.assign(energy, res.data.energy || {})
      recentAlerts.value = res.data.recentAlerts || []
    } else {
      ElMessage.error((res && res.message) || '大屏数据加载失败')
    }
  } catch (e) {
    ElMessage.error('大屏数据请求失败：' + (e && e.message ? e.message : e))
  }

  try {
    const h = await monitorApi.envHistory(1, 24)
    if (h && h.status === 0) renderChart(h.data)
  } catch (e) {
    console.warn('趋势图加载失败', e)
  }
})
</script>

<style scoped>
.stat { text-align: center; }
.stat-num { font-size: 28px; font-weight: bold; }
.stat-label { color: #909399; margin-top: 4px; }
.kv { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px dashed #eee; }
.kv b { color: #303133; }
</style>
