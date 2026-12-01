<template>
  <div>
    <div style="margin-bottom:12px">
      <el-button type="primary" @click="open">访客登记</el-button>
    </div>
    <el-table :data="list" border>
      <el-table-column prop="name" label="姓名" width="100" />
      <el-table-column prop="phone" label="电话" width="130" />
      <el-table-column label="访问房间" width="120">
        <template #default="{ row }">{{ row.buildingName }}{{ row.room_no }}</template>
      </el-table-column>
      <el-table-column prop="reason" label="事由" show-overflow-tooltip />
      <el-table-column prop="visit_time" label="到访时间" width="170" />
      <el-table-column label="离开" width="90">
        <template #default="{ row }">
          <el-tag :type="row.leave_time ? 'success' : 'warning'" size="small">{{ row.leave_time ? '已离开' : '在访' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="150">
        <template #default="{ row }">
          <el-button v-if="!row.leave_time" size="small" @click="leave(row)">登记离开</el-button>
          <el-button size="small" type="danger" @click="del(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="visible" title="访客登记" width="440px">
      <el-form :model="form" label-width="80px">
        <el-form-item label="姓名"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="电话"><el-input v-model="form.phone" /></el-form-item>
        <el-form-item label="访问房间">
          <el-select v-model="form.visit_room_id" placeholder="选择房间" filterable>
            <el-option v-for="r in rooms" :key="r.id" :label="r.buildingName + r.room_no" :value="r.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="事由"><el-input v-model="form.reason" type="textarea" :rows="2" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" @click="save">登记</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { visitorApi, dormApi } from '@/api'

const list = ref([])
const rooms = ref([])
const visible = ref(false)
const form = ref({ name: '', phone: '', visit_room_id: '', reason: '' })

const load = async () => {
  const r = await visitorApi.list()
  if (r.status === 0) list.value = r.data
}
const loadRooms = async () => {
  const r = await dormApi.rooms()
  if (r.status === 0) rooms.value = r.data
}
const open = () => { form.value = { name: '', phone: '', visit_room_id: rooms.value[0]?.id || '', reason: '' }; visible.value = true }
const save = async () => {
  const r = await visitorApi.add(form.value)
  if (r.status === 0) { ElMessage.success('登记成功'); visible.value = false; load() }
}
const leave = async (row) => {
  const r = await visitorApi.leave(row.id)
  if (r.status === 0) { ElMessage.success('已记录'); load() }
}
const del = async (row) => {
  await ElMessageBox.confirm('确认删除？', '提示', { type: 'warning' })
  const r = await visitorApi.del(row.id)
  if (r.status === 0) { ElMessage.success('已删除'); load() }
}
onMounted(() => { load(); loadRooms() })
</script>
