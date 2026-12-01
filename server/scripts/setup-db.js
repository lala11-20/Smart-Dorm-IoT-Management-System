// 数据库配置自检 / 密码写入工具
//   npm run db:check   只做自检：打印脱敏配置并实际连一次 MySQL
//   npm run db:setup   交互式输入 MySQL 密码，写入 server/.env 后立即验证
// 密码只写入本机 .env，不会打印、不会回显、不会提交到 Git。
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const envPath = path.join(__dirname, '..', '.env');
const config = require('../config');

function mask(v) {
  if (!v) return '(空)';
  return `已填写，长度 ${v.length}，内容已隐藏`;
}

async function tryConnect(password) {
  const conn = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password,
    database: config.db.database,
    connectTimeout: 5000
  });
  try {
    await conn.ping();
    const [[row]] = await conn.query('SELECT VERSION() AS version, DATABASE() AS db');
    return row;
  } finally {
    await conn.end();
  }
}

async function runCheck(password) {
  console.log('---- 数据库配置自检 ----');
  console.log('配置文件：', config.env.path);
  console.log('连接目标：', `${config.db.user}@${config.db.host}:${config.db.port}/${config.db.database}`);
  if (config.env.passwordIsPlaceholder && password === undefined) {
    console.log('DB_PASSWORD：', config.db.password ? `仍是占位符「${config.db.password}」` : '(空)');
    console.log('⚠️  这就是 Access denied 的原因：MySQL 把占位符当成了真实密码。');
  } else {
    console.log('DB_PASSWORD：', mask(password === undefined ? config.db.password : password));
  }
  console.log('注意：只有 server/.env 生效，改 .env.example 不影响后端。');
  try {
    const row = await tryConnect(password === undefined ? config.db.password : password);
    console.log(`✅ 连接成功：MySQL ${row.version}，当前库 ${row.db}`);
    return true;
  } catch (e) {
    console.log('❌ 连接失败：', e.code || '', e.message);
    if (e.code === 'ER_ACCESS_DENIED_ERROR' || /Access denied/i.test(e.message)) {
      console.log('   含义：MySQL 收到了密码但判定不正确。请确认与 Navicat 连接所用密码一致。');
      console.log('   修法：在 server 目录运行 npm run db:setup 重新写入，或手动编辑 server/.env 的 DB_PASSWORD 行。');
    } else if (e.code === 'ECONNREFUSED') {
      console.log('   含义：3306 端口连不上，MySQL 服务未启动或端口不同。');
    } else if (e.code === 'ER_BAD_DB_ERROR') {
      console.log('   含义：库 smart_dormitory 不存在，请先在 Navicat 建库并运行 db/smart_dormitory.sql。');
    }
    return false;
  }
}

function quoteIfNeeded(v) {
  if (v === '' || /[\s#"']/.test(v)) {
    return '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  }
  return v;
}

function writePassword(password) {
  let text = fs.existsSync(envPath)
    ? fs.readFileSync(envPath, 'utf8')
    : fs.readFileSync(path.join(__dirname, '..', '.env.example'), 'utf8');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const idx = lines.findIndex(l => /^\s*DB_PASSWORD\s*=/.test(l));
  const newLine = `DB_PASSWORD=${quoteIfNeeded(password)}`;
  if (idx === -1) lines.push(newLine);
  else lines[idx] = newLine;
  fs.writeFileSync(envPath, lines.join(eol), 'utf8');
}

function readHidden(promptText) {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    if (!stdin.isTTY) {
      reject(new Error('当前不是交互终端。请直接在 VS Code 编辑 server/.env 的 DB_PASSWORD 行，再用 npm run db:check 验证。'));
      return;
    }
    process.stdout.write(promptText);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let buf = '';
    const cleanup = () => {
      stdin.removeListener('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
    };
    const onData = ch => {
      if (ch === '\r' || ch === '\n') {
        cleanup();
        process.stdout.write('\n');
        resolve(buf);
      } else if (ch === '\u0003') {
        cleanup();
        process.stdout.write('\n');
        reject(new Error('已取消'));
      } else if (ch === '\u0008' || ch === '\u007f') {
        buf = buf.slice(0, -1);
      } else {
        buf += ch;
      }
    };
    stdin.on('data', onData);
  });
}

async function main() {
  if (process.argv.includes('--check')) {
    const ok = await runCheck();
    if (!ok) process.exitCode = 1;
    return;
  }
  console.log('将把新密码写入：', envPath);
  console.log('只修改 DB_PASSWORD 一行，其它配置保持不变。输入内容不会回显。');
  const password = await readHidden('请输入修改后的 MySQL root 密码：');
  if (!password) {
    console.log('密码为空，未写入。若本机 root 确实无密码，请手动把 server/.env 改为 DB_PASSWORD=');
    process.exitCode = 1;
    return;
  }
  writePassword(password);
  console.log('已写入 server/.env，开始验证连接…');
  const ok = await runCheck(password);
  if (!ok) {
    console.log('密码已保存，但连接仍未通过。可重新运行 npm run db:setup 修改，或先确认 Navicat 里的连接密码。');
    process.exitCode = 1;
  } else {
    console.log('现在可以重启后端：npm start');
  }
}

main().catch(e => {
  console.error('操作失败：', e.message);
  process.exitCode = 1;
});
