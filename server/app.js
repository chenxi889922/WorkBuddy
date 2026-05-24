// 南宁房价周报小程序 - 后端服务（SQLite版）
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const fs = require('fs');
const path = require('path');
const axios = require('axios');

// sql.js 是纯 JS 实现，无需编译
const initSqlJs = require('sql.js');

const app = express();
app.use(cors());
app.use(express.json());

// ========== 数据库路径 ==========
const DB_PATH = path.join(__dirname, 'db', 'house.db');
let db = null;

// ========== 微信配置 ==========
const WECHAT_CONFIG = {
  appid: 'wx6e5bbfc6ac46d6dc',
  secret: '7ef4c201c13681d71a7d3fca2354fad8',
  template_id: 'YOUR_TEMPLATE_ID',  // 待申请
};

// ========== access_token 缓存 ==========
let accessTokenCache = { token: '', expireTime: 0 };

async function getAccessToken() {
  const now = Date.now();
  if (accessTokenCache.token && now < accessTokenCache.expireTime) {
    return accessTokenCache.token;
  }
  const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${WECHAT_CONFIG.appid}&secret=${WECHAT_CONFIG.secret}`;
  const res = await axios.get(url);
  if (res.data.errcode) throw new Error('获取access_token失败: ' + res.data.errmsg);
  accessTokenCache = {
    token: res.data.access_token,
    expireTime: now + (res.data.expires_in - 300) * 1000,
  };
  return accessTokenCache.token;
}

// ========== 数据库初始化 ==========
async function initDatabase() {
  const SQL = await initSqlJs();  // initSqlJs() 返回 Promise，需 await

  // 尝试读取已有数据库文件
  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
    console.log('[DB] 已加载已有数据库:', DB_PATH);
  } else {
    db = new SQL.Database();
    console.log('[DB] 创建新数据库');
  }

  // 创建表
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      openid TEXT UNIQUE NOT NULL,
      nickname TEXT,
      avatar TEXT,
      city TEXT DEFAULT '南宁',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS price_data (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      district TEXT NOT NULL,
      avg_price REAL NOT NULL,
      change_rate REAL,
      week_label TEXT NOT NULL,
      data_date TEXT NOT NULL,
      source TEXT DEFAULT 'manual',
      UNIQUE(district, week_label)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      openid TEXT NOT NULL,
      template_id TEXT,
      district TEXT,
      subscribed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_sent_at DATETIME,
      is_active INTEGER DEFAULT 1
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS push_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subscription_id INTEGER,
      openid TEXT,
      template_id TEXT,
      data_json TEXT,
      status TEXT,
      error_msg TEXT,
      pushed_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 插入示例数据（如果表为空）
  const count = db.exec("SELECT COUNT(*) FROM price_data");
  if (count[0] && count[0].values[0][0] === 0) {
    const districts = [
      ['青秀区', 14800, 0.52, '2026-W20', '2026-05-17'],
      ['西乡塘区', 9200, -0.35, '2026-W20', '2026-05-17'],
      ['兴宁区', 10500, 1.20, '2026-W20', '2026-05-17'],
      ['江南区', 8800, -0.80, '2026-W20', '2026-05-17'],
      ['良庆区', 11800, 2.10, '2026-W20', '2026-05-17'],
      ['邕宁区', 7800, 0.00, '2026-W20', '2026-05-17'],
      ['武鸣区', 5200, -0.15, '2026-W20', '2026-05-17'],
    ];
    const stmt = db.prepare("INSERT INTO price_data (district, avg_price, change_rate, week_label, data_date) VALUES (?, ?, ?, ?, ?)");
    for (const d of districts) {
      stmt.run(d);
    }
    stmt.free();
    console.log('[DB] 已插入示例数据');
  }

  saveDb();
  console.log('[DB] 数据库初始化完成');
}

function saveDb() {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

// ========== 辅助函数：SQL结果转数组 ==========
function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length) stmt.bind(params);
  const results = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject());
  }
  stmt.free();
  return results;
}

function queryOne(sql, params = []) {
  const results = queryAll(sql, params);
  return results[0] || null;
}

function runSql(sql, params = []) {
  db.run(sql, params);
  saveDb();
}

// ========== 路由：微信登录 ==========
app.post('/api/auth/login', async (req, res) => {
  try {
    const { code } = req.body;
    if (!code) return res.json({ code: 400, message: '缺少 code' });

    const url = `https://api.weixin.qq.com/sns/jscode2session?appid=${WECHAT_CONFIG.appid}&secret=${WECHAT_CONFIG.secret}&js_code=${code}&grant_type=authorization_code`;
    const wxRes = await axios.get(url);

    if (wxRes.data.errcode) {
      return res.json({ code: wxRes.data.errcode, message: wxRes.data.errmsg });
    }

    const { openid } = wxRes.data;

    // upsert 用户
    const existing = queryOne('SELECT id FROM users WHERE openid = ?', [openid]);
    if (!existing) {
      db.run('INSERT INTO users (openid) VALUES (?)', [openid]);
      saveDb();
    }

    res.json({ code: 0, message: '登录成功', data: { openid } });
  } catch (err) {
    console.error('登录失败', err.message);
    res.json({ code: 500, message: err.message });
  }
});

