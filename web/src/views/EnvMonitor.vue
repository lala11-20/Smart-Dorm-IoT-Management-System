<template>
  <div>
    <div style="margin-bottom:12px; display:flex; gap:10px; align-items:center">
      <el-select v-model="selectedRoom" placeholder="选择房间查看趋势" style="width:200px" @change="drawChart">
        <el-option v-for="r in latest" :key="r.room_id" :label="r.buildingName + r.room_no" :value="r.room_id" />
      </el-select>
      <span style="color:#909399">每房间最新一条环境读数</span>
    </div>
    <el-row :gutter="16">
      <el-col :span="14">
        <el-card shadow="never" header="温湿度 / 空气质量趋势（24h）">
          <div ref="chart" style="height:320px"></div>
        </el-card>
      </el-col>
      <el-col :span="10">
        <el-card shadow="never" header="实时环境一览">
          <el-table :data="latest" size="small" height="360">
            <el-table-column label="房间" width="100">
              <template #default="{ row }">{{ row.buildingName }}{{ row.room_no }}</template>
            </el-table-column>
            <el-table-column prop="temperature" label="温度℃" />
            <el-table-column prop="humidity" label="湿度%" />
            <el-table-column prop="pm25" label="PM2.5" />
            <el-table-column prop="co2" label="CO₂" />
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
  const r = await monitorApi.envLatest()
  if (r.status === 0) {
    latest.value = r.data
    if (!selectedRoom.value && latest.value.length) selectedRoom.value = latest.value[0].room_id
    drawChart()
  }
}
const drawChart = async () => {
  if (!selectedRoom.value || !chart.value) return
  const h = await monitorApi.envHistory(selectedRoom.value, 24)
  if (h.status !== 0) return
  const times = h.data.map(d => (d.recorded_at || '').slice(11, 16))
  const inst = echarts.init(chart.value)
  inst.setOption({
    tooltip: { trigger: 'axis' },
    legend: { data: ['温度', '湿度', 'PM2.5', 'CO₂'] },
    xAxis: { type: 'category', data: times },
    yAxis: { type: 'value' },
    series: [
      { name: '温度', type: 'line', smooth: true, data: h.data.map(d => d.temperature) },
      { name: '湿度', type: 'line', smooth: true, data: h.data.map(d => d.humidity) },
      { name: 'PM2.5', type: 'line', smooth: true, data: h.data.map(d => d.pm25) },
      { name: 'CO₂', type: 'line', smooth: true, data: h.data.map(d => d.co2) }
    ]
  })
}
onMounted(loadLatest)
</script>
