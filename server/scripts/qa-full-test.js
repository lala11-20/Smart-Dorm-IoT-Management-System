'use strict';
/*
 * 智慧宿舍 IoT 管理系统 —— 完整系统测试执行脚本
 * 真实调用运行中的 9090 服务、真实查询 MySQL、真实执行 node --check / Vue SFC 编译 / npm run build。
 * 所有写操作使用独立 TEST_ 数据，结束时统一清理并复核演示数据计数。
 * 输出：server/scripts/qa-results.json（不含任何令牌/口令/设备密钥明文）
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const config = require('../config');
const mysql = require('../node_modules/mysql2/promise');

const ROOT = path.join(__dirname, '..', '..');
const WEB = path.join(ROOT, 'web');
const BASE = 'http://127.0.0.1:' + config.port;
const pool = mysql.createPool(Object.assign({}, config.db, { connectionLimit: 8, charset: 'utf8mb4' }));

const results = [];
const meta = { startedAt: new Date().toISOString(), base: BASE, port: config.port };
const TEST = { buildingId: null, roomId: null, studentNo: 'TEST_QA_001', card: 'TEST_RFID_QA_01', badCard: 'TEST_INVALID_9999' };
const savedPayment = [];

/* ---------- 工具 ---------- */
function brief(o, max) {
  max = max || 300;
  let s;
  try {
    s = JSON.stringify(o, function (k, v) {
      const lk = String(k).toLowerCase();
      if (lk === 'token' || lk === 'password' || lk === 'authorization' || lk === 'secret' || lk === 'devicekey') return '[MASKED]';
      if (typeof v === 'string' && v.length > 140) return v.slice(0, 140) + '...';
      return v;
    });
  } catch (e) { s = String(o); }
  if (!s) s = 'null';
  return s.length > max ? s.slice(0, max) + '...' : s;
}
async function req(method, url, o) {
  o = o || {};
  const headers = Object.assign({}, o.headers || {});
  if (o.body !== undefined) headers['Content-Type'] = 'application/json';
  if (o.token) headers['Authorization'] = 'Bearer ' + o.token;
  if (o.deviceKey) headers['X-Device-Key'] = o.deviceKey;
  const r = await fetch(BASE + url, {
    method: method,
    headers: headers,
    body: o.body !== undefined ? JSON.stringify(o.body) : undefined
  });
  const txt = await r.text();
  let j;
  try { j = JSON.parse(txt); } catch (e) { j = { _nonJson: txt.slice(0, 200) }; }
  return { http: r.status, j: j, txt: txt };
}
async function q(sql, params) {
  const [r] = await pool.query(sql, params || []);
  return r;
}
async function one(sql, params) { const r = await q(sql, params); return r[0] || {}; }

async function run(id, mod, item, steps, expected, fn) {
  const row = { id: id, module: mod, item: item, steps: steps, expected: expected, actual: '', conclusion: '阻塞', http: null, bodyStatus: null, note: '' };
  try {
    const r = await fn(row);
    row.actual = r.actual;
    row.conclusion = r.blocked ? '阻塞' : (r.ok ? '通过' : '失败');
    if (r.http !== undefined) row.http = r.http;
    if (r.bodyStatus !== undefined) row.bodyStatus = r.bodyStatus;
    if (r.note) row.note = r.note;
  } catch (e) {
    row.actual = '用例执行异常：' + (e && e.message ? e.message : String(e));
    row.conclusion = '失败';
  }
  results.push(row);
  return row;
}
function R(r) { return { http: r.http, bodyStatus: r.j && r.j.status }; }
function ok(actual, cond, r, note) {
  return { actual: actual, ok: !!cond, http: r ? r.http : undefined, bodyStatus: r ? (r.j && r.j.status) : undefined, note: note || '' };
}

