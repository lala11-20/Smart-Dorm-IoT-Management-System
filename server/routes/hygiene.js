const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { pool } = require('../db');
const { success, fail } = require('../utils/resp');

// 列表  GET /api/hygiene
router.get('/', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT h.*, r.room_no, b.name AS buildingName
      FROM hygiene_check h
      LEFT JOIN dorm_room r ON h.room_id=r.id
      LEFT JOIN dorm_building b ON r.building_id=b.id
      ORDER BY h.check_date DESC, h.id DESC`);
    success(res, rows, 'ok');
  } catch (e) { fail(res, '查询失败：' + e.message); }
});

// 新增  POST /api/hygiene
router.post('/', auth, async (req, res) => {
  try {
    const { room_id, checker, score, comment, check_date } = req.body || {};
    if (!room_id) return fail(res, '房间必填');
    await pool.query(
      'INSERT INTO hygiene_check (room_id, checker, score, comment, check_date) VALUES (?,?,?,?,?)',
      [room_id, checker || '', score || 0, comment || '', check_date || new Date().toISOString().slice(0, 10)]
    );
    success(res, null, '添加成功');
  } catch (e) { fail(res, '添加失败：' + e.message); }
});

// 删除  DELETE /api/hygiene/:id
router.delete('/:id', auth, async (req, res) => {
  try {
    await pool.query('DELETE FROM hygiene_check WHERE id=?', [req.params.id]);
    success(res, null, '删除成功');
  } catch (e) { fail(res, '删除失败：' + e.message); }
});

module.exports = router;
