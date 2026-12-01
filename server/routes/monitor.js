const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { pool } = require('../db');
const { success, fail } = require('../utils/resp');

// 各房间最新环境  GET /api/monitor/env/latest?buildingId=
router.get('/env/latest', auth, async (req, res) => {
  try {
    const { buildingId } = req.query;
    let sql = `
      SELECT e.*, r.room_no, b.name AS buildingName
      FROM env_record e
      JOIN (SELECT room_id, MAX(recorded_at) AS mx FROM env_record GROUP BY room_id) t
        ON e.room_id = t.room_id AND e.recorded_at = t.mx
      JOIN dorm_room r ON e.room_id = r.id
      JOIN dorm_building b ON r.building_id = b.id`;
    const params = [];
    if (buildingId) { sql += ' WHERE r.building_id=?'; params.push(buildingId); }
    const [rows] = await pool.query(sql, params);
    success(res, rows, 'ok');
  } catch (e) { fail(res, '查询失败：' + e.message); }
});

// 单房间环境历史  GET /api/monitor/env/history?roomId=&hours=24
router.get('/env/history', auth, async (req, res) => {
  try {
    const { roomId, hours } = req.query;
    if (!roomId) return fail(res, '缺少 roomId');
    const h = parseInt(hours || '24', 10);
    const [rows] = await pool.query(
      `SELECT temperature, humidity, pm25, co2, recorded_at
       FROM env_record WHERE room_id=? AND recorded_at >= DATE_SUB(NOW(), INTERVAL ? HOUR)
       ORDER BY recorded_at ASC`,
      [roomId, h]
    );
    success(res, rows, 'ok');
  } catch (e) { fail(res, '查询失败：' + e.message); }
});

// 能耗最新（按房间今日累计） GET /api/monitor/energy/latest?buildingId=
router.get('/energy/latest', auth, async (req, res) => {
  try {
    const { buildingId } = req.query;
    let sql = `
      SELECT er.room_id, er.water, er.electricity, r.room_no, b.name AS buildingName
      FROM energy_record er
      JOIN dorm_room r ON er.room_id = r.id
      JOIN dorm_building b ON r.building_id = b.id
      WHERE er.recorded_date = CURDATE()`;
    const params = [];
    if (buildingId) { sql += ' AND r.building_id=?'; params.push(buildingId); }
    const [rows] = await pool.query(sql, params);
    success(res, rows, 'ok');
  } catch (e) { fail(res, '查询失败：' + e.message); }
});

// 能耗历史（按房间按天） GET /api/monitor/energy/history?roomId=
router.get('/energy/history', auth, async (req, res) => {
  try {
    const { roomId } = req.query;
    if (!roomId) return fail(res, '缺少 roomId');
    const [rows] = await pool.query(
      'SELECT water, electricity, recorded_date FROM energy_record WHERE room_id=? ORDER BY recorded_date ASC',
      [roomId]
    );
    success(res, rows, 'ok');
  } catch (e) { fail(res, '查询失败：' + e.message); }
});

// 门禁记录  GET /api/monitor/access?roomId=&limit=20
router.get('/access', auth, async (req, res) => {
  try {
    const { roomId, limit } = req.query;
    let sql = `SELECT a.*, r.room_no FROM access_record a LEFT JOIN dorm_room r ON a.room_id=r.id`;
    const params = [];
    if (roomId) { sql += ' WHERE a.room_id=?'; params.push(roomId); }
    sql += ' ORDER BY a.recorded_at DESC LIMIT ?';
    params.push(parseInt(limit || '20', 10));
    const [rows] = await pool.query(sql, params);
    success(res, rows, 'ok');
  } catch (e) { fail(res, '查询失败：' + e.message); }
});

// 摄像头列表  GET /api/monitor/cameras?buildingId=
router.get('/cameras', auth, async (req, res) => {
  try {
    const { buildingId } = req.query;
    let sql = 'SELECT c.*, b.name AS buildingName FROM camera c LEFT JOIN dorm_building b ON c.building_id=b.id';
    const params = [];
    if (buildingId) { sql += ' WHERE c.building_id=?'; params.push(buildingId); }
    const [rows] = await pool.query(sql, params);
    success(res, rows, 'ok');
  } catch (e) { fail(res, '查询失败：' + e.message); }
});

module.exports = router;
