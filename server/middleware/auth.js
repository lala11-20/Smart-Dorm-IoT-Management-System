const jwt = require('jsonwebtoken');
const config = require('../config');
const { fail } = require('../utils/resp');

// JWT 鉴权中间件：校验 Authorization 头中的 token
module.exports = function auth(req, res, next) {
  let token = req.headers['authorization'] || req.headers['Authorization'];
  if (!token) {
    return fail(res, '未登录，请先登录');
  }
  if (typeof token === 'string' && token.startsWith('Bearer ')) {
    token = token.slice(7);
  }
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    req.user = payload; // { id, username, role }
    next();
  } catch (e) {
    return fail(res, '登录已过期，请重新登录');
  }
};
