import http from './request'

// 鉴权
export const authApi = {
  login: (data) => http.post({ url: '/login', data }),
  register: (data) => http.post({ url: '/register', data }),
  me: () => http.get({ url: '/me' })
}

// 首页大屏
export const dashboardApi = {
  summary: () => http.get({ url: '/dashboard/summary' })
}

// 宿舍 / 房间
export const dormApi = {
  buildings: () => http.get({ url: '/dorms/buildings' }),
  addBuilding: (data) => http.post({ url: '/dorms/buildings', data }),
  updateBuilding: (id, data) => http.put({ url: `/dorms/buildings/${id}`, data }),
  delBuilding: (id) => http.del({ url: `/dorms/buildings/${id}` }),
  rooms: (buildingId) => http.get({ url: '/dorms/rooms', data: buildingId ? { buildingId } : {} }),
  addRoom: (data) => http.post({ url: '/dorms/rooms', data }),
  updateRoom: (id, data) => http.put({ url: `/dorms/rooms/${id}`, data }),
  delRoom: (id) => http.del({ url: `/dorms/rooms/${id}` })
}

// 学生
export const studentApi = {
  list: (params) => http.get({ url: '/students', data: params || {} }),
  add: (data) => http.post({ url: '/students', data }),
  update: (id, data) => http.put({ url: `/students/${id}`, data }),
  del: (id) => http.del({ url: `/students/${id}` })
}

// 监控
export const monitorApi = {
  envLatest: (buildingId) => http.get({ url: '/monitor/env/latest', data: buildingId ? { buildingId } : {} }),
  envHistory: (roomId, hours) => http.get({ url: '/monitor/env/history', data: { roomId, hours: hours || 24 } }),
  energyLatest: (buildingId) => http.get({ url: '/monitor/energy/latest', data: buildingId ? { buildingId } : {} }),
  energyHistory: (roomId) => http.get({ url: '/monitor/energy/history', data: { roomId } }),
  access: (params) => http.get({ url: '/monitor/access', data: params || {} }),
  cameras: (buildingId) => http.get({ url: '/monitor/cameras', data: buildingId ? { buildingId } : {} })
}

// 告警
export const alertApi = {
  list: (params) => http.get({ url: '/alerts', data: params || {} }),
  resolve: (id, handledBy) => http.post({ url: `/alerts/${id}/resolve`, data: { handledBy } })
}

// 报修
export const repairApi = {
  list: (params) => http.get({ url: '/repairs', data: params || {} }),
  add: (data) => http.post({ url: '/repairs', data }),
  update: (id, data) => http.put({ url: `/repairs/${id}`, data }),
  resolve: (id, handler) => http.post({ url: `/repairs/${id}/resolve`, data: { handler } }),
  del: (id) => http.del({ url: `/repairs/${id}` })
}

// 卫生
export const hygieneApi = {
  list: () => http.get({ url: '/hygiene' }),
  add: (data) => http.post({ url: '/hygiene', data }),
  del: (id) => http.del({ url: `/hygiene/${id}` })
}

// 访客
export const visitorApi = {
  list: () => http.get({ url: '/visitors' }),
  add: (data) => http.post({ url: '/visitors', data }),
  leave: (id) => http.post({ url: `/visitors/${id}/leave` }),
  del: (id) => http.del({ url: `/visitors/${id}` })
}

// 缴费
export const paymentApi = {
  list: (params) => http.get({ url: '/payments', data: params || {} }),
  generate: (month) => http.post({ url: '/payments/generate', data: { month } }),
  pay: (id) => http.post({ url: `/payments/${id}/pay` })
}

// IoT / RFID 门禁识别演示
export const iotApi = {
  cards: (roomId) => http.get({ url: '/iot/cards', data: roomId ? { roomId } : {} }),
  rfidDemo: (data) => http.post({ url: '/iot/rfid-demo', data })
}