// ========== 路由：获取最新房价 ==========
app.get('/api/price/latest', async (req, res) => {
  try {
    const latest = queryAll('SELECT * FROM price_data ORDER BY data_date DESC, id DESC LIMIT 7');
    res.json({ code: 0, data: { latest } });
  } catch (err) {
    res.json({ code: 500, message: err.message });
  }
});

// ========== 路由：获取区域历史 ==========
app.get('/api/price/district/:name', async (req, res) => {
  try {
    const rows = queryAll('SELECT * FROM price_data WHERE district = ? ORDER BY data_date ASC', [req.params.name]);
    res.json({ code: 0, data: rows });
  } catch (err) {
    res.json({ code: 500, message: err.message });
  }
});

// ========== 路由：订阅周报 ==========
app.post('/api/subscribe', async (req, res) => {
  try {
    const { openid, district } = req.body;
    if (!openid) return res.json({ code: 400, message: '缺少 openid' });

    const user = queryOne('SELECT id FROM users WHERE openid = ?', [openid]);
    if (!user) return res.json({ code: 404, message: '用户不存在' });

    // 取消旧订阅，插入新订阅
    db.run('UPDATE subscriptions SET is_active = 0 WHERE openid = ?', [openid]);
    db.run(
      'INSERT INTO subscriptions (user_id, openid, template_id, district, is_active) VALUES (?, ?, ?, ?, 1)',
      [user.id, openid, WECHAT_CONFIG.template_id, district || null]
    );
    saveDb();

    res.json({ code: 0, message: '订阅成功' });
  } catch (err) {
    res.json({ code: 500, message: err.message });
  }
});

// ========== 路由：取消订阅 ==========
app.post('/api/unsubscribe', async (req, res) => {
  try {
    const { openid } = req.body;
    db.run('UPDATE subscriptions SET is_active = 0 WHERE openid = ?', [openid]);
    saveDb();
    res.json({ code: 0, message: '已取消订阅' });
  } catch (err) {
    res.json({ code: 500, message: err.message });
  }
});

// ========== 路由：订阅状态 ==========
app.get('/api/subscribe/status', async (req, res) => {
  try {
    const { openid } = req.query;
    const rows = queryAll('SELECT * FROM subscriptions WHERE openid = ? AND is_active = 1', [openid]);
    res.json({ code: 0, data: { subscribed: rows.length > 0, subscriptions: rows } });
  } catch (err) {
    res.json({ code: 500, message: err.message });
  }
});

