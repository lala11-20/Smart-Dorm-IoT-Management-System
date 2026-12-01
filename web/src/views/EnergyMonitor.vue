<template>
  <div>
    <div style="margin-bottom:12px; display:flex; gap:10px; align-items:center">
      <el-select v-model="selectedRoom" placeholder="选择房间查看趋势" style="width:200px" @change="drawChart">
        <el-option v-for="r in latest" :key="r.room_id" :label="r.buildingName + r.room_no" :value="r.room_id" />
      </el-select>
      <span style="color:#909399">今日用水量(m³) / 用电量(kWh)</span>
    </div>
    <el-row :gutter="16">
      <el-col :span="14">
        <el-card shadow="never" header="能耗趋势（按天累计）">
          <div ref="chart" style="height:320px"></div>
        </el-card>
      </el-col>
      <el-col :span="10">
        <el-card shadow="never" header="今日能耗一览">
          <el-table :data="latest" size="small" height="360">
            <el-table-column label="房间" width="100">
              <template #default="{ row }">{{ row.buildingName }}{{ row.room_no }}</template>
            </el-table-column>
            <el-table-column prop="water" label="水(m³)" />
            <el-table-column prop="electricity" label="电(kWh)" />
          </el-table>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import * as echarts from 'echarts'
import { monitorApi } from '@/api'

const latest = ref([])
const selectedRoom = ref('')
const chart = ref(null)

const loadLatest = async () => {
  const r = await monitorApi.energyLatest()
  if (r.status === 0) {
    latest.value = r.data
    if (!selectedRoom.value && latest.value.length) selectedRoom.value = latest.value[0].room_id
    drawChart()
  }
}
const drawChart = async () => {
  if (!selectedRoom.value || !chart.value) return
  const h = await monitorApi.energyHistory(selectedRoom.value)
  if (h.status !== 0) return
  const inst = echarts.init(chart.value)
  inst.setOption({
    tooltip: { trigger: 'axis' },
    legend: { data: ['用水', '用电'] },
    xAxis: { type: 'category', data: h.data.map(d => d.recorded_date) },
    yAxis: { type: 'value' },
    series: [
      { name: '用水', type: 'bar', data: h.data.map(d => d.water) },
      { name: '用电', type: 'bar', data: h.data.map(d => d.electricity) }
    ]
  })
}
onMounted(loadLatest)
</script>
