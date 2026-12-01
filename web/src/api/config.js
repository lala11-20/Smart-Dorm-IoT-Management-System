import axios from 'axios'
import { ElMessage } from 'element-plus'

//创建axios实例
const Service = axios.create({
    // 设置baseURL地址（相对路径，开发时由 vue.config.js 代理到后端 9090）
    baseURL: '/api',
    //定义统一的请求头
    headers: {
        'Content-Type': 'application/json;charset=UTF-8'
    },
    //配置请求超时时间
    time: 10000
})

//请求拦截器
Service.interceptors.request.use((config) => {
    //配置请求头：仅在存在 token 时注入，避免带上 null/undefined
    const token = window.sessionStorage.getItem('token')
    if (token) {
        config.headers.common['Authorization'] = token
    }
    return config
})

//响应拦截器
Service.interceptors.response.use((response) => {
    //获取接口返回结果
    const res = response.data
    if (res.status === 0) {
        return res
    }
    else {
        // 鉴权失效时清除本地 token，避免坏 token 残留反复提示
        if (res.message && /过期|未登录|失效/.test(res.message)) {
            window.sessionStorage.removeItem('token')
        }
        ElMessage.error(res.message || '网络异常')
        return res
    }
}, (error) => {
    // HTTP 4xx/5xx、后端未启动、代理失败等，统一转成可读的错误对象，
    // 避免 Promise reject 让页面静默停在初始状态(全部显示 0)
    const res = (error.response && error.response.data) || null
    const message = (res && res.message) || error.message || '网络异常，请确认后端已启动'
    ElMessage.error(message)
    return Promise.resolve(res || { status: 1, message, data: null })
})

export default Service