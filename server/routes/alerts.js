const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { pool } = require('../db');
const { success, fail } = require('../utils/resp');

// 列表  GET /api/alerts?status=&type=
router.get('/', auth, async (req, res) => {
  try {
    const { status, type } = req.query;
    let sql = `SELECT a.*, r.room_no, b.name AS buildingName FROM alert a
               LEFT JOIN dorm_room r ON a.room_id=r.id
               LEFT JOIN dorm_building b ON r.building_id=b.id`;
    const wheres = []; const params = [];
    if (status) { wheres.push('a.status=?'); params.push(status); }
    if (type) { wheres.push('a.type=?'); params.push(type); }
    if (wheres.length) sql += ' WHERE ' + wheres.join(' AND ');
    sql += ' ORDER BY a.created_at DESC';
    const [rows] = await pool.query(sql, params);
    success(res, rows, 'ok');
  } catch (e) { fail(res, '查询失败：' + e.message); }
});

// 处理  POST /api/alerts/:id/resolve
router.post('/:id/resolve', auth, async (req, res) => {
  try {
    const { handledBy } = req.body || {};
    await pool.query(
      "UPDATE alert SET status='resolved', handled_by=?, handled_at=NOW() WHERE id=?",
      [handledBy || req.user.username, req.params.id]
    );
    success(res, null, '已处理');
  } catch (e) { fail(res, '处理失败：' + e.message); }
});

module.exports = router;
