const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { pool } = require('../db');
const { success, fail } = require('../utils/resp');

// 宿舍楼列表（含房间数）  GET /api/dorms/buildings
router.get('/buildings', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT b.*, COUNT(r.id) AS roomCount
      FROM dorm_building b LEFT JOIN dorm_room r ON r.building_id = b.id
      GROUP BY b.id ORDER BY b.id
    `);
    success(res, rows, 'ok');
  } catch (e) { fail(res, '查询失败：' + e.message); }
});

router.post('/buildings', auth, async (req, res) => {
  try {
    const { name, gender, floor_count, manager } = req.body || {};
    if (!name) return fail(res, '楼栋名称必填');
    const [r] = await pool.query(
      'INSERT INTO dorm_building (name, gender, floor_count, manager) VALUES (?,?,?,?)',
      [name, gender || '男', floor_count || 6, manager || null]
    );
    success(res, { id: r.insertId }, '添加成功');
  } catch (e) { fail(res, '添加失败：' + e.message); }
});

router.put('/buildings/:id', auth, async (req, res) => {
  try {
    const { name, gender, floor_count, manager } = req.body || {};
    await pool.query(
      'UPDATE dorm_building SET name=?, gender=?, floor_count=?, manager=? WHERE id=?',
      [name, gender, floor_count, manager, req.params.id]
    );
    success(res, null, '更新成功');
  } catch (e) { fail(res, '更新失败：' + e.message); }
});

router.delete('/buildings/:id', auth, async (req, res) => {
  try {
    await pool.query('DELETE FROM dorm_building WHERE id=?', [req.params.id]);
    success(res, null, '删除成功');
  } catch (e) { fail(res, '删除失败：' + e.message); }
});

// 房间列表  GET /api/dorms/rooms?buildingId=
router.get('/rooms', auth, async (req, res) => {
  try {
    const { buildingId } = req.query;
    let sql = `SELECT r.*, b.name AS buildingName FROM dorm_room r LEFT JOIN dorm_building b ON r.building_id=b.id`;
    const params = [];
    if (buildingId) { sql += ' WHERE r.building_id=?'; params.push(buildingId); }
    sql += ' ORDER BY r.building_id, r.room_no';
    const [rows] = await pool.query(sql, params);
    success(res, rows, 'ok');
  } catch (e) { fail(res, '查询失败：' + e.message); }
});

router.post('/rooms', auth, async (req, res) => {
  try {
    const { building_id, room_no, floor, capacity } = req.body || {};
    if (!building_id || !room_no) return fail(res, '楼栋与房号必填');
    const [r] = await pool.query(
      'INSERT INTO dorm_room (building_id, room_no, floor, capacity, occupied) VALUES (?,?,?,?,0)',
      [building_id, room_no, floor || 1, capacity || 4]
    );
    success(res, { id: r.insertId }, '添加成功');
  } catch (e) { fail(res, '添加失败：' + e.message); }
});

router.put('/rooms/:id', auth, async (req, res) => {
  try {
    const { building_id, room_no, floor, capacity, occupied } = req.body || {};
    await pool.query(
      'UPDATE dorm_room SET building_id=?, room_no=?, floor=?, capacity=?, occupied=? WHERE id=?',
      [building_id, room_no, floor, capacity, occupied || 0, req.params.id]
    );
    success(res, null, '更新成功');
  } catch (e) { fail(res, '更新失败：' + e.message); }
});

router.delete('/rooms/:id', auth, async (req, res) => {
  try {
    await pool.query('DELETE FROM dorm_room WHERE id=?', [req.params.id]);
    success(res, null, '删除成功');
  } catch (e) { fail(res, '删除失败：' + e.message); }
});

module.exports = router;
