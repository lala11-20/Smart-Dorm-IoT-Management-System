<template>
  <div>
    <div style="margin-bottom:12px; display:flex; gap:10px">
      <el-select v-model="statusFilter" placeholder="状态" clearable style="width:160px" @change="load">
        <el-option label="待处理" value="pending" />
        <el-option label="处理中" value="processing" />
        <el-option label="已完成" value="resolved" />
      </el-select>
      <el-button type="primary" @click="open(null)">提交报修</el-button>
    </div>
    <el-table :data="list" border>
      <el-table-column label="房间" width="120">
        <template #default="{ row }">{{ row.buildingName }}{{ row.room_no }}</template>
      </el-table-column>
      <el-table-column prop="studentName" label="报修人" width="90" />
      <el-table-column prop="category" label="类别" width="100" />
      <el-table-column prop="description" label="描述" show-overflow-tooltip />
      <el-table-column prop="status" label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="row.status === 'resolved' ? 'success' : row.status === 'processing' ? 'warning' : 'danger'" size="small">
            {{ row.status === 'resolved' ? '已完成' : row.status === 'processing' ? '处理中' : '待处理' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="created_at" label="提交时间" width="170" />
      <el-table-column label="操作" width="160">
        <template #default="{ row }">
          <el-button v-if="row.status !== 'resolved'" size="small" type="primary" @click="resolve(row)">完成</el-button>
          <el-button size="small" type="danger" @click="del(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="visible" title="提交报修" width="440px">
      <el-form :model="form" label-width="80px">
        <el-form-item label="房间">
          <el-select v-model="form.room_id" placeholder="选择房间" filterable>
            <el-option v-for="r in rooms" :key="r.id" :label="r.buildingName + r.room_no" :value="r.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="类别">
          <el-select v-model="form.category">
            <el-option label="水电" value="水电" />
            <el-option label="家具" value="家具" />
            <el-option label="电器" value="电器" />
            <el-option label="门窗" value="门窗" />
            <el-option label="其他" value="其他" />
          </el-select>
        </el-form-item>
        <el-form-item label="描述"><el-input v-model="form.description" type="textarea" :rows="3" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" @click="save">提交</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { repairApi, dormApi } from '@/api'

const list = ref([])
const rooms = ref([])
const statusFilter = ref('')
const visible = ref(false)
const form = ref({ room_id: '', category: '水电', description: '' })

const load = async () => {
  const r = await repairApi.list(statusFilter.value ? { status: statusFilter.value } : {})
  if (r.status === 0) list.value = r.data
}
const loadRooms = async () => {
  const r = await dormApi.rooms()
  if (r.status === 0) rooms.value = r.data
}
const open = () => { form.value = { room_id: rooms.value[0]?.id || '', category: '水电', description: '' }; visible.value = true }
const save = async () => {
  const r = await repairApi.add(form.value)
  if (r.status === 0) { ElMessage.success('提交成功'); visible.value = false; load() }
}
const resolve = async (row) => {
  const r = await repairApi.resolve(row.id, '管理员')
  if (r.status === 0) { ElMessage.success('已处理'); load() }
}
const del = async (row) => {
  await ElMessageBox.confirm('确认删除？', '提示', { type: 'warning' })
  const r = await repairApi.del(row.id)
  if (r.status === 0) { ElMessage.success('已删除'); load() }
}
onMounted(() => { load(); loadRooms() })
</script>
