import Service from "./config";

// 封装 get 请求
const get = (config) => {
  return Service({
    ...config,
    method: 'get',
    params: config.data
  })
}

// 封装 post 请求
const post = (config) => {
  return Service({
    ...config,
    method: 'post',
    data: config.data
  })
}

// 封装 put 请求
const put = (config) => {
  return Service({
    ...config,
    method: 'put',
    data: config.data
  })
}

// 封装 delete 请求
const del = (config) => {
  return Service({
    ...config,
    method: 'delete',
    url: config.url,
    data: config.data,
    params: config.params
  })
}

export default {
  get,
  post,
  put,
  del
}
