const path = require('path');
const fs = require('fs');

// 固定从 server 目录读取 .env，避免从项目根目录启动 node server/index.js 时读不到配置。
// 【重要】只有 .env 生效；.env.example 仅为模板，改它不会影响后端。
const envPath = path.join(__dirname, '.env');
const envExists = fs.existsSync(envPath);
if (envExists) {
  require('dotenv').config({ path: envPath });
} else {
  require('dotenv').config(); // 兜底：尝试进程工作目录下的 .env
}

const rawPassword = process.env.DB_PASSWORD || '';
const PLACEHOLDER = /^(YOUR_MYSQL_PASSWORD|CHANGE_ME.*|<.*>)$/i;

module.exports = {
  // 仅用于启动自检与排错，不参与业务逻辑
  env: {
    path: envExists ? envPath : '(未找到 server/.env，使用内置默认值)',
    loaded: envExists,
    passwordIsPlaceholder: rawPassword === '' || PLACEHOLDER.test(rawPassword),
    passwordLength: rawPassword.length
  },
  port: parseInt(process.env.PORT || '9090', 10),
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: rawPassword,
    database: process.env.DB_NAME || 'smart_dormitory'
  },
  jwtSecret: process.env.JWT_SECRET || 'smart-dormitory-secret',
  // 设备上报共享密钥：dev 用默认值即可；prod 必须在 .env 中改为高强度随机值
  deviceKey: process.env.DEVICE_KEY || 'smart-dorm-device-key',
  simulator: {
    enabled: (process.env.SIMULATOR || 'on') === 'on',
    interval: parseInt(process.env.SIMULATOR_INTERVAL || '15000', 10)
  }
};
