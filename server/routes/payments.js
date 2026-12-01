const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { pool } = require('../db');
const { success, fail } = require('../utils/resp');

// 列表  GET /api/payments?status=&roomId=
router.get('/', auth, async (req, res) => {
  try {
    const { status, roomId } = req.query;
    let sql = `SELECT p.*, r.room_no, b.name AS buildingName
               FROM payment p
               LEFT JOIN dorm_room r ON p.room_id=r.id
               LEFT JOIN dorm_building b ON r.building_id=b.id`;
    const wheres = []; const params = [];
    if (status) { wheres.push('p.status=?'); params.push(status); }
    if (roomId) { wheres.push('p.room_id=?'); params.push(roomId); }
    if (wheres.length) sql += ' WHERE ' + wheres.join(' AND ');
    sql += ' ORDER BY p.bill_month DESC, p.id DESC';
    const [rows] = await pool.query(sql, params);
    success(res, rows, 'ok');
  } catch (e) { fail(res, '查询失败：' + e.message); }
});

// 生成某月账单（按房间） POST /api/payments/generate  body: { month:'2026-11' }
router.post('/generate', auth, async (req, res) => {
  try {
    const { month } = req.body || {};
    if (!month) return fail(res, '请指定账单月份，如 2026-11');
    const [rooms] = await pool.query('SELECT id FROM dorm_room');
    for (const rm of rooms) {
      const water = +(Math.random() * 20 + 5).toFixed(2);
      const elec = +(Math.random() * 100 + 20).toFixed(2);
      await pool.query(
        'INSERT INTO payment (room_id, bill_month, water_fee, electric_fee, total, status) VALUES (?,?,?,?,?,?) ' +
        'ON DUPLICATE KEY UPDATE water_fee=VALUES(water_fee), electric_fee=VALUES(electric_fee), total=VALUES(total)',
        [rm.id, month, water, elec, +(water + elec).toFixed(2), 'unpaid']
      );
    }
    success(res, null, '已生成 ' + month + ' 账单（' + rooms.length + ' 间）');
  } catch (e) { fail(res, '生成失败：' + e.message); }
});

// 缴费  POST /api/payments/:id/pay
router.post('/:id/pay', auth, async (req, res) => {
  try {
    await pool.query("UPDATE payment SET status='paid', paid_at=NOW() WHERE id=?", [req.params.id]);
    success(res, null, '缴费成功');
  } catch (e) { fail(res, '缴费失败：' + e.message); }
});

module.exports = router;