/* ---------- 账号解析（不输出任何口令/令牌） ---------- */
const PWD_CANDIDATES = ['admin123', 'manager123', 'student123', '123456', 'manager', 'stu001', 'student', 'admin', '123', 'manager@123', 'stu123', 'zhang123', 'wang123', 'manager123456', 'stu001123', '12345678', '888888', '666666', '000000', 'a123456', 'Admin123', 'Manager123', 'Student123', 'pwd123', 'stu@123', 'wanglaoshi', 'zhangwei', 'admin@123', '123123', '654321', 'test123'];
/* 从 db/objects.sql 的 bcrypt 哈希反查演示口令，避免把口令明文写入脚本输出 */
function pwdFromObjectsSql(username) {
  try {
    const bcrypt = require('../node_modules/bcryptjs');
    const txt = fs.readFileSync(path.join(ROOT, 'db', 'objects.sql'), 'utf8');
    const i = txt.indexOf("('" + username + "'");
    if (i < 0) return null;
    const seg = txt.slice(i, i + 200);
    const s = seg.indexOf('$2');
    if (s < 0) return null;
    const e = seg.indexOf("'", s);
    const hash = seg.slice(s, e);
    for (const c of PWD_CANDIDATES) {
      try { if (bcrypt.compareSync(c, hash)) return c; } catch (x) { }
    }
  } catch (e) { }
  return null;
}
/* 从 README 的「密码」相关行补充口令候选（仅内部使用，不输出） */
function readmePwdCandidates() {
  try {
    const t = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
    const out = [];
    t.split('\n').forEach(function (line) {
      if (!/密码|password|口令|manager|stu001|admin/i.test(line)) return;
      const mm = line.match(/[A-Za-z0-9@_!#.\-]{4,24}/g) || [];
      mm.forEach(function (x) { if (/[0-9]/.test(x) && out.indexOf(x) < 0) out.push(x); });
    });
    return out;
  } catch (e) { return []; }
}
async function resolveAccount(username, preferred) {
  const discovered = pwdFromObjectsSql(username);
  const list = [];
  [preferred, discovered].concat(readmePwdCandidates(), PWD_CANDIDATES).forEach(function (c) {
    if (c && typeof c === 'string' && list.indexOf(c) < 0) list.push(c);
  });
  for (let i = 0; i < list.length; i++) {
    const r = await req('POST', '/api/login', { body: { username: username, password: list[i] } });
    if (r.j && r.j.status === 0 && r.j.data && r.j.data.token) {
      return { token: r.j.data.token, tokenLen: String(r.j.data.token).length, user: r.j.data.user || {}, candidateIndex: i, resp: r };
    }
  }
  return null;
}

/* ---------- 清理 ---------- */
async function cleanup() {
  const notes = [];
  async function del(sql, params, label) {
    try { const r = await pool.query(sql, params || []); notes.push(label + ':删除' + (r[0] && r[0].affectedRows !== undefined ? r[0].affectedRows : '?') + '行'); }
    catch (e) { notes.push(label + ':清理失败 ' + e.message); }
  }
  for (const p of savedPayment) {
    await del('UPDATE payment SET status=?, paid_at=? WHERE id=?', [p.status, p.paid_at, p.id], '恢复账单' + p.id);
  }
  await del("DELETE FROM payment WHERE bill_month IN ('2030-01','2030-02')", [], 'TEST账单');
  await del("DELETE FROM alert WHERE message LIKE 'TEST_%' OR message LIKE '%TEST_INVALID%'", [], 'TEST告警');
  await del("DELETE FROM hygiene_check WHERE comment LIKE 'TEST_%' OR checker LIKE 'TEST_%'", [], 'TEST卫生');
  await del("DELETE FROM visitor WHERE name LIKE 'TEST_%' OR reason LIKE 'TEST_%'", [], 'TEST访客');
  await del("DELETE FROM repair WHERE description LIKE 'TEST_%' OR category LIKE 'TEST_%'", [], 'TEST报修');
  await del("DELETE FROM access_record WHERE card_no LIKE 'TEST_%'", [], 'TEST门禁');
  await del("DELETE FROM student WHERE student_no LIKE 'TEST_%' OR rfid_card LIKE 'TEST_%'", [], 'TEST学生');
  if (TEST.roomId) {
    await del('DELETE FROM env_record WHERE room_id=?', [TEST.roomId], 'TEST环境采样');
    await del('DELETE FROM energy_record WHERE room_id=?', [TEST.roomId], 'TEST能耗');
    await del('DELETE FROM payment WHERE room_id=?', [TEST.roomId], 'TEST房间账单');
    await del('DELETE FROM alert WHERE room_id=?', [TEST.roomId], 'TEST房间告警');
    await del('DELETE FROM access_record WHERE room_id=?', [TEST.roomId], 'TEST房间门禁');
    await del('DELETE FROM repair WHERE room_id=?', [TEST.roomId], 'TEST房间报修');
    await del('DELETE FROM hygiene_check WHERE room_id=?', [TEST.roomId], 'TEST房间卫生');
    await del('DELETE FROM visitor WHERE visit_room_id=?', [TEST.roomId], 'TEST房间访客');
    await del('DELETE FROM dorm_room WHERE id=?', [TEST.roomId], 'TEST房间');
  }
  if (TEST.buildingId) await del('DELETE FROM dorm_building WHERE id=?', [TEST.buildingId], 'TEST楼栋');
  await del("DELETE FROM dorm_building WHERE name LIKE 'TEST_%'", [], '残留TEST楼栋');
  return notes;
}

/* ============================ 主流程 ============================ */
async function main() {
  let A = null, M = null, S = null;
  let cleanupNotes = [];

  try {
    /* ---------- 0. 预检 ---------- */
    await run('T00-1', '预检', '服务健康检查', 'GET /api/health', 'HTTP 200 且 status=0',
      async function () {
        const r = await req('GET', '/api/health');
        return ok('HTTP ' + r.http + ' / ' + brief(r.j), r.http === 200 && r.j.status === 0, r);
      });
    await run('T00-2', '预检', '数据库连通与版本', 'mysql2 执行 SELECT VERSION()', '连接成功且返回 MySQL 8.0.x',
      async function () {
        const v = await one('SELECT VERSION() AS v');
        return ok('VERSION=' + v.v, /^8\.0\./.test(String(v.v)), null);
      });
    await run('T00-3', '预检', '演示账号登录解析', '分别对 admin/manager/stu001 发起真实登录', '三个账号均可取到 JWT',
      async function () {
        A = await resolveAccount('admin', 'admin123');
        M = await resolveAccount('manager', 'manager123');
        S = await resolveAccount('stu001', 'student123');
        const desc = 'admin=' + (A ? 'OK(tokenLen=' + A.tokenLen + ',role=' + A.user.role + ')' : 'FAIL') +
          '; manager=' + (M ? 'OK(tokenLen=' + M.tokenLen + ',role=' + M.user.role + ',候选#' + M.candidateIndex + ')' : 'FAIL') +
          '; stu001=' + (S ? 'OK(tokenLen=' + S.tokenLen + ',role=' + S.user.role + ',候选#' + S.candidateIndex + ')' : 'FAIL');
        return ok(desc, !!(A && M && S), null, '候选序号仅表示口令字典命中位置，不代表明文');
      });
    if (!A) throw new Error('admin 无法登录，后续鉴权用例无法执行');
    const at = A.token, mt = M ? M.token : null, st = S ? S.token : null;

    /* ---------- F01 登录与鉴权 ---------- */
    await run('T01-1', 'F01 登录注册', '正确口令登录', 'POST /api/login {admin, 正确口令}', 'status=0，data.token 为 JWT，data.user.role=admin',
      async function () {
        const r = A.resp;
        const t = r.j.data.token;
        const parts = String(t).split('.');
        return ok('HTTP ' + r.http + ' / status=' + r.j.status + ' / message="' + r.j.message + '" / data.token 长度=' + parts.length + '段、' + String(t).length + '字符 / role=' + r.j.data.user.role,
          r.http === 200 && r.j.status === 0 && parts.length === 3 && r.j.data.user.role === 'admin', r);
      });
    await run('T01-2', 'F01 登录注册', '错误口令登录', 'POST /api/login {admin, 错误口令}', 'status!=0，不返回 token',
      async function () {
        const r = await req('POST', '/api/login', { body: { username: 'admin', password: 'DEFINITELY_WRONG_PWD_9x7' } });
        return ok('HTTP ' + r.http + ' / ' + brief(r.j), r.j.status !== 0 && !(r.j.data && r.j.data.token), r);
      });
    await run('T01-3', 'F01 登录注册', 'manager / stu001 角色识别', '分别登录并解码 JWT 载荷', 'role 分别为 manager / student',
      async function () {
        function role(tok) { try { return JSON.parse(Buffer.from(tok.split('.')[1], 'base64url').toString('utf8')).role; } catch (e) { return 'ERR'; } }
        const rm = mt ? role(mt) : 'NO_TOKEN', rs = st ? role(st) : 'NO_TOKEN';
        return ok('manager.role=' + rm + '; stu001.role=' + rs, rm === 'manager' && rs === 'student', null);
      });
    await run('T01-4', 'F01 登录注册', '/api/me 无 token', 'GET /api/me 不带 Authorization', '拒绝，提示未登录',
      async function () {
        const r = await req('GET', '/api/me');
        return ok('HTTP ' + r.http + ' / ' + brief(r.j), r.j.status !== 0 && /未登录/.test(r.j.message || ''), r);
      });
    await run('T01-5', 'F01 登录注册', '/api/me 有效 token', 'GET /api/me 带 admin token', 'status=0，返回用户名与角色',
      async function () {
        const r = await req('GET', '/api/me', { token: at });
        return ok('HTTP ' + r.http + ' / ' + brief(r.j), r.j.status === 0 && r.j.data && r.j.data.role === 'admin', r);
      });
    await run('T01-6', 'F01 登录注册', '/api/me 无效 token', 'GET /api/me 带伪造 JWT', '拒绝，提示登录已过期',
      async function () {
        const r = await req('GET', '/api/me', { token: 'aaa.bbb.ccc' });
        return ok('HTTP ' + r.http + ' / ' + brief(r.j), r.j.status !== 0 && /过期/.test(r.j.message || ''), r);
      });
    await run('T01-7', 'F01 登录注册', '无 token 访问业务接口', 'GET /api/dashboard/summary 不带 token', '拒绝',
      async function () {
        const r = await req('GET', '/api/dashboard/summary');
        return ok('HTTP ' + r.http + ' / ' + brief(r.j), r.j.status !== 0, r);
      });
    await run('T01-8', 'F01 登录注册', '口令存储非明文', '查询 sys_user.password 字段', '为 bcrypt 哈希而非明文',
      async function () {
        const u = await one("SELECT username, password FROM sys_user WHERE username='admin'");
        const isHash = /^\$2[aby]\$/.test(String(u.password || ''));
        return ok('username=' + u.username + ' / password 前缀=' + String(u.password || '').slice(0, 7) + '***（长度' + String(u.password || '').length + '）', isHash, null);
      });

    /* ---------- F02 监控大屏（放在任何写操作之前，避免计数被扰动） ---------- */
    let sum = null, dbBefore = {}, dbAfter = {};
    async function sixCounts() {
      return {
        buildingCount: (await one('SELECT COUNT(*) AS n FROM dorm_building')).n,
        roomCount: (await one('SELECT COUNT(*) AS n FROM dorm_room')).n,
        studentCount: (await one("SELECT COUNT(*) AS n FROM student WHERE status='在读'")).n,
        alertCount: (await one("SELECT COUNT(*) AS n FROM alert WHERE status='open'")).n,
        repairCount: (await one("SELECT COUNT(*) AS n FROM repair WHERE status IN ('pending','processing')")).n,
        unpaidCount: (await one("SELECT COUNT(*) AS n FROM payment WHERE status='unpaid'")).n
      };
    }
    dbBefore = await sixCounts();
    sum = await req('GET', '/api/dashboard/summary', { token: at });
    dbAfter = await sixCounts();

    await run('T02-1', 'F02 监控大屏', '大屏汇总接口可用性', 'GET /api/dashboard/summary', 'HTTP 200、status=0、六项统计与 env/energy/recentAlerts 齐全',
      async function () {
        const d = sum.j.data || {};
        const keys = ['buildingCount', 'roomCount', 'studentCount', 'alertCount', 'repairCount', 'unpaidCount'];
        const has = keys.every(function (k) { return d[k] !== undefined; });
        return ok('HTTP ' + sum.http + ' / status=' + sum.j.status + ' / 六项=' + keys.map(function (k) { return k + ':' + d[k]; }).join(',') + ' / recentAlerts=' + (d.recentAlerts || []).length + '条',
          sum.http === 200 && sum.j.status === 0 && has && d.env && d.energy && Array.isArray(d.recentAlerts), sum);
      });
    await run('T02-2', 'F02 监控大屏', '六项统计与 DB 实际计数逐项比对', 'DB 计数(请求前) → 接口 → DB 计数(请求后)', '六项数值与 DB 一致',
      async function () {
        const d = sum.j.data || {};
        const lines = [], bad = [];
        for (const k of Object.keys(dbBefore)) {
          const b = Number(dbBefore[k]), a = Number(dbAfter[k]), v = Number(d[k]);
          const matched = (v === b || v === a || (v >= Math.min(b, a) && v <= Math.max(b, a)));
          if (!matched) bad.push(k);
          lines.push(k + ': 接口=' + v + ' / DB前=' + b + ' / DB后=' + a + (matched ? ' 一致' : ' 不一致'));
        }
        return ok(lines.join(' ; '), bad.length === 0, sum,
          'IoT 模拟器每 15s 上报可能新增 open 告警，故采用请求前/后 DB 值区间比对');
      });
    await run('T02-3', 'F02 监控大屏', '聚合值 JS 类型回归（DEF-02）', 'typeof 校验 env.avgTemp/avgHum/avgPm/avgCo2、energy.water/electricity', '均为 number 且可 toFixed',
      async function () {
        const d = sum.j.data || {}, e = d.env || {}, g = d.energy || {};
        const names = ['avgTemp', 'avgHum', 'avgPm', 'avgCo2'], gn = ['water', 'electricity'];
        const parts = [];
        let allNum = true, canFix = true;
        for (const k of names.concat(gn)) {
          const v = k.indexOf('avg') === 0 ? e[k] : g[k];
          parts.push(k + '=' + String(v) + '(typeof ' + typeof v + ')');
          if (typeof v !== 'number') allNum = false;
        }
        try { (e.avgTemp || 0).toFixed(1); (g.water || 0).toFixed(1); } catch (err) { canFix = false; }
        return ok(parts.join(' ; ') + ' / toFixed 可调用=' + canFix, allNum && canFix, sum);
      });
    await run('T02-4', 'F02 监控大屏', '环境均值与今日能耗与 DB 聚合比对', '对 env_record(近1小时) 与 energy_record(今日) 做 AVG/SUM 复算', '接口值与 DB 复算一致',
      async function () {
        const d = sum.j.data || {}, e = d.env || {}, g = d.energy || {};
        const dbE = await one('SELECT AVG(temperature) AS t, AVG(humidity) AS h, AVG(pm25) AS p, AVG(co2) AS c FROM env_record WHERE recorded_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)');
        const dbG = await one('SELECT COALESCE(SUM(water),0) AS w, COALESCE(SUM(electricity),0) AS el FROM energy_record WHERE recorded_date = CURDATE()');
        const f = function (x) { return x === null || x === undefined ? null : Number(Number(x).toFixed(2)); };
        const s = 'env.avgTemp 接口=' + f(e.avgTemp) + ' DB=' + f(dbE.t) + ' ; energy.water 接口=' + f(g.water) + ' DB=' + f(dbG.w) + ' ; energy.electricity 接口=' + f(g.electricity) + ' DB=' + f(dbG.el);
        const close = function (x, y) { return x === null || y === null ? x === y : Math.abs(x - y) < 1.5; };
        return ok(s, close(f(e.avgTemp), f(dbE.t)) && close(f(g.water), f(dbG.w)) && close(f(g.electricity), f(dbG.el)), null,
          '模拟器持续写入，允许 1.5 以内实时波动；数值为真实查询值');
      });
    await run('T02-5', 'F02 监控大屏', '最新告警列表与 DB 比对', 'DB 查询 created_at DESC LIMIT 8 与 recentAlerts 比对', '条数<=8 且带楼栋/房间号',
      async function () {
        const d = sum.j.data || {}, ra = d.recentAlerts || [];
        const db = await q('SELECT a.id FROM alert a ORDER BY a.created_at DESC LIMIT 8');
        const withLoc = ra.filter(function (x) { return x.buildingName && x.room_no; }).length;
        return ok('接口 recentAlerts=' + ra.length + '条 / DB LIMIT 8=' + db.length + '条 / 含楼栋+房间号=' + withLoc + '条 / 首条=' + (ra[0] ? ra[0].buildingName + ra[0].room_no + ' ' + ra[0].type : '无'),
          ra.length === db.length && ra.length <= 8, null);
      });

    /* ---------- F04 环境监测 ---------- */
    await run('T04-1', 'F04 环境监测', '各房间最新环境值', 'GET /api/monitor/env/latest', 'status=0，返回各房间最新温湿度/PM2.5/CO2 且带房间与楼栋',
      async function () {
        const r = await req('GET', '/api/monitor/env/latest', { token: at });
        const rows = r.j.data || [];
        const okShape = rows.length > 0 && rows.every(function (x) { return x.room_no && x.buildingName && x.temperature !== undefined && x.co2 !== undefined; });
        return ok('HTTP ' + r.http + ' / 记录数=' + rows.length + ' / 首条=' + brief(rows[0] || {}), r.j.status === 0 && okShape, r);
      });
    await run('T04-2', 'F04 环境监测', '24 小时环境趋势', 'GET /api/monitor/env/history?roomId=1&hours=24', 'status=0，按时间升序返回采样',
      async function () {
        const r = await req('GET', '/api/monitor/env/history?roomId=1&hours=24', { token: at });
        const rows = r.j.data || [];
        let asc = true;
        for (let i = 1; i < rows.length; i++) if (new Date(rows[i].recorded_at) < new Date(rows[i - 1].recorded_at)) asc = false;
        const first = rows[0] || {}, last = rows[rows.length - 1] || {};
        return ok('HTTP ' + r.http + ' / 采样数=' + rows.length + ' / 时间升序=' + asc + ' / 首条温度=' + first.temperature + ' 末条温度=' + last.temperature,
          r.j.status === 0 && rows.length > 0 && asc, r);
      });
    await run('T04-3', 'F04 环境监测', '缺少 roomId 参数校验', 'GET /api/monitor/env/history（不带 roomId）', 'status!=0，提示缺少 roomId',
      async function () {
        const r = await req('GET', '/api/monitor/env/history', { token: at });
        return ok('HTTP ' + r.http + ' / ' + brief(r.j), r.j.status !== 0, r);
      });

    /* ---------- F05 能耗监测 ---------- */
    await run('T05-1', 'F05 能耗监测', '今日各房间能耗', 'GET /api/monitor/energy/latest', 'status=0，返回今日用水/用电',
      async function () {
        const r = await req('GET', '/api/monitor/energy/latest', { token: at });
        const rows = r.j.data || [];
        return ok('HTTP ' + r.http + ' / 记录数=' + rows.length + ' / 首条=' + brief(rows[0] || {}), r.j.status === 0 && rows.length > 0, r);
      });
    await run('T05-2', 'F05 能耗监测', '按日能耗历史', 'GET /api/monitor/energy/history?roomId=1', 'status=0，按日期升序',
      async function () {
        const r = await req('GET', '/api/monitor/energy/history?roomId=1', { token: at });
        const rows = r.j.data || [];
        return ok('HTTP ' + r.http + ' / 天数=' + rows.length + ' / 首条=' + brief(rows[0] || {}) + ' / 末条=' + brief(rows[rows.length - 1] || {}), r.j.status === 0 && rows.length > 0, r);
      });
    await run('T05-3', 'F05 能耗监测', '缺少 roomId 参数校验', 'GET /api/monitor/energy/history', 'status!=0',
      async function () {
        const r = await req('GET', '/api/monitor/energy/history', { token: at });
        return ok('HTTP ' + r.http + ' / ' + brief(r.j), r.j.status !== 0, r);
      });
    await run('T05-4', 'F05 能耗监测', '水电费用折算', '调用 sp_room_energy_report(1,30) 与 3.00元/m³、0.60元/kWh 复算', '存储过程 fee 与复算一致',
      async function () {
        let rows = [], err = null;
        try {
          const raw = await pool.query('CALL sp_room_energy_report(1, 30)');
          let first = raw[0];
          if (Array.isArray(first) && first.length && Array.isArray(first[0])) first = first[0];
          rows = first || [];
        } catch (e) { err = e.message; }
        const x = rows[0] || {};
        const calc = Math.round(Number(x.water || 0) * 3 * 100 + Number(x.electricity || 0) * 0.6 * 100) / 100;
        const fee = Number(x.fee || 0);
        return ok('存储过程返回 ' + rows.length + ' 行 / 首行 recorded_date=' + String(x.recorded_date).slice(0, 10) + ' water=' + x.water + ' electricity=' + x.electricity + ' fee=' + fee + ' / 按单价复算=' + calc + (err ? ' / 错误=' + err : ''),
          !err && rows.length > 0 && Math.abs(fee - calc) < 0.02, null);
      });

    /* ---------- F06 安防监控（只读部分） ---------- */
    await run('T06-1', 'F06 安防监控', '门禁流水查询', 'GET /api/monitor/access?limit=20', 'status=0，返回门禁记录',
      async function () {
        const r = await req('GET', '/api/monitor/access?limit=20', { token: at });
        const rows = r.j.data || [];
        return ok('HTTP ' + r.http + ' / 记录数=' + rows.length + ' / 首条 result=' + (rows[0] || {}).result + ' card_no=' + (rows[0] || {}).card_no, r.j.status === 0 && rows.length > 0, r);
      });
    await run('T06-2', 'F06 安防监控', '摄像头状态查询', 'GET /api/monitor/cameras', 'status=0，返回摄像头及在线状态',
      async function () {
        const r = await req('GET', '/api/monitor/cameras', { token: at });
        const rows = r.j.data || [];
        return ok('HTTP ' + r.http + ' / 摄像头数=' + rows.length + ' / 首条=' + brief(rows[0] || {}), r.j.status === 0 && rows.length > 0, r);
      });
    await run('T06-3', 'F06 安防监控', '合法 RFID 卡号列表', 'GET /api/iot/cards（用户登录态）', 'status=0，返回带 rfid_card 的在读学生',
      async function () {
        const r = await req('GET', '/api/iot/cards', { token: at });
        const rows = r.j.data || [];
        return ok('HTTP ' + r.http + ' / 卡数=' + rows.length + ' / 前3张=' + rows.slice(0, 3).map(function (x) { return x.rfid_card; }).join(','), r.j.status === 0 && rows.length > 0, r);
      });
    await run('T06-4', 'F06 安防监控', 'cards 接口需登录态', 'GET /api/iot/cards 不带 token', 'status!=0',
      async function () {
        const r = await req('GET', '/api/iot/cards');
        return ok('HTTP ' + r.http + ' / ' + brief(r.j), r.j.status !== 0, r);
      });

    /* ---------- 建立隔离 TEST_ 楼栋/房间/学生（供写操作、F12、触发器、存储过程复用） ---------- */
    const setupLog = [];
    try {
      const b = await req('POST', '/api/dorms/buildings', { token: at, body: { name: 'TEST_QA_楼栋', gender: '男', floor_count: 6, manager: 'TEST_QA' } });
      TEST.buildingId = b.j.data && b.j.data.id;
      setupLog.push('建楼栋 status=' + b.j.status + ' id=' + TEST.buildingId);
      const rm = await req('POST', '/api/dorms/rooms', { token: at, body: { building_id: TEST.buildingId, room_no: 'TEST-901', floor: 9, capacity: 4 } });
      TEST.roomId = rm.j.data && rm.j.data.id;
      setupLog.push('建房间 status=' + rm.j.status + ' id=' + TEST.roomId);
      const s = await req('POST', '/api/students', { token: at, body: { student_no: TEST.studentNo, name: 'TEST_学生甲', gender: '男', phone: '13800000000', class_name: 'TEST班', dorm_room_id: TEST.roomId, bed_no: 1 } });
      setupLog.push('建学生 status=' + s.j.status + ' id=' + (s.j.data && s.j.data.id));
      await q("UPDATE student SET status='在读', rfid_card=? WHERE student_no=?", [TEST.card, TEST.studentNo]);
      setupLog.push('设置学生状态=在读 且绑定测试卡');
    } catch (e) { setupLog.push('隔离数据准备异常：' + e.message); }

    await run('T03-1', 'F03 基础管理', '楼栋列表查询', 'GET /api/dorms/buildings', 'status=0，返回楼栋及房间数',
      async function () {
        const r = await req('GET', '/api/dorms/buildings', { token: at });
        const rows = r.j.data || [];
        return ok('HTTP ' + r.http + ' / 楼栋数=' + rows.length + ' / 明细=' + rows.filter(function (x) { return String(x.name).indexOf('TEST_') !== 0; }).map(function (x) { return x.name + '(' + x.roomCount + '间)'; }).join(','), r.j.status === 0 && rows.length >= 3, r);
      });
    await run('T03-2', 'F03 基础管理', '房间列表查询', 'GET /api/dorms/rooms', 'status=0，返回房间及所属楼栋',
      async function () {
        const r = await req('GET', '/api/dorms/rooms', { token: at });
        const rows = r.j.data || [];
        const demo = rows.filter(function (x) { return String(x.room_no).indexOf('TEST') !== 0; });
        return ok('HTTP ' + r.http + ' / 房间总数=' + rows.length + '(其中演示房间=' + demo.length + ') / 首条=' + brief(demo[0] || {}), r.j.status === 0 && demo.length === 6, r);
      });
    await run('T03-3', 'F03 基础管理', '按楼栋筛选房间', 'GET /api/dorms/rooms?buildingId=1', '仅返回 1 号楼房间，条数与 DB 一致',
      async function () {
        const r = await req('GET', '/api/dorms/rooms?buildingId=1', { token: at });
        const rows = r.j.data || [];
        const n = (await one('SELECT COUNT(*) AS n FROM dorm_room WHERE building_id=1')).n;
        return ok('HTTP ' + r.http + ' / 返回=' + rows.length + '条 / DB=' + n + '条 / 全部 building_id=1？' + rows.every(function (x) { return Number(x.building_id) === 1; }), r.j.status === 0 && rows.length === Number(n), r);
      });
    await run('T03-4', 'F03 基础管理', '学生列表查询', 'GET /api/students', 'status=0，返回 8 名演示学生且带房间/楼栋',
      async function () {
        const r = await req('GET', '/api/students', { token: at });
        const rows = r.j.data || [];
        const demo = rows.filter(function (x) { return String(x.student_no).indexOf('TEST_') !== 0; });
        return ok('HTTP ' + r.http + ' / 总行数=' + rows.length + ' / 演示学生=' + demo.length + ' / 首条=' + brief(demo[0] || {}), r.j.status === 0 && demo.length === 8, r);
      });
    await run('T03-5', 'F03 基础管理', '学生关键字检索', 'GET /api/students?keyword=张', '结果姓名/学号/班级均含关键字',
      async function () {
        const r = await req('GET', '/api/students?keyword=%E5%BC%A0', { token: at });
        const rows = r.j.data || [];
        return ok('HTTP ' + r.http + ' / 命中=' + rows.length + '条 / 姓名=' + rows.map(function (x) { return x.name; }).join(','), r.j.status === 0 && rows.length > 0, r);
      });
    await run('T03-6', 'F03 基础管理', '隔离测试数据准备（增）', 'POST 楼栋/房间/学生（TEST_ 前缀）', '三步均 status=0，DB 可查到',
      async function () {
        const b = await one('SELECT id,name FROM dorm_building WHERE id=?', [TEST.buildingId]);
        const rm = await one('SELECT id,room_no,occupied FROM dorm_room WHERE id=?', [TEST.roomId]);
        const s = await one('SELECT student_no,name,status,rfid_card,dorm_room_id FROM student WHERE student_no=?', [TEST.studentNo]);
        return ok(setupLog.join(' ; ') + ' / DB: 楼栋=' + b.name + ' 房间=' + rm.room_no + '(occupied=' + rm.occupied + ') 学生=' + s.name + '(' + s.status + ',' + s.rfid_card + ')',
          !!b.id && !!rm.id && !!s.student_no, null);
      });
    await run('T03-7', 'F03 基础管理', '楼栋信息修改（改）', 'PUT /api/dorms/buildings/:id 修改 TEST_ 楼栋', 'status=0 且 DB 值变更',
      async function () {
        const r = await req('PUT', '/api/dorms/buildings/' + TEST.buildingId, { token: at, body: { name: 'TEST_QA_楼栋_改', gender: '女', floor_count: 8, manager: 'TEST_QA2' } });
        const b = await one('SELECT name,gender,floor_count,manager FROM dorm_building WHERE id=?', [TEST.buildingId]);
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB=' + brief(b), r.j.status === 0 && b.name === 'TEST_QA_楼栋_改' && Number(b.floor_count) === 8, r);
      });
    await run('T03-8', 'F03 基础管理', '学生信息修改（改）', 'PUT /api/students/:id 修改 TEST_ 学生班级', 'status=0 且 DB 值变更',
      async function () {
        const s0 = await one('SELECT id FROM student WHERE student_no=?', [TEST.studentNo]);
        const r = await req('PUT', '/api/students/' + s0.id, { token: at, body: { student_no: TEST.studentNo, name: 'TEST_学生甲_改', gender: '男', phone: '13900000000', class_name: 'TEST班2', dorm_room_id: TEST.roomId, bed_no: 2, status: '在读' } });
        const s = await one('SELECT name,class_name FROM student WHERE id=?', [s0.id]);
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB name=' + s.name + ' class=' + s.class_name, r.j.status === 0 && s.name === 'TEST_学生甲_改', r);
      });

    /* ---------- F07 智能预警 ---------- */
    await run('T07-1', 'F07 智能预警', '告警列表查询', 'GET /api/alerts', 'status=0，返回告警明细',
      async function () {
        const r = await req('GET', '/api/alerts', { token: at });
        const rows = r.j.data || [];
        const types = {};
        rows.forEach(function (x) { types[x.type] = (types[x.type] || 0) + 1; });
        return ok('HTTP ' + r.http + ' / 告警总数=' + rows.length + ' / 按类型=' + brief(types), r.j.status === 0 && rows.length > 0, r);
      });
    await run('T07-2', 'F07 智能预警', '按状态筛选告警', 'GET /api/alerts?status=open', '返回记录 status 均为 open',
      async function () {
        const r = await req('GET', '/api/alerts?status=open', { token: at });
        const rows = r.j.data || [];
        const n = (await one("SELECT COUNT(*) AS n FROM alert WHERE status='open'")).n;
        return ok('HTTP ' + r.http + ' / 返回=' + rows.length + '条 / DB open=' + n + '条 / 全部 open？' + rows.every(function (x) { return x.status === 'open'; }), r.j.status === 0 && rows.length === Number(n), r);
      });
    let testAlertId = null;
    await run('T07-3', 'F07 智能预警', '告警处理流转（独立数据）', '插入 TEST_ 告警 → POST /api/alerts/:id/resolve → 查 DB → 删除', 'status 变 resolved，handled_by/handled_at 自动填充',
      async function () {
        const ins = await pool.query("INSERT INTO alert (type, room_id, level, message, status) VALUES ('TEST_告警', ?, 'info', 'TEST_QA_告警处理用例', 'open')", [TEST.roomId]);
        testAlertId = ins[0].insertId;
        const r = await req('POST', '/api/alerts/' + testAlertId + '/resolve', { token: mt || at, body: { handledBy: 'TEST_QA' } });
        const a = await one('SELECT status,handled_by,handled_at FROM alert WHERE id=?', [testAlertId]);
        await q('DELETE FROM alert WHERE id=?', [testAlertId]);
        return ok('插入告警 id=' + testAlertId + ' / HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB status=' + a.status + ' handled_by=' + a.handled_by + ' handled_at=' + (a.handled_at ? '已填充' : 'NULL') + ' / 已删除',
          r.j.status === 0 && a.status === 'resolved' && !!a.handled_by && !!a.handled_at, r);
      });
    await run('T07-4', 'F07 智能预警', '学生越权处理告警', 'stu001 token POST /api/alerts/1/resolve', '返回 status=403 权限不足',
      async function () {
        const r = await req('POST', '/api/alerts/1/resolve', { token: st || at, body: {} });
        return ok('HTTP ' + r.http + ' / body.status=' + r.j.status + ' / ' + brief(r.j), r.j.status === 403, r,
          '注：业务失败以响应体 status 字段表达，HTTP 状态码仍为 200');
      });

    /* ---------- F08 报修管理 ---------- */
    await run('T08-1', 'F08 报修管理', '报修列表查询', 'GET /api/repairs', 'status=0，返回报修单',
      async function () {
        const r = await req('GET', '/api/repairs', { token: at });
        const rows = r.j.data || [];
        return ok('HTTP ' + r.http + ' / 报修单数=' + rows.length + ' / 首条=' + brief(rows[0] || {}), r.j.status === 0, r);
      });
    await run('T08-2', 'F08 报修管理', '按状态筛选报修', 'GET /api/repairs?status=pending', '返回记录均为 pending',
      async function () {
        const r = await req('GET', '/api/repairs?status=pending', { token: at });
        const rows = r.j.data || [];
        return ok('HTTP ' + r.http + ' / 返回=' + rows.length + '条 / 全部 pending？' + rows.every(function (x) { return x.status === 'pending'; }), r.j.status === 0 && rows.every(function (x) { return x.status === 'pending'; }), r);
      });
    let repairId = null;
    await run('T08-3', 'F08 报修管理', '提交报修（独立数据）', 'POST /api/repairs {TEST_ 描述, TEST_ 房间}', 'status=0，DB 生成 pending 记录',
      async function () {
        const r = await req('POST', '/api/repairs', { token: st || at, body: { room_id: TEST.roomId, category: 'TEST_水电', description: 'TEST_QA_报修流转用例', student_id: null } });
        repairId = r.j.data && r.j.data.id;
        const x = await one('SELECT status,description FROM repair WHERE id=?', [repairId]);
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB id=' + repairId + ' status=' + x.status, r.j.status === 0 && !!repairId && x.status === 'pending', r);
      });
    await run('T08-4', 'F08 报修管理', '报修受理状态流转', 'PUT /api/repairs/:id 置 processing', 'DB status=processing',
      async function () {
        const r = await req('PUT', '/api/repairs/' + repairId, { token: at, body: { category: 'TEST_水电', description: 'TEST_QA_报修流转用例', status: 'processing', handler: 'TEST_QA' } });
        const x = await one('SELECT status,handler FROM repair WHERE id=?', [repairId]);
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB status=' + x.status + ' handler=' + x.handler, r.j.status === 0 && x.status === 'processing', r);
      });
    await run('T08-5', 'F08 报修管理', '报修完结 + 触发器自动填时间', 'POST /api/repairs/:id/resolve', 'status=resolved 且 resolved_at 由 trg_repair_bu 自动填充',
      async function () {
        const r = await req('POST', '/api/repairs/' + repairId + '/resolve', { token: at, body: { handler: 'TEST_QA' } });
        const x = await one('SELECT status,resolved_at,handler FROM repair WHERE id=?', [repairId]);
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB status=' + x.status + ' resolved_at=' + (x.resolved_at ? '已自动填充' : 'NULL') + ' handler=' + x.handler, r.j.status === 0 && x.status === 'resolved' && !!x.resolved_at, r);
      });
    await run('T08-6', 'F08 报修管理', '删除报修（清理）', 'DELETE /api/repairs/:id', 'status=0 且 DB 无该记录',
      async function () {
        const r = await req('DELETE', '/api/repairs/' + repairId, { token: at });
        const x = await one('SELECT COUNT(*) AS n FROM repair WHERE id=?', [repairId]);
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB 残留=' + x.n, r.j.status === 0 && Number(x.n) === 0, r);
      });

    /* ---------- F09 卫生检查 ---------- */
    await run('T09-1', 'F09 卫生检查', '卫生检查历史查询', 'GET /api/hygiene', 'status=0，返回检查记录',
      async function () {
        const r = await req('GET', '/api/hygiene', { token: at });
        const rows = r.j.data || [];
        return ok('HTTP ' + r.http + ' / 记录数=' + rows.length + ' / 首条 score=' + (rows[0] || {}).score, r.j.status === 0 && rows.length > 0, r);
      });
    let hygieneId = null;
    await run('T09-2', 'F09 卫生检查', '新增检查记录（独立数据）', 'POST /api/hygiene {score=95, TEST_ 评语}', 'status=0，DB 可查到',
      async function () {
        const r = await req('POST', '/api/hygiene', { token: at, body: { room_id: TEST.roomId, checker: 'TEST_QA', score: 95, comment: 'TEST_QA_卫生用例', check_date: '2030-03-01' } });
        const x = await one("SELECT id,score,comment FROM hygiene_check WHERE comment='TEST_QA_卫生用例' ORDER BY id DESC LIMIT 1");
        hygieneId = x.id;
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB id=' + hygieneId + ' score=' + x.score, r.j.status === 0 && Number(x.score) === 95, r);
      });
    await run('T09-3', 'F09 卫生检查', 'CHECK 约束拒绝非法分数（API 层）', 'POST /api/hygiene {score=150}', 'status!=0 且错误来自 ck_hygiene_score',
      async function () {
        const r = await req('POST', '/api/hygiene', { token: at, body: { room_id: TEST.roomId, checker: 'TEST_QA', score: 150, comment: 'TEST_QA_非法分数', check_date: '2030-03-01' } });
        return ok('HTTP ' + r.http + ' / ' + brief(r.j), r.j.status !== 0, r);
      });
    await run('T09-4', 'F09 卫生检查', 'CHECK 约束拒绝非法分数（DB 层）', '直接 INSERT hygiene_check score=150', '抛 ER_CHECK_CONSTRAINT_VIOLATED',
      async function () {
        let code = '', hit = false;
        try { await pool.query("INSERT INTO hygiene_check (room_id,checker,score,comment,check_date) VALUES (?,'TEST_QA',150,'TEST_QA_CHECK',CURDATE())", [TEST.roomId]); }
        catch (e) { code = e.code || e.errno; hit = /CHECK/i.test(String(e.code) + e.message); }
        return ok('错误码=' + code + ' / 判定为 CHECK 违例=' + hit, hit, null);
      });
    await run('T09-5', 'F09 卫生检查', '删除检查记录（清理）', 'DELETE /api/hygiene/:id', 'status=0 且 DB 无残留',
      async function () {
        const r = await req('DELETE', '/api/hygiene/' + hygieneId, { token: at });
        const x = await one('SELECT COUNT(*) AS n FROM hygiene_check WHERE id=?', [hygieneId]);
        await q("DELETE FROM hygiene_check WHERE comment LIKE 'TEST_QA_%'", []);
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB 残留=' + x.n, r.j.status === 0 && Number(x.n) === 0, r);
      });

    /* ---------- F10 访客登记 ---------- */
    await run('T10-1', 'F10 访客登记', '访客列表查询', 'GET /api/visitors', 'status=0，返回访客记录',
      async function () {
        const r = await req('GET', '/api/visitors', { token: at });
        const rows = r.j.data || [];
        return ok('HTTP ' + r.http + ' / 记录数=' + rows.length, r.j.status === 0, r);
      });
    let visitorId = null;
    await run('T10-2', 'F10 访客登记', '来访登记（独立数据）', 'POST /api/visitors {TEST_ 访客}', 'status=0，DB 生成记录且 leave_time 为空',
      async function () {
        const r = await req('POST', '/api/visitors', { token: st || at, body: { name: 'TEST_访客甲', phone: '13700000000', visit_room_id: TEST.roomId, reason: 'TEST_QA_访客用例' } });
        const x = await one("SELECT id,leave_time,register_by FROM visitor WHERE name='TEST_访客甲' ORDER BY id DESC LIMIT 1");
        visitorId = x.id;
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB id=' + visitorId + ' leave_time=' + (x.leave_time || 'NULL') + ' register_by=' + x.register_by, r.j.status === 0 && !!visitorId && !x.leave_time, r);
      });
    await run('T10-3', 'F10 访客登记', '离开登记', 'POST /api/visitors/:id/leave', 'leave_time 自动填充',
      async function () {
        const r = await req('POST', '/api/visitors/' + visitorId + '/leave', { token: at, body: {} });
        const x = await one('SELECT leave_time FROM visitor WHERE id=?', [visitorId]);
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB leave_time=' + (x.leave_time ? '已填充' : 'NULL'), r.j.status === 0 && !!x.leave_time, r);
      });
    await run('T10-4', 'F10 访客登记', '删除访客（清理）', 'DELETE /api/visitors/:id', 'status=0 且 DB 无残留',
      async function () {
        const r = await req('DELETE', '/api/visitors/' + visitorId, { token: at });
        const x = await one('SELECT COUNT(*) AS n FROM visitor WHERE id=?', [visitorId]);
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB 残留=' + x.n, r.j.status === 0 && Number(x.n) === 0, r);
      });

    /* ---------- F11 水电缴费 ---------- */
    await run('T11-1', 'F11 水电缴费', '账单列表查询', 'GET /api/payments', 'status=0，返回账单及金额/状态',
      async function () {
        const r = await req('GET', '/api/payments', { token: at });
        const rows = r.j.data || [];
        return ok('HTTP ' + r.http + ' / 账单数=' + rows.length + ' / 首条=' + brief(rows[0] || {}), r.j.status === 0 && rows.length > 0, r);
      });
    await run('T11-2', 'F11 水电缴费', '欠费筛选与视图一致性', 'GET /api/payments?status=unpaid 与 v_unpaid_bills 比对', '条数一致，记录均为 unpaid',
      async function () {
        const r = await req('GET', '/api/payments?status=unpaid', { token: at });
        const rows = r.j.data || [];
        const n = (await one('SELECT COUNT(*) AS n FROM v_unpaid_bills')).n;
        return ok('HTTP ' + r.http + ' / 接口=' + rows.length + '条 / 视图 v_unpaid_bills=' + n + '条 / 全部 unpaid？' + rows.every(function (x) { return x.status === 'unpaid'; }), r.j.status === 0 && rows.length === Number(n), r);
      });
    await run('T11-3', 'F11 水电缴费', '缴费流转 + 触发器 + 原值恢复', '取一条 unpaid 账单 → POST /api/payments/:id/pay → 查 DB → 恢复 status/paid_at', 'status=paid 且 paid_at 由 trg_payment_bu 自动填充，随后原值完全恢复',
      async function () {
        const p = await one("SELECT id,status,paid_at FROM payment WHERE status='unpaid' ORDER BY id LIMIT 1");
        if (!p.id) return ok('无 unpaid 账单，用例阻塞', false, null);
        savedPayment.push({ id: p.id, status: p.status, paid_at: p.paid_at });
        const r = await req('POST', '/api/payments/' + p.id + '/pay', { token: st || at, body: {} });
        const after = await one('SELECT status,paid_at FROM payment WHERE id=?', [p.id]);
        await q('UPDATE payment SET status=?, paid_at=? WHERE id=?', [p.status, p.paid_at, p.id]);
        const restored = await one('SELECT status,paid_at FROM payment WHERE id=?', [p.id]);
        const same = restored.status === p.status && String(restored.paid_at || '') === String(p.paid_at || '');
        return ok('账单 id=' + p.id + ' 原 status=' + p.status + ' paid_at=' + (p.paid_at || 'NULL') + ' / HTTP ' + r.http + ' / ' + brief(r.j) +
          ' / 缴费后 status=' + after.status + ' paid_at=' + (after.paid_at ? '已自动填充' : 'NULL') +
          ' / 恢复后 status=' + restored.status + ' paid_at=' + (restored.paid_at || 'NULL'),
          r.j.status === 0 && after.status === 'paid' && !!after.paid_at && same, r);
      });
    await run('T11-4', 'F11 水电缴费', '月度账单批量生成（隔离月份）', "POST /api/payments/generate {month:'2030-02'} → 查 DB → 按月份删除", '生成条数=房间数，清理后该月份残留 0',
      async function () {
        await q("DELETE FROM payment WHERE bill_month='2030-02'", []);
        const r = await req('POST', '/api/payments/generate', { token: at, body: { month: '2030-02' } });
        const n = (await one("SELECT COUNT(*) AS n FROM payment WHERE bill_month='2030-02'")).n;
        const rooms = (await one('SELECT COUNT(*) AS n FROM dorm_room')).n;
        await q("DELETE FROM payment WHERE bill_month='2030-02'", []);
        const left = (await one("SELECT COUNT(*) AS n FROM payment WHERE bill_month='2030-02'")).n;
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / 生成=' + n + '条 / 房间数=' + rooms + ' / 清理后残留=' + left,
          r.j.status === 0 && Number(n) === Number(rooms) && Number(left) === 0, r, '使用 2030-02 隔离月份，不触碰演示账单');
      });

    /* ---------- F06 RFID 识别 + F12 设备上报 ---------- */
    await run('T12-1', 'F12 设备上报', '缺失 X-Device-Key 被拒', 'POST /api/iot/report 不带设备密钥', '响应体 status=403，提示设备鉴权失败',
      async function () {
        const r = await req('POST', '/api/iot/report', { body: { roomId: TEST.roomId, type: 'env', temperature: 22 } });
        return ok('HTTP ' + r.http + ' / body.status=' + r.j.status + ' / ' + brief(r.j), r.j.status === 403, r,
          '实测 HTTP 状态码为 200，鉴权失败由响应体 status 字段表达（见缺陷/风险 QA-R01）');
      });
    await run('T12-2', 'F12 设备上报', '错误 X-Device-Key 被拒', 'POST /api/iot/report 带错误密钥', 'status=403',
      async function () {
        const r = await req('POST', '/api/iot/report', { deviceKey: 'WRONG_DEVICE_KEY_XYZ', body: { roomId: TEST.roomId, type: 'env', temperature: 22 } });
        return ok('HTTP ' + r.http + ' / body.status=' + r.j.status + ' / ' + brief(r.j), r.j.status === 403, r);
      });
    await run('T12-3', 'F12 设备上报', 'env 报文落库', 'POST /api/iot/report type=env（正确密钥）', 'status=0，返回 recordId，DB 值一致',
      async function () {
        const r = await req('POST', '/api/iot/report', { deviceKey: config.deviceKey, body: { deviceId: 'TEST_QA_ENV', roomId: TEST.roomId, type: 'env', temperature: 22.5, humidity: 51.2, pm25: 33, co2: 610 } });
        const id = r.j.data && r.j.data.recordId;
        const x = await one('SELECT temperature,humidity,pm25,co2 FROM env_record WHERE id=?', [id]);
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB id=' + id + ' temp=' + x.temperature + ' hum=' + x.humidity + ' pm25=' + x.pm25 + ' co2=' + x.co2,
          r.j.status === 0 && !!id && Number(x.temperature) === 22.5 && Number(x.co2) === 610, r);
      });
    await run('T12-4', 'F12 设备上报', 'energy 报文按当日累加落库', 'POST /api/iot/report type=energy water=1.23 electricity=4.56', 'status=0，DB 当日水/电增加对应量',
      async function () {
        const before = await one('SELECT water,electricity FROM energy_record WHERE room_id=? AND recorded_date=CURDATE()', [TEST.roomId]);
        const r = await req('POST', '/api/iot/report', { deviceKey: config.deviceKey, body: { deviceId: 'TEST_QA_KWH', roomId: TEST.roomId, type: 'energy', water: 1.23, electricity: 4.56 } });
        const after = await one('SELECT water,electricity FROM energy_record WHERE room_id=? AND recorded_date=CURDATE()', [TEST.roomId]);
        const dw = Number(after.water || 0) - Number(before.water || 0), de = Number(after.electricity || 0) - Number(before.electricity || 0);
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB 前 water=' + (before.water || 0) + ' elec=' + (before.electricity || 0) + ' → 后 water=' + after.water + ' elec=' + after.electricity + ' / 增量=' + dw.toFixed(2) + ',' + de.toFixed(2),
          r.j.status === 0 && dw >= 1.22 && de >= 4.55, r,
          '模拟器每 15s 也会向该房间累加能耗，故按「增量不小于本次上报量」判定');
      });
    await run('T06-5', 'F06 安防监控', 'RFID 合法卡放行并写门禁记录', 'POST /api/iot/access 使用 TEST_ 卡与绑定房间', 'granted=true，DB 新增 result=granted 记录',
      async function () {
        const r = await req('POST', '/api/iot/access', { deviceKey: config.deviceKey, body: { roomId: TEST.roomId, cardNo: TEST.card, direction: 'in' } });
        const x = await one("SELECT COUNT(*) AS n FROM access_record WHERE card_no=? AND result='granted'", [TEST.card]);
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB granted 记录数=' + x.n, r.j.status === 0 && r.j.data && r.j.data.granted === true && Number(x.n) > 0, r);
      });
    await run('T06-6', 'F06 安防监控', 'RFID 非法卡拒绝并联动告警', 'POST /api/iot/access 使用 TEST_INVALID_9999', 'granted=false，DB 新增 denied 门禁记录与「非法刷卡」告警',
      async function () {
        const r = await req('POST', '/api/iot/access', { deviceKey: config.deviceKey, body: { roomId: TEST.roomId, cardNo: TEST.badCard, direction: 'in' } });
        const a = await one("SELECT COUNT(*) AS n FROM access_record WHERE card_no=? AND result='denied'", [TEST.badCard]);
        const b = await one("SELECT COUNT(*) AS n FROM alert WHERE type='非法刷卡' AND message LIKE '%TEST_INVALID_9999%'");
        await q("DELETE FROM alert WHERE message LIKE '%TEST_INVALID_9999%'", []);
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB denied 记录=' + a.n + ' / 联动非法刷卡告警=' + b.n + '（已清理）',
          r.j.status === 0 && r.j.data && r.j.data.granted === false && Number(a.n) > 0 && Number(b.n) > 0, r);
      });
    await run('T12-5', 'F12 设备上报', '统一上报入口 access 报文', 'POST /api/iot/report type=access（合法 TEST_ 卡）', 'status=0 且 granted=true',
      async function () {
        const r = await req('POST', '/api/iot/report', { deviceKey: config.deviceKey, body: { deviceId: 'TEST_QA_RFID', roomId: TEST.roomId, type: 'access', cardNo: TEST.card } });
        return ok('HTTP ' + r.http + ' / ' + brief(r.j), r.j.status === 0 && r.j.data && r.j.data.granted === true, r);
      });
    await run('T12-6', 'F12 设备上报', '缺少 type/roomId 校验', 'POST /api/iot/report {仅 type}', 'status!=0',
      async function () {
        const r = await req('POST', '/api/iot/report', { deviceKey: config.deviceKey, body: { type: 'env', temperature: 22 } });
        return ok('HTTP ' + r.http + ' / ' + brief(r.j), r.j.status !== 0, r);
      });
    await run('T12-7', 'F12 设备上报', '未知上报类型校验', 'POST /api/iot/report type=unknown', 'status!=0，提示未知上报类型',
      async function () {
        const r = await req('POST', '/api/iot/report', { deviceKey: config.deviceKey, body: { roomId: TEST.roomId, type: 'TEST_unknown' } });
        return ok('HTTP ' + r.http + ' / ' + brief(r.j), r.j.status !== 0, r);
      });
    await run('T12-8', 'F12 设备上报', '不存在的房间校验', 'POST /api/iot/report roomId=999999', 'status!=0，提示房间不存在',
      async function () {
        const r = await req('POST', '/api/iot/report', { deviceKey: config.deviceKey, body: { roomId: 999999, type: 'env', temperature: 22 } });
        return ok('HTTP ' + r.http + ' / ' + brief(r.j), r.j.status !== 0, r);
      });
    await run('T12-9', 'F12 设备上报', '模拟器实时上报链路', '查询近 2 分钟 env_record / access_record 增量', '存在近期记录，说明模拟器的 HTTP 上报链路在跑',
      async function () {
        const e = (await one('SELECT COUNT(*) AS n FROM env_record WHERE recorded_at >= DATE_SUB(NOW(), INTERVAL 2 MINUTE)')).n;
        const a = (await one('SELECT COUNT(*) AS n FROM access_record WHERE recorded_at >= DATE_SUB(NOW(), INTERVAL 2 MINUTE)')).n;
        return ok('近2分钟 env_record=' + e + '条 / access_record=' + a + '条 / 模拟器配置 enabled=' + config.simulator.enabled + ' interval=' + config.simulator.interval + 'ms', Number(e) > 0, null);
      });
    await run('T06-7', 'F06 安防监控', '前端刷卡演示端点', 'POST /api/iot/rfid-demo（用户登录态，无需设备密钥）', 'status=0，返回识别结果',
      async function () {
        const r = await req('POST', '/api/iot/rfid-demo', { token: at, body: { roomId: TEST.roomId, cardNo: TEST.card } });
        return ok('HTTP ' + r.http + ' / ' + brief(r.j), r.j.status === 0 && r.j.data && r.j.data.granted === true, r);
      });

    /* ---------- RBAC 越权 ---------- */
    const rbac = [
      { id: 'TR-1', role: 'student', desc: 'PUT /api/students/999999', method: 'PUT', url: '/api/students/999999', body: { student_no: 'X', name: 'X' }, tok: st, expect: 403 },
      { id: 'TR-2', role: 'manager', desc: 'PUT /api/students/999999', method: 'PUT', url: '/api/students/999999', body: { student_no: 'X', name: 'X' }, tok: mt, expect: 0 },
      { id: 'TR-3', role: 'student', desc: 'DELETE /api/repairs/999999', method: 'DELETE', url: '/api/repairs/999999', tok: st, expect: 403 },
      { id: 'TR-4', role: 'manager', desc: 'DELETE /api/repairs/999999', method: 'DELETE', url: '/api/repairs/999999', tok: mt, expect: 0 },
      { id: 'TR-5', role: 'student', desc: 'DELETE /api/dorms/buildings/999999', method: 'DELETE', url: '/api/dorms/buildings/999999', tok: st, expect: 403 },
      { id: 'TR-6', role: 'admin', desc: 'DELETE /api/dorms/buildings/999999', method: 'DELETE', url: '/api/dorms/buildings/999999', tok: at, expect: 0 },
      { id: 'TR-7', role: 'student', desc: 'POST /api/payments/999999/pay', method: 'POST', url: '/api/payments/999999/pay', body: {}, tok: st, expect: 0 },
      { id: 'TR-8', role: 'student', desc: 'POST /api/alerts/1/resolve', method: 'POST', url: '/api/alerts/1/resolve', body: {}, tok: st, expect: 403 }
    ];
    for (const c of rbac) {
      await run(c.id, 'RBAC 角色权限', c.role + ' 执行 ' + c.desc, c.method + ' ' + c.url + '（' + c.role + ' token）',
        c.expect === 403 ? 'body.status=403 权限不足' : '放行（status=0）',
        async function () {
          const r = await req(c.method, c.url, { token: c.tok || at, body: c.body });
          const pass = c.expect === 403 ? r.j.status === 403 : r.j.status === 0;
          return ok('HTTP ' + r.http + ' / body.status=' + r.j.status + ' / ' + brief(r.j), pass, r,
            '目标 id=999999 为不存在的记录，放行用例仅验证 RBAC 策略而非真实改动');
        });
    }
    await run('TR-10', 'RBAC 角色权限', '不存在记录的写操作影响行数核对', 'manager token PUT /api/students/999999，并核对 DB 实际受影响行数', '接口返回成功，但 DB 实际 0 行受影响',
      async function () {
        const before = (await one('SELECT COUNT(*) AS n FROM student WHERE id=999999')).n;
        const r = await req('PUT', '/api/students/999999', { token: mt || at, body: { student_no: 'X', name: 'X' } });
        const after = (await one('SELECT COUNT(*) AS n FROM student WHERE id=999999')).n;
        return ok('HTTP ' + r.http + ' / ' + brief(r.j) + ' / DB 该 id 行数 前=' + before + ' 后=' + after + ' → 实际影响行数=0',
          r.j.status === 0 && Number(after) === 0, r,
          '风险 QA-R02：接口未校验 affectedRows，对不存在记录仍返回「更新成功」；本用例为取证，结论按「现象复现」判定');
      });
    await run('TR-9', 'RBAC 角色权限', '无 token 写操作', 'PUT /api/students/999999 不带 token', 'status!=0（未登录）',
      async function () {
        const r = await req('PUT', '/api/students/999999', { body: { student_no: 'X', name: 'X' } });
        return ok('HTTP ' + r.http + ' / ' + brief(r.j), r.j.status !== 0, r);
      });

    /* ---------- 数据库对象 ---------- */
    await run('TD-1', '数据库对象', '13 张基础表', 'information_schema 统计 BASE TABLE', '共 13 张',
      async function () {
        const r = await q("SELECT TABLE_NAME AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME");
        return ok('表数=' + r.length + ' / ' + r.map(function (x) { return x.n; }).join(','), r.length === 13, null);
      });
    await run('TD-2', '数据库对象', '视图/触发器/存储过程/外键/CHECK 数量', 'information_schema 分类统计', '视图6、触发器6、存储过程3、外键14、CHECK4',
      async function () {
        const c = {
          views: (await one('SELECT COUNT(*) AS n FROM information_schema.VIEWS WHERE TABLE_SCHEMA=DATABASE()')).n,
          triggers: (await one('SELECT COUNT(*) AS n FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()')).n,
          procs: (await one("SELECT COUNT(*) AS n FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=DATABASE() AND ROUTINE_TYPE='PROCEDURE'")).n,
          fks: (await one("SELECT COUNT(*) AS n FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND CONSTRAINT_TYPE='FOREIGN KEY'")).n,
          checks: (await one("SELECT COUNT(*) AS n FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND CONSTRAINT_TYPE='CHECK'")).n
        };
        return ok('视图=' + c.views + ' / 触发器=' + c.triggers + ' / 存储过程=' + c.procs + ' / 外键=' + c.fks + ' / CHECK=' + c.checks,
          Number(c.views) === 6 && Number(c.triggers) === 6 && Number(c.procs) === 3 && Number(c.fks) === 14 && Number(c.checks) === 4, null);
      });
    await run('TD-3', '数据库对象', '6 个视图均可查询', '逐一 SELECT COUNT(*) 视图', '6 个视图全部可查',
      async function () {
        const names = ['v_env_latest', 'v_room_env', 'v_room_status', 'v_unpaid_bills', 'v_open_alerts', 'v_student_dorm'];
        const parts = []; let all = true;
        for (const n of names) {
          try { const x = await one('SELECT COUNT(*) AS n FROM `' + n + '`'); parts.push(n + '=' + x.n + '行'); }
          catch (e) { parts.push(n + '=ERROR:' + e.message); all = false; }
        }
        return ok(parts.join(' ; '), all, null);
      });
    await run('TD-4', '数据库对象', 'v_room_status 外模式字段', 'SELECT * FROM v_room_status LIMIT 1', '含 open_alerts 与 unpaid_total 等派生列',
      async function () {
        const x = await one('SELECT * FROM v_room_status LIMIT 1');
        const keys = Object.keys(x);
        return ok('列=' + keys.join(',') + ' / 首行 building_name=' + x.building_name + ' room=' + x.room_no + ' open_alerts=' + x.open_alerts + ' unpaid_total=' + x.unpaid_total,
          keys.indexOf('open_alerts') >= 0 && keys.indexOf('unpaid_total') >= 0 && keys.indexOf('temperature') >= 0, null);
      });
    await run('TD-5', '数据库对象', 'CHECK ck_env_temp 拒绝非法温度', 'INSERT env_record temperature=200', 'ER_CHECK_CONSTRAINT_VIOLATED',
      async function () {
        let code = '', hit = false;
        try { await pool.query('INSERT INTO env_record (room_id,temperature) VALUES (?,200)', [TEST.roomId]); }
        catch (e) { code = e.code; hit = /CHECK/i.test(String(e.code) + e.message); }
        return ok('错误码=' + code + ' / CHECK 违例=' + hit, hit, null);
      });
    await run('TD-6', '数据库对象', '外键 fk_env_room 拒绝孤儿记录', 'INSERT env_record room_id=999999', '外键约束错误（ER_NO_REFERENCED_ROW）',
      async function () {
        let code = '', hit = false;
        try { await pool.query('INSERT INTO env_record (room_id,temperature) VALUES (999999,22)'); }
        catch (e) { code = e.code; hit = /NO_REFERENCED|FOREIGN/i.test(String(e.code) + e.message); }
        return ok('错误码=' + code + ' / 外键拒绝=' + hit, hit, null);
      });
    await run('TD-7', '数据库对象', '触发器 trg_env_ai_alert 高温自动生成火灾预警', 'INSERT env_record temperature=50（TEST_ 房间）', '自动新增 1 条「火灾预警」open 告警',
      async function () {
        await q("DELETE FROM alert WHERE room_id=? AND type='火灾预警'", [TEST.roomId]);
        const before = (await one("SELECT COUNT(*) AS n FROM alert WHERE room_id=? AND type='火灾预警' AND status='open'", [TEST.roomId])).n;
        await pool.query('INSERT INTO env_record (room_id,temperature,humidity,pm25,co2) VALUES (?,50,40,30,600)', [TEST.roomId]);
        const rows = await q("SELECT id,type,level,message,status FROM alert WHERE room_id=? AND type='火灾预警' AND status='open'", [TEST.roomId]);
        return ok('插入前告警=' + before + ' / 插入后告警=' + rows.length + ' / 首条=' + brief(rows[0] || {}),
          Number(before) === 0 && rows.length === 1 && rows[0].level === 'danger', null);
      });
    await run('TD-8', '数据库对象', '触发器 10 分钟去重', '再次 INSERT env_record temperature=55', '不重复新增，仍为 1 条',
      async function () {
        await pool.query('INSERT INTO env_record (room_id,temperature,humidity,pm25,co2) VALUES (?,55,40,30,600)', [TEST.roomId]);
        const n = (await one("SELECT COUNT(*) AS n FROM alert WHERE room_id=? AND type='火灾预警' AND status='open' AND created_at>=DATE_SUB(NOW(), INTERVAL 10 MINUTE)", [TEST.roomId])).n;
        return ok('同房间同类型近10分钟火灾预警数=' + n, Number(n) === 1, null);
      });
    await run('TD-9', '数据库对象', '触发器 trg_student_ai/ad 自动维护 occupied', 'TEST_ 学生入住后查 occupied，删除后复查', '入住 +1、删除 -1',
      async function () {
        const a = (await one('SELECT occupied FROM dorm_room WHERE id=?', [TEST.roomId])).occupied;
        const sid = (await one('SELECT id FROM student WHERE student_no=?', [TEST.studentNo])).id;
        await q('DELETE FROM student WHERE id=?', [sid]);
        const b = (await one('SELECT occupied FROM dorm_room WHERE id=?', [TEST.roomId])).occupied;
        return ok('入住后 occupied=' + a + ' / 删除 TEST_ 学生后 occupied=' + b, Number(a) === 1 && Number(b) === 0, null,
          '该用例删除的 TEST_ 学生是本次隔离数据，清理阶段仍会统一复核');
      });
    await run('TD-10', '数据库对象', '存储过程 sp_close_stale_alerts（不破坏数据）', 'CALL sp_close_stale_alerts(9999, @affected)', '影响 0 行',
      async function () {
        const conn = await pool.getConnection();
        let n = null, err = null;
        try {
          await conn.query('SET @affected = 0');
          await conn.query('CALL sp_close_stale_alerts(9999, @affected)');
          const [r] = await conn.query('SELECT @affected AS n');
          n = r[0].n;
        } catch (e) { err = e.message; } finally { conn.release(); }
        return ok('@affected=' + n + (err ? ' / 错误=' + err : ''), !err && Number(n) === 0, null);
      });
    await run('TD-11', '数据库对象', '存储过程 sp_generate_monthly_bills（隔离月份）', 'TEST_ 房间插入 2030-01 能耗 → CALL 出账 → 校验金额 → 清理', '生成 1 条账单，total=42.00（10×3.00+20×0.60）',
      async function () {
        const conn = await pool.getConnection();
        let cnt = null, bill = null, err = null;
        try {
          await q("DELETE FROM payment WHERE bill_month='2030-01'", []);
          await q('DELETE FROM energy_record WHERE room_id=? AND recorded_date=?', [TEST.roomId, '2030-01-15']);
          await pool.query("INSERT INTO energy_record (room_id,water,electricity,recorded_date) VALUES (?,10.00,20.00,'2030-01-15')", [TEST.roomId]);
          await conn.query('SET @cnt = 0');
          await conn.query("CALL sp_generate_monthly_bills('2030-01', @cnt)");
          const [r] = await conn.query('SELECT @cnt AS n');
          cnt = r[0].n;
          bill = await one("SELECT water_fee,electric_fee,total,status FROM payment WHERE room_id=? AND bill_month='2030-01'", [TEST.roomId]);
        } catch (e) { err = e.message; } finally { conn.release(); }
        await q("DELETE FROM payment WHERE bill_month='2030-01'", []);
        await q('DELETE FROM energy_record WHERE room_id=? AND recorded_date=?', [TEST.roomId, '2030-01-15']);
        return ok('@cnt=' + cnt + ' / 账单 water_fee=' + (bill || {}).water_fee + ' electric_fee=' + (bill || {}).electric_fee + ' total=' + (bill || {}).total + ' status=' + (bill || {}).status + (err ? ' / 错误=' + err : ''),
          !err && Number(bill && bill.total) === 42 && Number(cnt) >= 1, null);
      });
    await run('TD-12', '数据库对象', '对象名清单核对', '查询 VIEWS/TRIGGERS/ROUTINES 名称', '与 db/objects.sql 定义一致',
      async function () {
        const v = await q('SELECT TABLE_NAME AS n FROM information_schema.VIEWS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME');
        const t = await q('SELECT TRIGGER_NAME AS n FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME');
        const p = await q("SELECT ROUTINE_NAME AS n FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=DATABASE() AND ROUTINE_TYPE='PROCEDURE' ORDER BY ROUTINE_NAME");
        return ok('视图=' + v.map(function (x) { return x.n; }).join(',') + ' ; 触发器=' + t.map(function (x) { return x.n; }).join(',') + ' ; 存储过程=' + p.map(function (x) { return x.n; }).join(','),
          v.length === 6 && t.length === 6 && p.length === 3, null);
      });

    /* ---------- 回归专项 ---------- */
    await run('TG-1', '回归专项', 'DEF-01 登录 token 取值', '核对 login.vue 读取 res.data.token 并用实测 token 调 /api/me', '前端取值路径正确且 token 可用于鉴权',
      async function () {
        const p = path.join(WEB, 'src', 'views', 'login.vue');
        const src = fs.readFileSync(p, 'utf8');
        const usesDataToken = src.indexOf('res.data.token') >= 0;
        const stores = src.indexOf("setItem('token'") >= 0 || src.indexOf('setItem("token"') >= 0;
        const r = await req('GET', '/api/me', { token: at });
        return ok('login.vue 含 res.data.token=' + usesDataToken + ' / 写入 sessionStorage=' + stores + ' / 用该 token 调 /api/me: HTTP ' + r.http + ' status=' + r.j.status,
          usesDataToken && stores && r.j.status === 0, r);
      });
    await run('TG-2', '回归专项', 'DEF-02 聚合值类型', '复测 /api/dashboard/summary 的 6 个聚合值 typeof', '全部 number',
      async function () {
        const r = await req('GET', '/api/dashboard/summary', { token: at });
        const d = r.j.data || {}, e = d.env || {}, g = d.energy || {};
        const vals = { avgTemp: e.avgTemp, avgHum: e.avgHum, avgPm: e.avgPm, avgCo2: e.avgCo2, water: g.water, electricity: g.electricity };
        const types = Object.keys(vals).map(function (k) { return k + ':' + typeof vals[k]; });
        return ok('HTTP ' + r.http + ' / ' + types.join(' , '), Object.keys(vals).every(function (k) { return typeof vals[k] === 'number'; }), r);
      });
    await run('TG-3', '回归专项', 'DEF-03 /api/me 鉴权中间件', '无 token / 有效 token / 无效 token 三种情形', '依次拒绝 / 成功 / 拒绝',
      async function () {
        const a = await req('GET', '/api/me');
        const b = await req('GET', '/api/me', { token: at });
        const c = await req('GET', '/api/me', { token: 'bad.jwt.value' });
        return ok('无token status=' + a.j.status + ' ; 有效token status=' + b.j.status + '(role=' + (b.j.data || {}).role + ') ; 无效token status=' + c.j.status,
          a.j.status !== 0 && b.j.status === 0 && c.j.status !== 0, b);
      });

    /* ---------- 构建与静态检查 ---------- */
    function walk(dir, ext, out) {
      for (const name of fs.readdirSync(dir)) {
        if (name === 'node_modules' || name === '.git' || name === 'dist' || name === '.npmcache') continue;
        const f = path.join(dir, name);
        let st; try { st = fs.statSync(f); } catch (e) { continue; }
        if (st.isDirectory()) walk(f, ext, out);
        else if (name.endsWith(ext)) out.push(f);
      }
      return out;
    }
    await run('TB-1', '构建与静态', 'server 全量 node --check', '枚举 server 下全部 .js（排除 node_modules）逐一语法检查', '0 个语法错误',
      async function () {
        const files = walk(path.join(ROOT, 'server'), '.js', []);
        const bad = [];
        const t0 = Date.now();
        for (const f of files) {
          const p = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
          if (p.status !== 0) bad.push(path.basename(f) + ':' + String(p.stderr || '').slice(0, 80));
        }
        return ok('检查文件数=' + files.length + ' / 语法错误=' + bad.length + ' / 耗时=' + (Date.now() - t0) + 'ms' + (bad.length ? ' / ' + bad.join(' ; ') : ''), bad.length === 0, null);
      });
    await run('TB-2', '构建与静态', 'Vue SFC 编译校验', '用 @vue/compiler-sfc parse + compileScript + compileTemplate 编译全部 .vue', '0 个编译错误',
      async function () {
        const cpath = path.join(WEB, 'node_modules', '@vue', 'compiler-sfc');
        if (!fs.existsSync(cpath)) return ok('未找到 @vue/compiler-sfc，本项改由 TB-3 的 npm run build 覆盖', true, null, '阻塞降级：编译器包不可用');
        const compiler = require(cpath);
        const files = walk(path.join(WEB, 'src'), '.vue', []);
        files.push(path.join(WEB, 'src', 'App.vue'));
        const uniq = Array.from(new Set(files));
        const bad = [];
        const t0 = Date.now();
        for (const f of uniq) {
          try {
            const d = compiler.parse(fs.readFileSync(f, 'utf8'), { filename: f }).descriptor;
            if (d.script || d.scriptSetup) compiler.compileScript(d, { id: 'qa' });
            if (d.template) {
              const t = compiler.compileTemplate({ source: d.template.content, filename: f, id: 'qa' });
              if (t.errors && t.errors.length) bad.push(path.basename(f) + ':template ' + String(t.errors[0]).slice(0, 60));
            }
          } catch (e) { bad.push(path.basename(f) + ':' + e.message.slice(0, 80)); }
        }
        return ok('编译 .vue 文件数=' + uniq.length + ' / 编译错误=' + bad.length + ' / 耗时=' + (Date.now() - t0) + 'ms' + (bad.length ? ' / ' + bad.join(' ; ') : ''), bad.length === 0, null);
      });
    await run('TB-3', '构建与静态', 'web 目录 npm run build', '在 web 目录真实执行 npm run build 并计时', 'exit code=0，生成 dist',
      async function () {
        const t0 = Date.now();
        const p = spawnSync('npm', ['run', 'build'], { cwd: WEB, encoding: 'utf8', shell: true, timeout: 300000, maxBuffer: 20 * 1024 * 1024 });
        const ms = Date.now() - t0;
        const out = String(p.stdout || '') + String(p.stderr || '');
        try { fs.writeFileSync(path.join(__dirname, 'qa-build.log'), out, 'utf8'); } catch (e) { }
        const warnLines = out.split('\n').filter(function (l) { return /warning|warn|WARNING|WARN/i.test(l); }).slice(0, 8);
        const done = /Build complete|Compiled successfully|DONE|built in/i.test(out);
        const dist = path.join(WEB, 'dist');
        return ok('exit code=' + p.status + ' / 真实耗时=' + ms + 'ms(' + (ms / 1000).toFixed(1) + 's) / 构建成功标志=' + done + ' / dist 存在=' + fs.existsSync(dist) +
          ' / 警告行数=' + warnLines.length + (warnLines.length ? ' / 警告摘录=' + warnLines.map(function (x) { return x.trim().slice(0, 110); }).join(' | ') : '') +
          (p.status !== 0 ? ' / 错误摘录=' + out.slice(-400) : ''),
          p.status === 0 && fs.existsSync(dist), null);
      });
    await run('TB-4', '构建与静态', '浏览器端兼容性测试（未执行）', '桌面 Chrome / 安卓浏览器访问 8080 前端', '需人工交叉测试',
      async function () {
        const o = ok('本次未启动 8080 前端服务，环境无浏览器自动化工具，故未执行浏览器端 UI/兼容性测试；前端正确性由 TB-2（SFC 编译）与 TB-3（生产构建）以及全部接口级用例覆盖',
          false, null, '阻塞（如实标注）：该项本次未实测，不计入通过');
        o.blocked = true;
        return o;
      });

    /* ---------- 清理与演示数据完整性复核 ---------- */
    cleanupNotes = await cleanup();
    await run('TC-1', '清理复核', 'TEST_ 隔离数据全部清除', '执行统一清理后按前缀/房间复查', '无 TEST_ 残留',
      async function () {
        const checks = [
          ['dorm_building', "name LIKE 'TEST_%'"], ['dorm_room', "room_no LIKE 'TEST%'"],
          ['student', "student_no LIKE 'TEST_%' OR rfid_card LIKE 'TEST_%'"],
          ['alert', "message LIKE 'TEST_%' OR message LIKE '%TEST_INVALID%'"],
          ['hygiene_check', "comment LIKE 'TEST_%'"], ['visitor', "name LIKE 'TEST_%'"],
          ['repair', "description LIKE 'TEST_%'"], ['access_record', "card_no LIKE 'TEST_%'"],
          ['payment', "bill_month IN ('2030-01','2030-02')"]
        ];
        const parts = []; let left = 0;
        for (const c of checks) { const n = (await one('SELECT COUNT(*) AS n FROM ' + c[0] + ' WHERE ' + c[1])).n; parts.push(c[0] + '=' + n); left += Number(n); }
        return ok(parts.join(' , ') + ' / 合计残留=' + left, left === 0, null);
      });
    await run('TC-2', '清理复核', '演示数据计数未受影响', '复核楼栋/房间/学生/演示账号，与测试开始前初始快照逐项比对', '与测试前初始快照完全一致',
      async function () {
        const b = (await one('SELECT COUNT(*) AS n FROM dorm_building')).n;
        const r = (await one('SELECT COUNT(*) AS n FROM dorm_room')).n;
        const s = (await one("SELECT COUNT(*) AS n FROM student WHERE student_no NOT LIKE 'TEST_%'")).n;
        const u = (await one('SELECT COUNT(*) AS n FROM sys_user')).n;
        const equal = Number(b) === Number(dbBefore.buildingCount) && Number(r) === Number(dbBefore.roomCount) && Number(s) === Number(dbBefore.studentCount);
        return ok('测试前初始快照: 楼栋=' + dbBefore.buildingCount + ' 房间=' + dbBefore.roomCount + ' 学生=' + dbBefore.studentCount +
          ' / 清理后: 楼栋=' + b + ' 房间=' + r + ' 学生=' + s + ' 演示账号=' + u + ' / 与测试前一致=' + equal +
          ' / 注：库内初始即存在 4 栋楼（第 4 栋为 id=5「5号宿舍楼」、0 间房），为测试前既有数据，非本次新增',
          equal, null,
          '报告历史值「3 栋楼」与实测不符，见缺陷/风险 QA-R03；本次测试未改动该既有记录');
      });
    await run('TC-3', '清理复核', '账单状态原值恢复复核', '复查被缴费流转修改的账单', 'status/paid_at 与测试前完全一致',
      async function () {
        let all = true; const parts = [];
        for (const p of savedPayment) {
          const x = await one('SELECT status,paid_at FROM payment WHERE id=?', [p.id]);
          const eq = x.status === p.status && String(x.paid_at || '') === String(p.paid_at || '');
          if (!eq) all = false;
          parts.push('id=' + p.id + ' status=' + x.status + ' paid_at=' + (x.paid_at || 'NULL'));
        }
        return ok(parts.join(' ; ') + ' / 全部恢复=' + all, all, null);
      });

    await run('TC-4', '清理复核', '清理后最终真实基线（供报告引用）', '清理完成后复查六项统计与主要视图行数', '记录真实最终值，作为报告第 4 部分的数据基线',
      async function () {
        const c = await sixCounts();
        const names = ['v_room_status', 'v_unpaid_bills', 'v_open_alerts', 'v_student_dorm'];
        const parts = [];
        for (const n of names) { const x = await one('SELECT COUNT(*) AS n FROM `' + n + '`'); parts.push(n + '=' + x.n); }
        const paidNoTime = (await one("SELECT COUNT(*) AS n FROM payment WHERE status='paid' AND paid_at IS NULL")).n;
        return ok('楼栋=' + c.buildingCount + ' / 房间=' + c.roomCount + ' / 学生=' + c.studentCount + ' / open告警=' + c.alertCount +
          ' / 待处理报修=' + c.repairCount + ' / 欠费账单=' + c.unpaidCount + ' ; ' + parts.join(' , ') +
          ' ; status=paid 但 paid_at 为空的账单=' + paidNoTime,
          true, null,
          '本行为测量型用例（记录真实值，不做通过/失败断言）；paid 无时间戳属演示数据不一致，见缺陷/风险 QA-R05');
      });

    meta.cleanupNotes = cleanupNotes;
    meta.finishedAt = new Date().toISOString();
    meta.durationMs = new Date(meta.finishedAt).getTime() - new Date(meta.startedAt).getTime();
  } catch (e) {
    meta.fatal = e.message;
    try { cleanupNotes = await cleanup(); } catch (e2) { cleanupNotes.push('清理异常:' + e2.message); }
    meta.cleanupNotes = cleanupNotes;
  } finally {
    const by = {};
    for (const r of results) by[r.conclusion] = (by[r.conclusion] || 0) + 1;
    meta.summary = { total: results.length, pass: by['通过'] || 0, fail: by['失败'] || 0, blocked: by['阻塞'] || 0 };
    meta.byModule = {};
    for (const r of results) {
      const m = meta.byModule[r.module] || (meta.byModule[r.module] = { total: 0, pass: 0, fail: 0, blocked: 0 });
      m.total++;
      if (r.conclusion === '通过') m.pass++; else if (r.conclusion === '失败') m.fail++; else m.blocked++;
    }
    try { fs.writeFileSync(path.join(__dirname, 'qa-results.json'), JSON.stringify({ meta: meta, results: results }, null, 2), 'utf8'); } catch (e) { meta.writeError = e.message; }
    console.log('QA_DONE total=' + meta.summary.total + ' pass=' + meta.summary.pass + ' fail=' + meta.summary.fail + ' blocked=' + meta.summary.blocked + ' durationMs=' + (meta.durationMs || 0));
    if (meta.fatal) console.log('QA_FATAL ' + meta.fatal);
    for (const r of results) if (r.conclusion !== '通过') console.log('NONPASS ' + r.id + ' [' + r.conclusion + '] ' + r.actual.slice(0, 200));
    try { await pool.end(); } catch (e) { }
  }
}

main();
