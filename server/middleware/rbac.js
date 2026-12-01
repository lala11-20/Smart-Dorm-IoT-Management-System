// RBAC 角色权限守卫
// 设计：读操作(GET)对所有已登录用户开放；写操作按角色名单控制。
// 角色：admin 系统管理员 / manager 宿管 / student 学生
const { fail } = require('../utils/resp');

/**
 * 生成"写操作"守卫中间件。
 * @param {{write?: string[], remove?: string[]}} policy
 *        write  - 允许 POST/PUT/PATCH 的角色
 *        remove - 允许 DELETE 的角色（删除权限通常更严格）
 */
function writeGuard({ write = [], remove = [] } = {}) {
  return (req, res, next) => {
    const method = req.method.toUpperCase();
    // 查询类请求不做角色限制，仅需通过 auth 中间件的登录校验
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return next();

    const allowed = method === 'DELETE' ? remove : write;
    const role = req.user && req.user.role;
    if (!role || !allowed.includes(role)) {
      return fail(res, `权限不足：角色 [${role || '匿名'}] 无权执行 ${method} 操作`, 403);
    }
    return next();
  };
}

/** 单个路由的精确角色控制（备用，例如仅管理员可用的接口） */
function requireRole(...roles) {
  return (req, res, next) => {
    const role = req.user && req.user.role;
    if (!role || !roles.includes(role)) {
      return fail(res, '权限不足：当前角色不可访问该接口', 403);
    }
    return next();
  };
}

module.exports = { writeGuard, requireRole };
