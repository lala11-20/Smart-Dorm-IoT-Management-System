<template>
  <el-container class="layout">
    <el-aside width="210px" class="aside">
      <div class="logo">🏠 智慧宿舍</div>
      <el-menu
        :default-active="activeMenu"
        router
        background-color="#1f2d3d"
        text-color="#bfcbd9"
        active-text-color="#409eff"
      >
        <template v-for="m in visibleMenus" :key="m.index || m.group">
          <el-menu-item v-if="!m.children" :index="m.index">
            <el-icon><component :is="m.icon" /></el-icon><span>{{ m.label }}</span>
          </el-menu-item>
          <el-sub-menu v-else :index="m.group">
            <template #title>
              <el-icon><component :is="m.icon" /></el-icon><span>{{ m.label }}</span>
            </template>
            <el-menu-item v-for="c in m.children" :key="c.index" :index="c.index">{{ c.label }}</el-menu-item>
          </el-sub-menu>
        </template>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header class="header">
        <span class="title">智慧宿舍 IoT 管理平台</span>
        <div class="user">
          <span class="uname">{{ userName }}</span>
          <el-tag :type="roleTagType" size="small">{{ roleLabel }}</el-tag>
          <el-button text type="primary" @click="logout">退出登录</el-button>
        </div>
      </el-header>
      <el-main class="main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { DataLine, OfficeBuilding, View, Warning, List } from '@element-plus/icons-vue'

const route = useRoute()
const router = useRouter()
const activeMenu = computed(() => route.path)

// 登录时由 login.vue 写入 sessionStorage 的用户信息（含 role）
const currentUser = computed(() => {
  try { return JSON.parse(window.sessionStorage.getItem('user') || '{}') } catch (e) { return {} }
})
const role = computed(() => currentUser.value.role || 'student')
const userName = computed(() => currentUser.value.real_name || currentUser.value.username || '')
const roleLabel = computed(() => ({ admin: '系统管理员', manager: '宿管', student: '学生' }[role.value] || '学生'))
const roleTagType = computed(() => ({ admin: 'danger', manager: 'warning', student: 'success' }[role.value] || 'info'))

const ALL = ['admin', 'manager', 'student']
// 菜单与后端 RBAC 策略、路由 meta.roles 保持一致
const menus = [
  { index: '/home', label: '监控大屏', icon: DataLine, roles: ALL },
  { group: 'base', label: '基础管理', icon: OfficeBuilding, roles: ['admin', 'manager'], children: [
    { index: '/dorms', label: '宿舍信息', roles: ['admin'] },
    { index: '/students', label: '学生信息', roles: ['admin', 'manager'] }
  ] },
  { group: 'monitor', label: '实时监控', icon: View, roles: ALL, children: [
    { index: '/env', label: '环境监测' },
    { index: '/energy', label: '能耗监测' },
    { index: '/security', label: '安防监控' }
  ] },
  { index: '/alerts', label: '智能预警', icon: Warning, roles: ALL },
  { group: 'biz', label: '业务流转', icon: List, roles: ALL, children: [
    { index: '/repairs', label: '报修管理' },
    { index: '/hygiene', label: '卫生检查', roles: ['admin', 'manager'] },
    { index: '/visitors', label: '访客登记' },
    { index: '/payments', label: '水电缴费' }
  ] }
]
const can = (m) => !m.roles || m.roles.includes(role.value)
const visibleMenus = computed(() =>
  menus.filter(can)
    .map(m => m.children ? { ...m, children: m.children.filter(can) } : m)
    .filter(m => !m.children || m.children.length)
)

const logout = () => {
  window.sessionStorage.removeItem('token')
  window.sessionStorage.removeItem('user')
  ElMessage.success('已退出登录')
  router.push('/login')
}
</script>

<style scoped>
.layout { height: 100vh; }
.aside { background: #1f2d3d; }
.logo {
  height: 60px; line-height: 60px; text-align: center;
  color: #fff; font-size: 18px; font-weight: bold; letter-spacing: 1px;
  background: #18222c;
}
.header {
  display: flex; align-items: center; justify-content: space-between;
  background: #fff; border-bottom: 1px solid #ebeef5;
}
.title { font-size: 18px; font-weight: 600; }
.user { display: flex; align-items: center; gap: 12px; }
.uname { color: #606266; font-size: 14px; }
.main { background: #f0f2f5; padding: 16px; }
</style>
