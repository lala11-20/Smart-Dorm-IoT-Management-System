const express = require('express');
const cors = require('cors');
const config = require('./config');
const { pool, testConnection } = require('./db');
const auth = require('./middleware/auth');
const { writeGuard } = require('./middleware/rbac');
const { router: authRouter, seedAdmin } = require('./routes/auth');
const { startSimulator } = require('./simulator');

const app = express();
app.use(cors());
app.use(express.json());

// ---- RBAC 策略（读操作对所有登录用户开放，写操作按角色控制） ----
// admin 系统管理员 / manager 宿管 / student 学生
const ALL = ['admin', 'manager', 'student'];
const ROUTES = {
  '/api/dashboard': require('./routes/dashboard'),
  '/api/dorms':     require('./routes/dorms'),
  '/api/students':  require('./routes/students'),
  '/api/monitor':   require('./routes/monitor'),
  '/api/alerts':    require('./routes/alerts'),
  '/api/repairs':   require('./routes/repairs'),
  '/api/hygiene':   require('./routes/hygiene'),
  '/api/visitors':  require('./routes/visitors'),
  '/api/payments':  require('./routes/payments')
};
const POLICY = {
  '/api/dashboard': { write: ['admin'],                    remove: ['admin'] },
  '/api/dorms':     { write: ['admin'],                    remove: ['admin'] },
  '/api/students':  { write: ['admin', 'manager'],        remove: ['admin'] },
  '/api/monitor':   { write: ['admin'],                    remove: ['admin'] },
  '/api/alerts':    { write: ['admin', 'manager'],        remove: ['admin'] },
  // 学生可提交报修、登记访客、缴纳账单；删除需宿管及以上
  '/api/repairs':   { write: ALL,                          remove: ['admin', 'manager'] },
  '/api/hygiene':   { write: ['admin', 'manager'],        remove: ['admin', 'manager'] },
  '/api/visitors':  { write: ALL,                          remove: ['admin', 'manager'] },
  '/api/payments':  { write: ALL,                          remove: ['admin'] }
};

// 鉴权路由：login / register 匿名，/me 在路由内部挂 auth
app.use('/api', authRouter);

// 业务路由：统一先做登录校验，再按方法+角色做写权限校验
for (const prefix of Object.keys(ROUTES)) {
  app.use(prefix, auth, writeGuard(POLICY[prefix]), ROUTES[prefix]);
}

// IoT 设备接口独立挂载：设备端点用 X-Device-Key，演示端点用用户登录态
app.use('/api/iot', require('./routes/iot'));

// 健康检查
app.get('/api/health', (req, res) => res.json({ status: 0, message: 'ok', data: { time: new Date() } }));

// 404 兜底
app.use((req, res) => res.status(404).json({ status: 1, message: '接口不存在: ' + req.path }));

// 检查课程设计要求的数据库对象是否已通过 db/objects.sql 创建
async function checkDbObjects() {
  try {
    const [[r]] = await pool.query(
      `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'access_record' AND COLUMN_NAME = 'result'`
    );
    if (r.n > 0) {
      console.log('[db] 增强对象(视图/触发器/存储过程/RFID字段)已就绪');
    } else {
      console.warn('[db] ⚠️ 未检测到 db/objects.sql 的对象，请在 Navicat 执行该文件，否则 RFID 上报会失败');
    }
  } catch (e) {
    console.warn('[db] 对象检查失败：', e.message);
  }
}

async function main() {
  let dbReady = false;
  try {
    await testConnection();
    dbReady = true;
    console.log(`[db] MySQL 连接成功：${config.db.user}@${config.db.host}:${config.db.port}/${config.db.database}`);
    console.log(`[db] 配置文件：${config.env.path}`);
    await checkDbObjects();
  } catch (e) {
    console.error('[db] 连接失败：', e.message);
    console.error(`[db] 当前配置：${config.db.user}@${config.db.host}:${config.db.port}/${config.db.database}（密码长度 ${config.env.passwordLength}）`);
    console.error(`[db] 配置文件：${config.env.path}`);
    if (config.env.passwordIsPlaceholder) {
      console.error('[db] ⚠️ DB_PASSWORD 为空或仍是占位符。请只编辑 server/.env（不是 .env.example），把 DB_PASSWORD 改成你修改后的 MySQL root 密码，再重启后端。');
      console.error('[db] 可在 server 目录运行 npm run db:setup 交互式写入并自动验证，或 npm run db:check 查看自检结果。');
    } else {
      console.error('[db] 密码已填写但仍被拒绝：确认与 Navicat 连接用的是同一个密码；若密码含 #、空格或引号，请用双引号包裹；必要时确认 MySQL 服务与端口 3306。');
    }
    console.error('[db] 降级启动：HTTP 服务仍会监听，但所有数据库接口会返回错误，且本次不播种账号、不启动模拟器。');
  }

  if (dbReady) {
    try {
      await seedAdmin();
    } catch (e) {
      console.error('[seed] 管理员播种失败：', e.message);
    }
  }

  app.listen(config.port, () => {
    console.log(`\n${dbReady ? '✅' : '⚠️'} 智慧宿舍后端已启动： http://localhost:${config.port}${dbReady ? '' : '（数据库未连接）'}`);
    console.log('   演示账号：admin / manager / stu001（密码见 README.md）');
    console.log(`   设备上报：POST /api/iot/report，Header X-Device-Key`);
    // 必须在服务 listen 之后启动模拟器，否则模拟器 HTTP 上报会连不上自己
    if (dbReady && config.simulator.enabled) {
      startSimulator(config.simulator.interval);
      console.log(`   IoT 模拟器已开启，每 ${config.simulator.interval / 1000}s 上报一次`);
    } else {
      console.log('   IoT 模拟器已跳过：等待数据库恢复连接后重启后端');
    }
  });
}

main();
