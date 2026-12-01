<template>
  <div>
    <div style="margin-bottom:12px">
      <el-button type="primary" @click="open">新增卫生检查</el-button>
    </div>
    <el-table :data="list" border>
      <el-table-column label="房间" width="120">
        <template #default="{ row }">{{ row.buildingName }}{{ row.room_no }}</template>
      </el-table-column>
      <el-table-column prop="checker" label="检查人" width="100" />
      <el-table-column label="评分" width="90">
        <template #default="{ row }">
          <el-tag :type="row.score >= 85 ? 'success' : row.score >= 70 ? 'warning' : 'danger'" size="small">{{ row.score }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="comment" label="评语" show-overflow-tooltip />
      <el-table-column prop="check_date" label="检查日期" width="130" />
      <el-table-column label="操作" width="90">
        <template #default="{ row }">
          <el-button size="small" type="danger" @click="del(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="visible" title="新增卫生检查" width="440px">
      <el-form :model="form" label-width="80px">
        <el-form-item label="房间">
          <el-select v-model="form.room_id" placeholder="选择房间" filterable>
            <el-option v-for="r in rooms" :key="r.id" :label="r.buildingName + r.room_no" :value="r.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="检查人"><el-input v-model="form.checker" /></el-form-item>
        <el-form-item label="评分"><el-input-number v-model="form.score" :min="0" :max="100" /></el-form-item>
        <el-form-item label="评语"><el-input v-model="form.comment" type="textarea" :rows="2" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" @click="save">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { hygieneApi, dormApi } from '@/api'

const list = ref([])
const rooms = ref([])
const visible = ref(false)
const form = ref({ room_id: '', checker: '', score: 80, comment: '' })

const load = async () => {
  const r = await hygieneApi.list()
  if (r.status === 0) list.value = r.data
}
const loadRooms = async () => {
  const r = await dormApi.rooms()
  if (r.status === 0) rooms.value = r.data
}
const open = () => { form.value = { room_id: rooms.value[0]?.id || '', checker: '', score: 80, comment: '' }; visible.value = true }
const save = async () => {
  const r = await hygieneApi.add(form.value)
  if (r.status === 0) { ElMessage.success('保存成功'); visible.value = false; load() }
}
const del = async (row) => {
  await ElMessageBox.confirm('确认删除？', '提示', { type: 'warning' })
  const r = await hygieneApi.del(row.id)
  if (r.status === 0) { ElMessage.success('已删除'); load() }
}
onMounted(() => { load(); loadRooms() })
</script>
