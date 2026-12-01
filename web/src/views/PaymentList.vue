<template>
  <div>
    <div style="margin-bottom:12px; display:flex; gap:10px">
      <el-select v-model="statusFilter" placeholder="状态" clearable style="width:160px" @change="load">
        <el-option label="未缴费" value="unpaid" />
        <el-option label="已缴费" value="paid" />
      </el-select>
      <el-input v-model="month" placeholder="生成月份 如 2026-11" style="width:180px" />
      <el-button type="success" @click="generate">生成账单</el-button>
    </div>
    <el-table :data="list" border>
      <el-table-column label="房间" width="120">
        <template #default="{ row }">{{ row.buildingName }}{{ row.room_no }}</template>
      </el-table-column>
      <el-table-column prop="bill_month" label="账期" width="100" />
      <el-table-column prop="water_fee" label="水费(¥)" width="100" />
      <el-table-column prop="electric_fee" label="电费(¥)" width="100" />
      <el-table-column prop="total" label="合计(¥)" width="100" />
      <el-table-column label="状态" width="90">
        <template #default="{ row }">
          <el-tag :type="row.status === 'paid' ? 'success' : 'danger'" size="small">{{ row.status === 'paid' ? '已缴' : '未缴' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="paid_at" label="缴费时间" width="170" />
      <el-table-column label="操作" width="100">
        <template #default="{ row }">
          <el-button v-if="row.status === 'unpaid'" size="small" type="primary" @click="pay(row)">缴费</el-button>
          <span v-else style="color:#909399">—</span>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { paymentApi } from '@/api'

const list = ref([])
const statusFilter = ref('')
const month = ref('')

const load = async () => {
  const r = await paymentApi.list(statusFilter.value ? { status: statusFilter.value } : {})
  if (r.status === 0) list.value = r.data
}
const generate = async () => {
  if (!month.value) return ElMessage.warning('请填写生成月份')
  const r = await paymentApi.generate(month.value)
  if (r.status === 0) { ElMessage.success(r.message); load() }
}
const pay = async (row) => {
  const r = await paymentApi.pay(row.id)
  if (r.status === 0) { ElMessage.success('缴费成功'); load() }
}
onMounted(load)
</script>
