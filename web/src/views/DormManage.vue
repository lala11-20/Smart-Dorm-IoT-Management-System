<template>
  <el-tabs v-model="tab">
    <!-- 楼栋 -->
    <el-tab-pane label="宿舍楼" name="b">
      <div style="margin-bottom:12px">
        <el-button type="primary" @click="openB(null)">新增楼栋</el-button>
      </div>
      <el-table :data="buildings" border>
        <el-table-column prop="id" label="ID" width="60" />
        <el-table-column prop="name" label="楼栋名称" />
        <el-table-column prop="gender" label="性别" width="80" />
        <el-table-column prop="floor_count" label="层数" width="80" />
        <el-table-column prop="manager" label="管理员" />
        <el-table-column prop="roomCount" label="房间数" width="90" />
        <el-table-column label="操作" width="160">
          <template #default="{ row }">
            <el-button size="small" @click="openB(row)">编辑</el-button>
            <el-button size="small" type="danger" @click="delB(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-tab-pane>

    <!-- 房间 -->
    <el-tab-pane label="房间" name="r">
      <div style="margin-bottom:12px; display:flex; gap:10px">
        <el-select v-model="buildingFilter" placeholder="按楼栋筛选" clearable style="width:180px" @change="loadRooms">
          <el-option v-for="b in buildings" :key="b.id" :label="b.name" :value="b.id" />
        </el-select>
        <el-button type="primary" @click="openR(null)">新增房间</el-button>
      </div>
      <el-table :data="rooms" border>
        <el-table-column prop="id" label="ID" width="60" />
        <el-table-column prop="buildingName" label="楼栋" />
        <el-table-column prop="room_no" label="房号" />
        <el-table-column prop="floor" label="楼层" width="70" />
        <el-table-column prop="capacity" label="容量" width="70" />
        <el-table-column prop="occupied" label="已住" width="70" />
        <el-table-column label="操作" width="160">
          <template #default="{ row }">
            <el-button size="small" @click="openR(row)">编辑</el-button>
            <el-button size="small" type="danger" @click="delR(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-tab-pane>

    <!-- 楼栋弹窗 -->
    <el-dialog v-model="bVisible" :title="bForm.id ? '编辑楼栋' : '新增楼栋'" width="420px">
      <el-form :model="bForm" label-width="80px">
        <el-form-item label="名称"><el-input v-model="bForm.name" /></el-form-item>
        <el-form-item label="性别">
          <el-radio-group v-model="bForm.gender"><el-radio label="男" value="男" /> <el-radio label="女" value="女" /></el-radio-group>
        </el-form-item>
        <el-form-item label="层数"><el-input-number v-model="bForm.floor_count" :min="1" :max="30" /></el-form-item>
        <el-form-item label="管理员"><el-input v-model="bForm.manager" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="bVisible = false">取消</el-button>
        <el-button type="primary" @click="saveB">保存</el-button>
      </template>
    </el-dialog>

    <!-- 房间弹窗 -->
    <el-dialog v-model="rVisible" :title="rForm.id ? '编辑房间' : '新增房间'" width="420px">
      <el-form :model="rForm" label-width="80px">
        <el-form-item label="楼栋">
          <el-select v-model="rForm.building_id" placeholder="选择楼栋">
            <el-option v-for="b in buildings" :key="b.id" :label="b.name" :value="b.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="房号"><el-input v-model="rForm.room_no" /></el-form-item>
        <el-form-item label="楼层"><el-input-number v-model="rForm.floor" :min="1" :max="30" /></el-form-item>
        <el-form-item label="容量"><el-input-number v-model="rForm.capacity" :min="1" :max="8" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="rVisible = false">取消</el-button>
        <el-button type="primary" @click="saveR">保存</el-button>
      </template>
    </el-dialog>
  </el-tabs>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { dormApi } from '@/api'

const tab = ref('b')
const buildings = ref([])
const rooms = ref([])
const buildingFilter = ref('')

const bVisible = ref(false)
const bForm = ref({ id: null, name: '', gender: '男', floor_count: 6, manager: '' })
const rVisible = ref(false)
const rForm = ref({ id: null, building_id: '', room_no: '', floor: 1, capacity: 4 })

const loadBuildings = async () => {
  const r = await dormApi.buildings()
  if (r.status === 0) buildings.value = r.data
}
const loadRooms = async () => {
  const r = await dormApi.rooms(buildingFilter.value)
  if (r.status === 0) rooms.value = r.data
}

const openB = (row) => {
  bForm.value = row ? { ...row } : { id: null, name: '', gender: '男', floor_count: 6, manager: '' }
  bVisible.value = true
}
const saveB = async () => {
  const r = bForm.value.id
    ? await dormApi.updateBuilding(bForm.value.id, bForm.value)
    : await dormApi.addBuilding(bForm.value)
  if (r.status === 0) { ElMessage.success('保存成功'); bVisible.value = false; loadBuildings() }
}
const delB = async (row) => {
  await ElMessageBox.confirm('确认删除该楼栋？', '提示', { type: 'warning' })
  const r = await dormApi.delBuilding(row.id)
  if (r.status === 0) { ElMessage.success('已删除'); loadBuildings(); loadRooms() }
}

const openR = (row) => {
  rForm.value = row ? { ...row } : { id: null, building_id: buildings.value[0]?.id || '', room_no: '', floor: 1, capacity: 4 }
  rVisible.value = true
}
const saveR = async () => {
  const r = rForm.value.id
    ? await dormApi.updateRoom(rForm.value.id, rForm.value)
    : await dormApi.addRoom(rForm.value)
  if (r.status === 0) { ElMessage.success('保存成功'); rVisible.value = false; loadRooms() }
}
const delR = async (row) => {
  await ElMessageBox.confirm('确认删除该房间？', '提示', { type: 'warning' })
  const r = await dormApi.delRoom(row.id)
  if (r.status === 0) { ElMessage.success('已删除'); loadRooms() }
}

onMounted(() => { loadBuildings(); loadRooms() })
</script>
