<template>
  <div>
    <div style="margin-bottom:12px; display:flex; gap:10px">
      <el-input v-model="keyword" placeholder="搜索姓名/学号/班级" style="width:240px" @keyup.enter="load" />
      <el-button type="primary" @click="load">查询</el-button>
      <el-button @click="open(null)">新增学生</el-button>
    </div>
    <el-table :data="list" border>
      <el-table-column prop="student_no" label="学号" width="100" />
      <el-table-column prop="name" label="姓名" width="100" />
      <el-table-column prop="gender" label="性别" width="70" />
      <el-table-column prop="class_name" label="班级" />
      <el-table-column prop="phone" label="电话" />
      <el-table-column label="宿舍" width="140">
        <template #default="{ row }">{{ row.buildingName }}{{ row.room_no || '未分配' }}</template>
      </el-table-column>
      <el-table-column prop="bed_no" label="床位" width="70" />
      <el-table-column prop="status" label="状态" width="90">
        <template #default="{ row }">
          <el-tag :type="row.status === '在读' ? 'success' : 'info'" size="small">{{ row.status }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="150">
        <template #default="{ row }">
          <el-button size="small" @click="open(row)">编辑</el-button>
          <el-button size="small" type="danger" @click="del(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="visible" :title="form.id ? '编辑学生' : '新增学生'" width="460px">
      <el-form :model="form" label-width="80px">
        <el-form-item label="学号"><el-input v-model="form.student_no" /></el-form-item>
        <el-form-item label="姓名"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="性别">
          <el-radio-group v-model="form.gender"><el-radio label="男" value="男" /><el-radio label="女" value="女" /></el-radio-group>
        </el-form-item>
        <el-form-item label="班级"><el-input v-model="form.class_name" /></el-form-item>
        <el-form-item label="电话"><el-input v-model="form.phone" /></el-form-item>
        <el-form-item label="宿舍">
          <el-select v-model="form.dorm_room_id" placeholder="选择房间" filterable clearable>
            <el-option v-for="r in rooms" :key="r.id" :label="r.buildingName + r.room_no" :value="r.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="床位"><el-input-number v-model="form.bed_no" :min="1" :max="8" /></el-form-item>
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
import { studentApi, dormApi } from '@/api'

const list = ref([])
const rooms = ref([])
const keyword = ref('')
const visible = ref(false)
const form = ref({})

const load = async () => {
  const r = await studentApi.list({ keyword: keyword.value })
  if (r.status === 0) list.value = r.data
}
const loadRooms = async () => {
  const r = await dormApi.rooms()
  if (r.status === 0) rooms.value = r.data
}
const open = (row) => {
  form.value = row ? { ...row } : { gender: '男', bed_no: 1, status: '在读' }
  visible.value = true
}
const save = async () => {
  const r = form.value.id ? await studentApi.update(form.value.id, form.value) : await studentApi.add(form.value)
  if (r.status === 0) { ElMessage.success('保存成功'); visible.value = false; load() }
}
const del = async (row) => {
  await ElMessageBox.confirm('确认删除？', '提示', { type: 'warning' })
  const r = await studentApi.del(row.id)
  if (r.status === 0) { ElMessage.success('已删除'); load() }
}
onMounted(() => { load(); loadRooms() })
</script>
