// IoT 传输层接口：设备（或模拟器）通过 HTTP 上报感知数据
// 架构位置：感知层(温湿度/电表/RFID读卡器) -> 传输层(HTTP上报) -> 应用层(本服务+MySQL)
// 真实硬件接入时，可把本接口替换为 MQTT 订阅端，落库逻辑保持不变。
const express = require('express');
const router = express.Router();
const deviceAuth = require('../middleware/device');
const auth = require('../middleware/auth');
const { pool } = require('../db');
const { success, fail } = require('../utils/resp');

// 校验房间存在，避免外键约束报错
async function roomExists(roomId) {
  const [rows] = await pool.query('SELECT id FROM dorm_room WHERE id = ?', [roomId]);
  return rows.length > 0;
}

// 环境采样：只落库，超阈值告警由数据库触发器 trg_env_ai_alert 负责
async function handleEnv(roomId, p) {
  const [r] = await pool.query(
    'INSERT INTO env_record (room_id, temperature, humidity, pm25, co2) VALUES (?,?,?,?,?)',
    [roomId, p.temperature ?? null, p.humidity ?? null, p.pm25 ?? null, p.co2 ?? null]
  );
  return { recordId: r.insertId, note: '超阈值告警由数据库触发器自动生成' };
}

// 能耗采样：按房间+当天累加（依赖 energy_record 的唯一键 uk_room_date）
async function handleEnergy(roomId, p) {
  await pool.query(
    `INSERT INTO energy_record (room_id, water, electricity, recorded_date)
     VALUES (?,?,?,CURDATE())
     ON DUPLICATE KEY UPDATE
       water = water + VALUES(water),
       electricity = electricity + VALUES(electricity)`,
    [roomId, Number(p.water || 0), Number(p.electricity || 0)]
  );
  return { note: '已按房间+当日累加' };
}

/**
 * RFID 身份识别：卡号必须存在、学生状态为在读、且卡绑定的房间与刷卡房间一致才放行。
 * 非法刷卡写 denied 门禁记录并生成「非法刷卡」告警（物联网识别 + 异常预警联动）。
 */
async function handleAccess(roomId, p) {
  const cardNo = p.cardNo || null;
  const [rows] = await pool.query(
    "SELECT id, name, dorm_room_id FROM student WHERE rfid_card = ? AND status = '在读'",
    [cardNo]
  );
  const stu = rows[0] || null;
  const granted = !!stu && Number(stu.dorm_room_id) === Number(roomId);

  await pool.query(
    `INSERT INTO access_record (room_id, person_name, direction, method, card_no, result)
     VALUES (?,?,?,?,?,?)`,
    [roomId, stu ? stu.name : '未知人员', p.direction || 'in', 'rfid', cardNo, granted ? 'granted' : 'denied']
  );

  if (!granted) {
    await pool.query(
      "INSERT INTO alert (type, room_id, level, message, status) VALUES ('非法刷卡', ?, 'warning', ?, 'open')",
      [roomId, `房间 ${roomId} 检测到非法 RFID 卡 [${cardNo || '无卡'}] 尝试进入`]
    );
  }
  return { granted, cardNo, studentName: stu ? stu.name : null, reason: granted ? '卡号与房间匹配' : '卡号无效或非本房间学生' };
}

async function dispatch(roomId, p) {
  switch (p.type) {
    case 'env': return handleEnv(roomId, p);
    case 'energy': return handleEnergy(roomId, p);
    case 'access': return handleAccess(roomId, p);
    default: throw new Error('未知上报类型: ' + p.type);
  }
}

// POST /api/iot/report —— 设备统一上报入口（设备鉴权）
router.post('/report', deviceAuth, async (req, res) => {
  const p = req.body || {};
  const roomId = Number(p.roomId);
  if (!p.type || !roomId) return fail(res, '缺少 type 或 roomId');
  try {
    if (!(await roomExists(roomId))) return fail(res, '房间不存在：' + roomId);
    const data = await dispatch(roomId, p);
    success(res, { deviceId: p.deviceId || null, roomId, type: p.type, ...data }, '上报成功');
  } catch (e) {
    console.error('[iot/report]', e.message);
    fail(res, '上报失败：' + e.message);
  }
});

// POST /api/iot/access —— RFID 刷卡专用端点（设备鉴权），便于单独演示门禁识别
router.post('/access', deviceAuth, async (req, res) => {
  const p = req.body || {};
  const roomId = Number(p.roomId);
  if (!p.cardNo || !roomId) return fail(res, '缺少 cardNo 或 roomId');
  try {
    if (!(await roomExists(roomId))) return fail(res, '房间不存在：' + roomId);
    const data = await handleAccess(roomId, p);
    success(res, data, data.granted ? '放行' : '拒绝并已生成告警');
  } catch (e) {
    fail(res, '刷卡处理失败：' + e.message);
  }
});

// GET /api/iot/cards?roomId= —— 供前端下拉选择演示用的合法 RFID 卡号
router.get('/cards', auth, async (req, res) => {
  try {
    const { roomId } = req.query;
    let sql = "SELECT id, name, rfid_card, dorm_room_id FROM student WHERE rfid_card IS NOT NULL AND status='在读'";
    const params = [];
    if (roomId) { sql += ' AND dorm_room_id = ?'; params.push(roomId); }
    sql += ' ORDER BY id';
    const [rows] = await pool.query(sql, params);
    success(res, rows, 'ok');
  } catch (e) {
    fail(res, '查询卡号失败：' + e.message);
  }
});

// POST /api/iot/rfid-demo —— 前端页面"模拟刷卡"演示端点（用户登录态鉴权，不需设备密钥）
router.post('/rfid-demo', auth, async (req, res) => {
  const p = req.body || {};
  const roomId = Number(p.roomId);
  if (!p.cardNo || !roomId) return fail(res, '缺少 cardNo 或 roomId');
  try {
    if (!(await roomExists(roomId))) return fail(res, '房间不存在：' + roomId);
    const data = await handleAccess(roomId, p);
    success(res, data, data.granted ? '识别成功，门禁放行' : '识别失败，已生成非法刷卡告警');
  } catch (e) {
    fail(res, '演示失败：' + e.message);
  }
});

module.exports = router;
