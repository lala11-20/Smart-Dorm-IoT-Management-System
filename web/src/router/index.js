import { createRouter, createWebHashHistory } from 'vue-router'
import { ElMessage } from 'element-plus'
import MainLayout from '@/views/MainLayout.vue'

// 角色：admin 系统管理员 / manager 宿管 / student 学生
const ALL = ['admin', 'manager', 'student']
const roles = (list) => ({ roles: list })

const routes = [
  {
    path: '/',
    redirect: '/login'
  },
  {
    path: '/login',
    name: 'login',
    component: () => import(/* webpackChunkName: "login" */ '../views/login.vue')
  },
  {
    path: '/',
    component: MainLayout,
    children: [
      { path: '/home', name: 'home', component: () => import('../views/home.vue'), meta: roles(ALL) },
      { path: '/dorms', name: 'dorms', component: () => import('../views/DormManage.vue'), meta: roles(['admin']) },
      { path: '/students', name: 'students', component: () => import('../views/StudentManage.vue'), meta: roles(['admin', 'manager']) },
      { path: '/env', name: 'env', component: () => import('../views/EnvMonitor.vue'), meta: roles(ALL) },
      { path: '/energy', name: 'energy', component: () => import('../views/EnergyMonitor.vue'), meta: roles(ALL) },
      { path: '/security', name: 'security', component: () => import('../views/SecurityMonitor.vue'), meta: roles(ALL) },
      { path: '/alerts', name: 'alerts', component: () => import('../views/AlertList.vue'), meta: roles(ALL) },
      { path: '/repairs', name: 'repairs', component: () => import('../views/RepairList.vue'), meta: roles(ALL) },
      { path: '/hygiene', name: 'hygiene', component: () => import('../views/HygieneList.vue'), meta: roles(['admin', 'manager']) },
      { path: '/visitors', name: 'visitors', component: () => import('../views/VisitorList.vue'), meta: roles(ALL) },
      { path: '/payments', name: 'payments', component: () => import('../views/PaymentList.vue'), meta: roles(ALL) }
    ]
  }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

// 前端路由守卫（第一道门禁）：未登录跳登录页；角色无权访问的页面回到监控大屏。
// 说明：真正的权限判定在后端 RBAC 中间件，前端守卫仅为交互体验，不可作为安全边界。
router.beforeEach((to, from, next) => {
  const token = window.sessionStorage.getItem('token')
  if (to.path !== '/login' && !token) return next('/login')

  if (to.meta && to.meta.roles) {
    let user = {}
    try { user = JSON.parse(window.sessionStorage.getItem('user') || '{}') } catch (e) { user = {} }
    // 旧会话没有 user 信息时降级为学生，避免死循环重定向
    const role = user.role || 'student'
    if (!to.meta.roles.includes(role)) {
      ElMessage.warning('当前角色无权访问该页面')
      return next('/home')
    }
  }
  next()
})

export default router
