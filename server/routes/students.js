const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { pool } = require('../db');
const { success, fail } = require('../utils/resp');

// 学生列表  GET /api/students?keyword=&roomId=
router.get('/', auth, async (req, res) => {
  try {
    const { keyword, roomId } = req.query;
    let sql = `SELECT s.*, r.room_no, b.name AS buildingName
               FROM student s LEFT JOIN dorm_room r ON s.dorm_room_id=r.id
               LEFT JOIN dorm_building b ON r.building_id=b.id`;
    const params = []; const wheres = [];
    if (keyword) {
      wheres.push('(s.name LIKE ? OR s.student_no LIKE ? OR s.class_name LIKE ?)');
      params.push('%' + keyword + '%', '%' + keyword + '%', '%' + keyword + '%');
    }
    if (roomId) { wheres.push('s.dorm_room_id=?'); params.push(roomId); }
    if (wheres.length) sql += ' WHERE ' + wheres.join(' AND ');
    sql += ' ORDER BY s.id DESC';
    const [rows] = await pool.query(sql, params);
    success(res, rows, 'ok');
  } catch (e) { fail(res, '查询失败：' + e.message); }
});

router.post('/', auth, async (req, res) => {
  try {
    const { student_no, name, gender, phone, class_name, dorm_room_id, bed_no } = req.body || {};
    if (!student_no || !name) return fail(res, '学号与姓名必填');
    const [r] = await pool.query(
      'INSERT INTO student (student_no, name, gender, phone, class_name, dorm_room_id, bed_no) VALUES (?,?,?,?,?,?,?)',
      [student_no, name, gender, phone, class_name, dorm_room_id || null, bed_no || null]
    );
    if (dorm_room_id) {
      await pool.query(
        'UPDATE dorm_room SET occupied = (SELECT COUNT(*) FROM student WHERE dorm_room_id=?) WHERE id=?',
        [dorm_room_id, dorm_room_id]
      );
    }
    success(res, { id: r.insertId }, '添加成功');
  } catch (e) { fail(res, '添加失败：' + e.message); }
});

router.put('/:id', auth, async (req, res) => {
  try {
    const { student_no, name, gender, phone, class_name, dorm_room_id, bed_no, status } = req.body || {};
    await pool.query(
      'UPDATE student SET student_no=?, name=?, gender=?, phone=?, class_name=?, dorm_room_id=?, bed_no=?, status=? WHERE id=?',
      [student_no, name, gender, phone, class_name, dorm_room_id || null, bed_no || null, status || '在读', req.params.id]
    );
    if (dorm_room_id) {
      await pool.query(
        'UPDATE dorm_room SET occupied = (SELECT COUNT(*) FROM student WHERE dorm_room_id=?) WHERE id=?',
        [dorm_room_id, dorm_room_id]
      );
    }
    success(res, null, '更新成功');
  } catch (e) { fail(res, '更新失败：' + e.message); }
});

router.delete('/:id', auth, async (req, res) => {
  try {
    await pool.query('DELETE FROM student WHERE id=?', [req.params.id]);
    success(res, null, '删除成功');
  } catch (e) { fail(res, '删除失败：' + e.message); }
});

module.exports = router;
