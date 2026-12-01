const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const auth = require('../middleware/auth');
const { pool } = require('../db');
const { success, fail } = require('../utils/resp');

// 首启播种管理员账号（如不存在）
async function seedAdmin() {
  const [rows] = await pool.query('SELECT id FROM sys_user WHERE username = ?', ['admin']);
  if (rows.length === 0) {
    const hash = bcrypt.hashSync('admin123', 10);
    await pool.query(
      'INSERT INTO sys_user (username, password, role, real_name) VALUES (?,?,?,?)',
      ['admin', hash, 'admin', '系统管理员']
    );
    console.log('[seed] 已创建默认管理员  admin / admin123');
  }
}

// 登录  POST /api/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) return fail(res, '用户名和密码不能为空');
    const [rows] = await pool.query('SELECT * FROM sys_user WHERE username = ?', [username]);
    if (rows.length === 0) return fail(res, '用户不存在');
    const user = rows[0];
    if (!bcrypt.compareSync(password, user.password)) return fail(res, '密码错误');
    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      config.jwtSecret,
      { expiresIn: '7d' }
    );
    const { password: _p, ...safe } = user;
    success(res, { token, user: safe }, '登录成功');
  } catch (e) {
    console.error(e);
    fail(res, '登录失败：' + e.message);
  }
});

// 注册  POST /api/register
router.post('/register', async (req, res) => {
  try {
    const { username, password, confirmPassword } = req.body || {};
    if (!username || !password) return fail(res, '用户名和密码不能为空');
    if (password !== confirmPassword) return fail(res, '两次输入的密码不一致');
    if (username.length < 3) return fail(res, '用户名至少 3 个字符');
    if (password.length < 6) return fail(res, '密码至少 6 个字符');
    const [exists] = await pool.query('SELECT id FROM sys_user WHERE username = ?', [username]);
    if (exists.length) return fail(res, '该用户名已被注册');
    const hash = bcrypt.hashSync(password, 10);
    await pool.query(
      'INSERT INTO sys_user (username, password, role) VALUES (?,?,?)',
      [username, hash, 'student']
    );
    success(res, null, '注册成功，请登录');
  } catch (e) {
    console.error(e);
    fail(res, '注册失败：' + e.message);
  }
});

// 当前登录用户  GET /api/me
router.get('/me', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, username, role, real_name, student_id, dorm_room_id FROM sys_user WHERE id = ?',
      [req.user.id]
    );
    if (!rows.length) return fail(res, '用户不存在');
    success(res, rows[0], 'ok');
  } catch (e) {
    fail(res, '获取用户信息失败');
  }
});

module.exports = { router, seedAdmin };
