// IoT 感知层模拟器：扮演传感器/电表/RFID 读卡器，定时通过 HTTP 把数据上报给服务端。
// 与初版区别：不再直接写数据库，而是走 /api/iot/report，形成完整的
// 「感知层 -> 传输层 -> 应用层」链路；真实设备替换为 MQTT 客户端即可复用同一套落库逻辑。
const config = require('./config');
const { pool } = require('./db');

// 应用层业务规则告警（非设备上报，由平台分析后生成）
const BIZ_ALERT_TYPES = [
  { type: '违规用电', level: 'warning' },
  { type: '夜不归宿', level: 'warning' },
  { type: '长时间滞留', level: 'info' }
];

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

const REPORT_URL = `http://127.0.0.1:${config.port}/api/iot/report`;
const HEADERS = {
  'Content-Type': 'application/json',
  'X-Device-Key': config.deviceKey
};

// 上报一条数据，返回服务端解析结果
async function report(payload) {
  const resp = await fetch(REPORT_URL, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify(payload)
  });
  const data = await resp.json();
  if (data.status !== 0) throw new Error(data.message || '上报被拒绝');
  return data.data;
}

// 业务告警：同房间同类型 10 分钟内不重复
async function createBizAlert(roomId, type, level, message) {
  try {
    const [recent] = await pool.query(
      "SELECT id FROM alert WHERE room_id=? AND type=? AND status='open' AND created_at >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)",
      [roomId, type]
    );
    if (recent.length) return;
    await pool.query(
      "INSERT INTO alert (type, room_id, level, message, status) VALUES (?,?,?,?,'open')",
      [type, roomId, level, message]
    );
  } catch (e) { /* 单条失败不影响本轮上报 */ }
}

async function tick() {
  try {
    const [rooms] = await pool.query(
      'SELECT r.id, r.room_no, b.name AS buildingName FROM dorm_room r LEFT JOIN dorm_building b ON r.building_id=b.id'
    );
    let ok = 0, failed = 0;

    for (const room of rooms) {
      const label = (room.buildingName || '') + room.room_no;
      // 约 2% 概率产生异常高温/高 CO2，用于触发数据库触发器 trg_env_ai_alert 的火灾预警
      const abnormal = Math.random() < 0.02;
      const temp = abnormal ? +(48 + Math.random() * 17).toFixed(1) : +(18 + Math.random() * 12).toFixed(1);
      const humidity = +(40 + Math.random() * 30).toFixed(1);
      const pm25 = Math.floor(10 + Math.random() * 80);
      const co2 = abnormal ? Math.floor(1500 + Math.random() * 500) : Math.floor(400 + Math.random() * 800);

      const water = +(Math.random() * 0.5).toFixed(2);
      const elec = +(Math.random() * 1.5).toFixed(2);

      // RFID 刷卡：取该房间一名学生的卡号；约 15% 概率用非法卡演示拒绝+告警
      let cardNo = null;
      if (Math.random() < 0.5) {
        const [cards] = await pool.query(
          "SELECT rfid_card FROM student WHERE dorm_room_id=? AND status='在读' AND rfid_card IS NOT NULL",
          [room.id]
        );
        cardNo = cards.length && Math.random() >= 0.15 ? pick(cards).rfid_card : 'INVALID-0000';
      }

      const payloads = [
        { deviceId: `SIM-ENV-${room.id}`, roomId: room.id, type: 'env',
          temperature: temp, humidity, pm25, co2 },
        { deviceId: `SIM-KWH-${room.id}`, roomId: room.id, type: 'energy',
          water, electricity: elec }
      ];
      if (cardNo) {
        payloads.push({ deviceId: `SIM-RFID-${room.id}`, roomId: room.id, type: 'access',
          cardNo, direction: Math.random() < 0.7 ? 'in' : 'out' });
      }

      for (const p of payloads) {
        try { await report(p); ok++; }
        catch (e) { failed++; console.warn(`[simulator] ${p.type} 上报失败: ${e.message}`); }
      }

      // 业务规则告警由应用层生成
      if (Math.random() < 0.15) {
        const a = pick(BIZ_ALERT_TYPES);
        await createBizAlert(room.id, a.type, a.level, label + ' ' + a.type + '异常');
      }
    }
    console.log(`[simulator] tick @ ${new Date().toLocaleTimeString()}  房间=${rooms.length} 上报成功=${ok} 失败=${failed}`);
  } catch (e) {
    console.error('[simulator] 异常：', e.message);
  }
}

function startSimulator(intervalMs) {
  // 延迟首轮，等待 app.listen 完成，避免服务尚未就绪导致上报失败
  setTimeout(tick, 1200);
  return setInterval(tick, intervalMs);
}

module.exports = { startSimulator };
