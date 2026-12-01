// 统一响应格式：前端约定 success 时 status === 0
function success(res, data = null, message = 'success') {
  res.json({ status: 0, message, data });
}

function fail(res, message = '操作失败', code = 1) {
  res.json({ status: code, message, data: null });
}

module.exports = { success, fail };
