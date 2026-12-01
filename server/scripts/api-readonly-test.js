/**
 * 接口连通性核验（课程设计测试辅助脚本 · 只读）
 * ------------------------------------------------------------------
 * 用 server/.env 里的 JWT_SECRET 自签令牌模拟已登录态，覆盖全部只读接口，
 * 并核对匿名 / 无效令牌 / 设备密钥缺失三类鉴权边界。
 * 脚本内不含任何明文密码；除读取数据库外不修改业务数据。
 * 运行： node server/scripts/api-readonly-test.js
 */
const jwt = require('jsonwebtoken');
const config = require('../config');

const BASE = process.env.TEST_BASE || 'http://localhost:9090/api';
const TOKEN = jwt.sign(
  { id: 1, username: 'admin', role: 'admin' }, config.jwtSecret, { expiresIn: '10m' }
);
const STUDENT_TOKEN = jwt.sign(
  { id: 3, username: 'stu001', role: 'student' }, config.jwtSecret, { expiresIn: '10m' }
);

async function call(path, { method = 'GET', token, deviceKey, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = token;
  if (deviceKey) headers['X-Device-Key'] = deviceKey;
  const res = await fetch(BASE + path, {
    method, headers, body: body ? JSON.stringify(body) : undefined
  });
  let j;
  try { j = await res.json(); } catch (e) { j = { parseError: e.message }; }
  return { http: res.status, status: j.status, message: j.message, data: j.data };
}

const ROUTES = [
  ['/me', '当前用户'],
  ['/dashboard/summary', '监控大屏汇总'],
  ['/dorms/buildings', '宿舍楼列表'],
  ['/dorms/rooms', '房间列表'],
  ['/students', '学生列表'],
  ['/monitor/env/latest', '环境最新值'],
  ['/monitor/env/history?roomId=1&hours=24', '环境 24h 趋势'],
  ['/monitor/energy/latest', '能耗最新值'],
  ['/monitor/energy/history?roomId=1&days=7', '能耗 7d 趋势'],
  ['/monitor/access', '门禁流水'],
  ['/monitor/cameras', '摄像头列表'],
  ['/alerts', '告警列表'],
  ['/repairs', '报修列表'],
  ['/hygiene', '卫生检查列表'],
  ['/visitors', '访客列表'],
  ['/payments', '账单列表'],
  ['/iot/cards?roomId=1', '1 号房间 RFID 卡号']
];

(async () => {
  const out = { base: BASE, time: new Date().toISOString(), authed: [], authBoundary: {}, rbac: {} };

  for (const [path, name] of ROUTES) {
    const r = await call(path, { token: TOKEN });
    let size = null;
    if (Array.isArray(r.data)) size = r.data.length;
    else if (r.data && typeof r.data === 'object') {
      const arr = Object.values(r.data).find(v => Array.isArray(v));
      size = arr ? arr.length : Object.keys(r.data).length;
    }
    out.authed.push({ path, name, http: r.http, status: r.status,
                      dataShape: Array.isArray(r.data) ? 'array' : typeof r.data,
                      size, message: r.message });
  }

  // 监控大屏：核对六项统计的类型与聚合值类型
  const dash = await call('/dashboard/summary', { token: TOKEN });
  const d = dash.data || {};
  out.dashboard = {
    counts: { buildingCount: d.buildingCount, roomCount: d.roomCount, studentCount: d.studentCount,
              alertCount: d.alertCount, repairCount: d.repairCount, unpaidCount: d.unpaidCount },
    env: d.env, energy: d.energy,
    types: { avgTemp: typeof d.env?.avgTemp, avgHum: typeof d.env?.avgHum,
             avgPm: typeof d.env?.avgPm, avgCo2: typeof d.env?.avgCo2,
             water: typeof d.energy?.water, electricity: typeof d.energy?.electricity },
    recentAlerts: (d.recentAlerts || []).length,
    firstAlert: (d.recentAlerts || [])[0] || null
  };

  // 鉴权边界：匿名 / 无效令牌 / 设备密钥缺失
  out.authBoundary = {
    anonymous_me: await call('/me'),
    anonymous_dashboard: await call('/dashboard/summary'),
    invalidToken_me: await call('/me', { token: 'invalid.jwt.token' }),
    reportWithoutDeviceKey: await call('/iot/report', {
      method: 'POST', body: { type: 'env', roomId: 1, temperature: 25 }
    })
  };

  // RBAC：学生角色尝试管理类写操作，预期被拒（不修改任何数据）
  out.rbac.studentPutStudent = await call('/students/999999', {
    method: 'PUT', token: STUDENT_TOKEN, body: { name: 'x' }
  });
  out.rbac.studentDeleteBuilding = await call('/dorms/buildings/999999', {
    method: 'DELETE', token: STUDENT_TOKEN
  });
  out.rbac.studentGetStudents = await call('/students', { token: STUDENT_TOKEN });

  console.log(JSON.stringify(out, null, 2));
})().catch(err => {
  console.error(JSON.stringify({ error: err.message }, null, 2));
  process.exit(1);
});
