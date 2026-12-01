<template>
  <el-row :gutter="16">
    <el-col :span="14">
      <el-card shadow="never" header="门禁记录">
        <div style="margin-bottom:10px">
          <el-select v-model="roomFilter" placeholder="按房间筛选" clearable filterable style="width:200px" @change="loadAccess">
            <el-option v-for="r in rooms" :key="r.id" :label="r.buildingName + r.room_no" :value="r.id" />
          </el-select>
        </div>
        <el-table :data="access" border height="420">
          <el-table-column label="房间" width="100">
            <template #default="{ row }">{{ row.room_no }}</template>
          </el-table-column>
          <el-table-column prop="person_name" label="人员" width="110" />
          <el-table-column label="方向" width="80">
            <template #default="{ row }">
              <el-tag :type="row.direction === 'in' ? 'success' : 'info'" size="small">{{ row.direction === 'in' ? '进入' : '离开' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="method" label="方式" width="90" />
          <el-table-column label="识别结果" width="100">
            <template #default="{ row }">
              <el-tag v-if="row.result" :type="row.result === 'granted' ? 'success' : 'danger'" size="small">
                {{ row.result === 'granted' ? '放行' : '拒绝' }}
              </el-tag>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column prop="recorded_at" label="时间" show-overflow-tooltip />
        </el-table>
      </el-card>
    </el-col>
    <el-col :span="10">
      <el-card shadow="never" header="摄像头状态">
        <el-table :data="cameras" border>
          <el-table-column prop="name" label="名称" />
          <el-table-column prop="buildingName" label="楼栋" />
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag :type="row.status === 'online' ? 'success' : 'danger'" size="small">{{ row.status === 'online' ? '在线' : '离线' }}</el-tag>
            </template>
          </el-table-column>
        </el-table>
        <el-empty v-if="!cameras.length" description="暂无摄像头" />
      </el-card>

      <!-- 物联网识别功能演示：RFID 刷卡 -> 后端校验卡号与房间绑定 -> 放行/拒绝并联动告警 -->
      <el-card shadow="never" header="RFID 刷卡演示" style="margin-top:16px">
        <el-form label-width="80px">
          <el-form-item label="房间">
            <el-select v-model="demoRoom" placeholder="选择房间" style="width:100%" @change="loadCards">
              <el-option v-for="r in rooms" :key="r.id" :label="r.buildingName + r.room_no" :value="r.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="卡号">
            <el-select v-model="cardNo" placeholder="选择合法卡号" filterable clearable style="width:100%">
              <el-option v-for="c in cards" :key="c.id" :label="c.rfid_card + ' · ' + c.name" :value="c.rfid_card" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="swipe">模拟刷卡进入</el-button>
            <el-button @click="useInvalidCard">用非法卡测试</el-button>
          </el-form-item>
        </el-form>
        <el-alert v-if="demoResult" :type="demoResult.granted ? 'success' : 'error'" :closable="false"
                  :title="demoResult.granted ? '识别成功：门禁放行' : '识别失败：已生成非法刷卡告警'"
                  :description="`卡号 ${demoResult.cardNo || '无'} · ${demoResult.reason}`" />
        <div class="tip">合法卡须满足：卡号存在、学生在读、且卡绑定房间与刷卡房间一致。</div>
      </el-card>
    </el-col>
  </el-row>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { monitorApi, dormApi, iotApi } from '@/api'

const access = ref([])
const cameras = ref([])
const rooms = ref([])
const roomFilter = ref('')

const demoRoom = ref('')
const cardNo = ref('')
const cards = ref([])
const demoResult = ref(null)

const loadAccess = async () => {
  const r = await monitorApi.access({ roomId: roomFilter.value, limit: 50 })
  if (r.status === 0) access.value = r.data
}
const loadCameras = async () => {
  const r = await monitorApi.cameras()
  if (r.status === 0) cameras.value = r.data
}
const loadRooms = async () => {
  const r = await dormApi.rooms()
  if (r.status === 0) rooms.value = r.data
}
const loadCards = async () => {
  const r = await iotApi.cards(demoRoom.value)
  if (r.status === 0) cards.value = r.data
  cardNo.value = ''
}
const swipe = async () => {
  if (!demoRoom.value || !cardNo.value) return ElMessage.warning('请先选择房间和卡号')
  const r = await iotApi.rfidDemo({ roomId: demoRoom.value, cardNo: cardNo.value, direction: 'in' })
  if (r.status === 0) {
    demoResult.value = r.data
    ElMessage[r.data.granted ? 'success' : 'error'](r.message)
    loadAccess()
  }
}
const useInvalidCard = () => {
  cardNo.value = 'INVALID-0000'
  demoResult.value = null
  ElMessage.info('已填入非法卡号，点击「模拟刷卡进入」查看拒绝与告警联动')
}

onMounted(() => { loadAccess(); loadCameras(); loadRooms(); loadCards() })
</script>

<style scoped>
.tip { margin-top: 10px; color: #909399; font-size: 12px; line-height: 1.6; }
</style>
