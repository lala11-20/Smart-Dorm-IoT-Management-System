// IoT 设备侧鉴权：设备上报时须携带 X-Device-Key，与服务端共享密钥比对。
// 说明：dev 环境使用 config.js 中的默认值即可；prod 必须通过 .env 的 DEVICE_KEY 覆盖，
// 并建议改走 MQTT + 每设备独立证书，避免共享密钥泄露后被伪造上报。
const config = require('../config');
const { fail } = require('../utils/resp');

module.exports = function deviceAuth(req, res, next) {
  const key = req.headers['x-device-key'] || req.headers['X-Device-Key'];
  if (!key || key !== config.deviceKey) {
    return fail(res, '设备鉴权失败：X-Device-Key 缺失或无效', 403);
  }
  return next();
};
