/**
 * 只读冒烟核查（课程设计测试辅助脚本）
 * ------------------------------------------------------------------
 * 特点：不写入任何业务数据、脚本内不含任何凭据字面量。
 *   - 数据库配置沿用 ../db.js（其自身通过 ../config.js 读取 server/.env）
 *   - 只调用不需要登录态的接口，验证「匿名访问被拒绝」这一鉴权行为
 *   - 只查询 information_schema 与计数类 SQL，不修改任何表
 * 运行： node server/scripts/smoke-readonly.js
 * 输出： 结构化 JSON，便于写入 docs/测试记录.md 与课程设计报告第 4 部分
 */
const { pool } = require('../db');

const BASE = process.env.TEST_BASE || 'http://localhost:9090/api';

async function call(path, opts = {}) {
  const res = await fetch(BASE + path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  let body;
  try { body = await res.json(); } catch (e) { body = { parseError: e.message }; }
  return { http: res.status, status: body.status, message: body.message, data: body.data };
}

(async () => {
  const report = { base: BASE, time: new Date().toISOString(), api: {}, db: {} };

  // ---- 接口级：仅匿名 / 无密钥场景，验证鉴权边界 ----
  report.api.health = await call('/health');
  report.api.meWithoutToken = await call('/me');
  report.api.iotCardsWithoutToken = await call('/iot/cards');
  report.api.reportWithoutDeviceKey = await call('/iot/report', {
    method: 'POST', body: { type: 'env', roomId: 1, temperature: 25 }
  });
  report.api.dashboardWithoutToken = await call('/dashboard/summary');

  // ---- 数据库：只读元数据与计数 ----
  const [[{ version }]] = await pool.query('SELECT VERSION() AS version');
  report.db.mysqlVersion = version;
  const [[{ dbName }]] = await pool.query('SELECT DATABASE() AS dbName');
  report.db.schema = dbName;

  const [[obj]] = await pool.query(`
    SELECT
      (SELECT COUNT(*) FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE')        AS baseTables,
      (SELECT COUNT(*) FROM information_schema.VIEWS
        WHERE TABLE_SCHEMA = DATABASE())                                       AS views,
      (SELECT COUNT(*) FROM information_schema.TRIGGERS
        WHERE TRIGGER_SCHEMA = DATABASE())                                     AS triggers,
      (SELECT COUNT(*) FROM information_schema.ROUTINES
        WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_TYPE = 'PROCEDURE')      AS procedures,
      (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
        WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'FOREIGN KEY') AS foreignKeys,
      (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
        WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'CHECK')      AS checkConstraints`);
  report.db.objects = obj;

  const [viewRows] = await pool.query(
    'SELECT TABLE_NAME FROM information_schema.VIEWS WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME');
  report.db.viewNames = viewRows.map(r => r.TABLE_NAME);
  const [trgRows] = await pool.query(
    'SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE() ORDER BY TRIGGER_NAME');
  report.db.triggerNames = trgRows.map(r => r.TRIGGER_NAME);
  const [procRows] = await pool.query(
    "SELECT ROUTINE_NAME FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_TYPE = 'PROCEDURE' ORDER BY ROUTINE_NAME");
  report.db.procedureNames = procRows.map(r => r.ROUTINE_NAME);

  const [[counts]] = await pool.query(`
    SELECT
      (SELECT COUNT(*) FROM dorm_building)                                    AS buildingCount,
      (SELECT COUNT(*) FROM dorm_room)                                        AS roomCount,
      (SELECT COUNT(*) FROM student WHERE status = '在读')                     AS studentCount,
      (SELECT COUNT(*) FROM alert WHERE status = 'open')                      AS alertCount,
      (SELECT COUNT(*) FROM repair WHERE status IN ('pending','processing'))  AS repairCount,
      (SELECT COUNT(*) FROM payment WHERE status = 'unpaid')                  AS unpaidCount`);
  report.db.counts = counts;

  const [[sample]] = await pool.query(`
    SELECT
      (SELECT COUNT(*) FROM env_record)      AS envRecords,
      (SELECT COUNT(*) FROM energy_record)   AS energyRecords,
      (SELECT COUNT(*) FROM access_record)   AS accessRecords,
      (SELECT COUNT(*) FROM camera)          AS cameras,
      (SELECT COUNT(*) FROM sys_user)        AS users`);
  report.db.sampleRows = sample;

  console.log(JSON.stringify(report, null, 2));
  await pool.end();
})().catch(err => {
  console.error(JSON.stringify({ error: err.message }, null, 2));
  process.exit(1);
});
