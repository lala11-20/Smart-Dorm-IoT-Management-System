const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { pool } = require('../db');
const { success, fail } = require('../utils/resp');

// MySQL 的 AVG()/SUM() 经 mysql2 返回的是字符串，统一转成数字，
// 避免前端调用 .toFixed() 时抛 TypeError 导致页面渲染中断。
const num = (v) => (v === null || v === undefined ? null : Number(v));

// 首页大屏汇总  GET /api/dashboard/summary
router.get('/summary', auth, async (req, res) => {
  try {
    const [[{ buildingCount }]] = await pool.query('SELECT COUNT(*) AS buildingCount FROM dorm_building');
    const [[{ roomCount }]] = await pool.query('SELECT COUNT(*) AS roomCount FROM dorm_room');
    const [[{ studentCount }]] = await pool.query("SELECT COUNT(*) AS studentCount FROM student WHERE status='在读'");
    const [[{ alertCount }]] = await pool.query("SELECT COUNT(*) AS alertCount FROM alert WHERE status='open'");
    const [[{ repairCount }]] = await pool.query("SELECT COUNT(*) AS repairCount FROM repair WHERE status IN ('pending','processing')");
    const [[{ unpaidCount }]] = await pool.query("SELECT COUNT(*) AS unpaidCount FROM payment WHERE status='unpaid'");

    // 最近 1 小时环境均值
    const [envRows] = await pool.query(`
      SELECT AVG(temperature) AS avgTemp, AVG(humidity) AS avgHum, AVG(pm25) AS avgPm, AVG(co2) AS avgCo2
      FROM env_record WHERE recorded_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)
    `);
    // 今日能耗
    const [energyRows] = await pool.query(`
      SELECT COALESCE(SUM(water),0) AS water, COALESCE(SUM(electricity),0) AS electricity
      FROM energy_record WHERE recorded_date = CURDATE()
    `);
    // 最近告警（补上楼栋名称，供大屏"位置"列显示）
    const [recentAlerts] = await pool.query(`
      SELECT a.id, a.type, a.level, a.message, a.room_id, r.room_no, b.name AS buildingName, a.created_at
      FROM alert a
      LEFT JOIN dorm_room r ON a.room_id = r.id
      LEFT JOIN dorm_building b ON r.building_id = b.id
      ORDER BY a.created_at DESC LIMIT 8
    `);

    const e = envRows[0] || {};
    const g = energyRows[0] || {};
    success(res, {
      buildingCount, roomCount, studentCount, alertCount, repairCount, unpaidCount,
      env: {
        avgTemp: num(e.avgTemp), avgHum: num(e.avgHum),
        avgPm: num(e.avgPm), avgCo2: num(e.avgCo2)
      },
      energy: { water: num(g.water), electricity: num(g.electricity) },
      recentAlerts
    }, 'ok');
  } catch (err) {
    console.error('[dashboard/summary]', err);
    fail(res, '获取汇总失败：' + err.message);
  }
});

module.exports = router;
