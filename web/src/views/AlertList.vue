<template>
  <div>
    <div style="margin-bottom:12px; display:flex; gap:10px">
      <el-select v-model="statusFilter" placeholder="状态" clearable style="width:160px" @change="load">
        <el-option label="待处理" value="open" />
        <el-option label="已处理" value="resolved" />
      </el-select>
      <el-select v-model="typeFilter" placeholder="类型" clearable style="width:160px" @change="load">
        <el-option v-for="t in types" :key="t" :label="t" :value="t" />
      </el-select>
    </div>
    <el-table :data="list" border>
      <el-table-column prop="type" label="类型" width="120" />
      <el-table-column label="位置" width="130">
        <template #default="{ row }">{{ row.buildingName }}{{ row.room_no }}</template>
      </el-table-column>
      <el-table-column prop="message" label="说明" />
      <el-table-column prop="level" label="等级" width="90">
        <template #default="{ row }">
          <el-tag :type="row.level === 'danger' ? 'danger' : row.level === 'warning' ? 'warning' : 'info'" size="small">{{ row.level }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="status" label="状态" width="90">
        <template #default="{ row }">
          <el-tag :type="row.status === 'open' ? 'danger' : 'success'" size="small">{{ row.status === 'open' ? '待处理' : '已处理' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="created_at" label="时间" width="170" />
      <el-table-column label="操作" width="100">
        <template #default="{ row }">
          <el-button v-if="row.status === 'open'" size="small" type="primary" @click="resolve(row)">处理</el-button>
          <span v-else style="color:#909399">—</span>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { alertApi } from '@/api'

const list = ref([])
const statusFilter = ref('')
const typeFilter = ref('')
const types = ['火灾预警', '违规用电', '夜不归宿', '长时间滞留']

const load = async () => {
  const params = {}
  if (statusFilter.value) params.status = statusFilter.value
  if (typeFilter.value) params.type = typeFilter.value
  const r = await alertApi.list(params)
  if (r.status === 0) list.value = r.data
}
const resolve = async (row) => {
  const r = await alertApi.resolve(row.id, '管理员')
  if (r.status === 0) { ElMessage.success('已处理'); load() }
}
onMounted(load)
</script>
