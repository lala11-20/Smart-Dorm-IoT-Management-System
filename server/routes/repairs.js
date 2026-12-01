const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { pool } = require('../db');
const { success, fail } = require('../utils/resp');

// 列表  GET /api/repairs?status=
router.get('/', auth, async (req, res) => {
  try {
    const { status } = req.query;
    let sql = `SELECT rp.*, r.room_no, b.name AS buildingName, s.name AS studentName
               FROM repair rp
               LEFT JOIN dorm_room r ON rp.room_id=r.id
               LEFT JOIN dorm_building b ON r.building_id=b.id
               LEFT JOIN student s ON rp.student_id=s.id`;
    const params = [];
    if (status) { sql += ' WHERE rp.status=?'; params.push(status); }
    sql += ' ORDER BY rp.created_at DESC';
    const [rows] = await pool.query(sql, params);
    success(res, rows, 'ok');
  } catch (e) { fail(res, '查询失败：' + e.message); }
});

// 提交  POST /api/repairs
router.post('/', auth, async (req, res) => {
  try {
    const { room_id, student_id, category, description } = req.body || {};
    if (!room_id || !category) return fail(res, '房间与报修类别必填');
    const [r] = await pool.query(
      'INSERT INTO repair (room_id, student_id, category, description, status) VALUES (?,?,?,?,?)',
      [room_id, student_id || null, category, description || '', 'pending']
    );
    success(res, { id: r.insertId }, '提交成功');
  } catch (e) { fail(res, '提交失败：' + e.message); }
});

// 更新  PUT /api/repairs/:id
router.put('/:id', auth, async (req, res) => {
  try {
    const { category, description, status, handler } = req.body || {};
    await pool.query(
      'UPDATE repair SET category=?, description=?, status=?, handler=? WHERE id=?',
      [category, description, status || 'pending', handler || null, req.params.id]
    );
    success(res, null, '更新成功');
  } catch (e) { fail(res, '更新失败：' + e.message); }
});

// 完成/处理  POST /api/repairs/:id/resolve
router.post('/:id/resolve', auth, async (req, res) => {
  try {
    const { handler } = req.body || {};
    await pool.query(
      "UPDATE repair SET status='resolved', handler=?, resolved_at=NOW() WHERE id=?",
      [handler || req.user.username, req.params.id]
    );
    success(res, null, '已处理');
  } catch (e) { fail(res, '处理失败：' + e.message); }
});

// 删除  DELETE /api/repairs/:id
router.delete('/:id', auth, async (req, res) => {
  try {
    await pool.query('DELETE FROM repair WHERE id=?', [req.params.id]);
    success(res, null, '删除成功');
  } catch (e) { fail(res, '删除失败：' + e.message); }
});

module.exports = router;