// ========== 发送订阅消息 ==========
async function sendSubscribeMessage(openid, priceData) {
  try {
    const token = await getAccessToken();

    const topChange = [...priceData].sort((a, b) => Math.abs(b.change_rate) - Math.abs(a.change_rate))[0];
    const changeText = topChange.change_rate >= 0
      ? `${topChange.district}涨${topChange.change_rate}%`
      : `${topChange.district}跌${Math.abs(topChange.change_rate)}%`;

    const msgData = {
      thing1: { value: '南宁房价周报' },
      thing2: { value: `${priceData[0]?.week_label || '本周'}已更新` },
      thing3: { value: changeText },
      time4: { value: new Date().toLocaleDateString() },
    };

    const url = `https://api.weixin.qq.com/cgi-bin/message/subscribe/send?access_token=${token}`;
    const payload = {
      touser: openid,
      template_id: WECHAT_CONFIG.template_id,
      page: 'pages/index/index',
      data: msgData,
    };

    const res = await axios.post(url, payload);
    return { success: res.data.errcode === 0, result: res.data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ========== 定时推送（每周一 09:00） ==========
cron.schedule('0 9 * * 1', async () => {
  console.log('[定时推送] 开始执行...', new Date().toLocaleString('zh-CN'));
  try {
    const priceRows = queryAll('SELECT * FROM price_data ORDER BY data_date DESC LIMIT 7');
    const subRows = queryAll('SELECT * FROM subscriptions WHERE is_active = 1');

    console.log(`[定时推送] 找到 ${subRows.length} 个订阅用户`);

    for (const sub of subRows) {
      const result = await sendSubscribeMessage(sub.openid, priceRows);
      db.run(
        'INSERT INTO push_logs (subscription_id, openid, template_id, data_json, status, error_msg) VALUES (?, ?, ?, ?, ?, ?)',
        [sub.id, sub.openid, sub.template_id, JSON.stringify(priceRows), result.success ? 'success' : 'failed', result.error || null]
      );
      if (result.success) {
        db.run('UPDATE subscriptions SET last_sent_at = CURRENT_TIMESTAMP WHERE id = ?', [sub.id]);
      }
      saveDb();
      await new Promise(r => setTimeout(r, 100));
    }
    console.log('[定时推送] 完成');
  } catch (err) {
    console.error('[定时推送] 失败', err);
  }
}, { timezone: 'Asia/Shanghai' });

// ========== 手动触发推送（测试用） ==========
app.post('/api/admin/push-now', async (req, res) => {
  try {
    const priceRows = queryAll('SELECT * FROM price_data ORDER BY data_date DESC LIMIT 7');
    const subRows = queryAll('SELECT * FROM subscriptions WHERE is_active = 1');
    const results = [];
    for (const sub of subRows) {
      const result = await sendSubscribeMessage(sub.openid, priceRows);
      results.push({ openid: sub.openid, success: result.success });
    }
    res.json({ code: 0, data: results });
  } catch (err) {
    res.json({ code: 500, message: err.message });
  }
});

// ========== 更新房价数据（手动录入接口） ==========
app.post('/api/admin/update-price', async (req, res) => {
  try {
    const { districts } = req.body; // [{district, avg_price, change_rate}]
    if (!districts || !Array.isArray(districts)) {
      return res.json({ code: 400, message: '请提供 districts 数组' });
    }

    const weekLabel = '2026-W20';
    const dataDate = new Date().toISOString().split('T')[0];

    for (const d of districts) {
      db.run(`
        INSERT INTO price_data (district, avg_price, change_rate, week_label, data_date, source)
        VALUES (?, ?, ?, ?, ?, 'manual')
        ON CONFLICT(district, week_label) DO UPDATE SET
          avg_price = excluded.avg_price,
          change_rate = excluded.change_rate
      `, [d.district, d.avg_price, d.change_rate || 0, weekLabel, dataDate]);
    }
    saveDb();

    res.json({ code: 0, message: `已更新 ${districts.length} 条数据` });
  } catch (err) {
    res.json({ code: 500, message: err.message });
  }
});

// ========== 启动 ==========
const PORT = 3000;

async function start() {
  await initDatabase();

  app.listen(PORT, () => {
    console.log(`\n南宁房价周报后端服务启动成功！`);
    console.log(`服务地址: http://localhost:${PORT}`);
    console.log(`\nAPI列表:`);
    console.log(`  POST /api/auth/login       - 微信登录`);
    console.log(`  GET  /api/price/latest    - 获取最新房价`);
    console.log(`  GET  /api/price/district/:name - 区域历史`);
    console.log(`  POST /api/subscribe       - 订阅周报`);
    console.log(`  POST /api/unsubscribe     - 取消订阅`);
    console.log(`  GET  /api/subscribe/status - 订阅状态`);
    console.log(`  POST /api/admin/push-now  - 手动触发推送`);
    console.log(`  POST /api/admin/update-price - 更新房价数据`);
    console.log(`\n定时推送: 每周一 09:00 (Asia/Shanghai)`);
  });
}

start().catch(err => {
  console.error('启动失败:', err);
  process.exit(1);
});
