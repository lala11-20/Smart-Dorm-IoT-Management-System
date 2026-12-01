const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { pool } = require('../db');
const { success, fail } = require('../utils/resp');

// 列表  GET /api/visitors
router.get('/', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT v.*, r.room_no, b.name AS buildingName
      FROM visitor v
      LEFT JOIN dorm_room r ON v.visit_room_id=r.id
      LEFT JOIN dorm_building b ON r.building_id=b.id
      ORDER BY v.visit_time DESC`);
    success(res, rows, 'ok');
  } catch (e) { fail(res, '查询失败：' + e.message); }
});

// 登记  POST /api/visitors
router.post('/', auth, async (req, res) => {
  try {
    const { name, phone, visit_room_id, reason, visit_time, register_by } = req.body || {};
    if (!name || !visit_room_id) return fail(res, '访客姓名与访问房间必填');
    await pool.query(
      'INSERT INTO visitor (name, phone, visit_room_id, reason, visit_time, register_by) VALUES (?,?,?,?,?,?)',
      [name, phone || '', visit_room_id, reason || '', visit_time || new Date(), register_by || req.user.username]
    );
    success(res, null, '登记成功');
  } catch (e) { fail(res, '登记失败：' + e.message); }
});

// 离开  POST /api/visitors/:id/leave
router.post('/:id/leave', auth, async (req, res) => {
  try {
    await pool.query('UPDATE visitor SET leave_time=NOW() WHERE id=?', [req.params.id]);
    success(res, null, '已记录离开');
  } catch (e) { fail(res, '操作失败：' + e.message); }
});

// 删除  DELETE /api/visitors/:id
router.delete('/:id', auth, async (req, res) => {
  try {
    await pool.query('DELETE FROM visitor WHERE id=?', [req.params.id]);
    success(res, null, '删除成功');
  } catch (e) { fail(res, '删除失败：' + e.message); }
});

module.exports = router;
