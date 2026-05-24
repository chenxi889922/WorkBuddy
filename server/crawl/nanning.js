/**
 * 南宁房价数据爬虫模块
 *
 * 说明：
 * - 安居客/链家等平台有反爬机制，建议先用手动录入方式快速启动
 * - 此爬虫仅供参考，实际使用需要根据目标网站的反爬策略做调整
 * - 建议配合代理池、请求间隔、UA轮换等策略使用
 *
 * 使用方法：
 * 1. 修改下方 CONFIG 中的 URL 为实际的安居客/链家南宁房价页面
 * 2. 运行：node server/crawl/nanning.js
 * 3. 数据会自动入库
 */

const axios = require('axios');
const cheerio = require('cheerio');

// ========== 配置区 ==========
const CONFIG = {
  // 安居客南宁房价页面（需要替换成实际URL）
  anjuku: {
    url: 'https://nanning.anjuke.com/market/',
    // 选择器可能需要根据实际页面调整
    selectors: {
      district: '.influence-item .district-name',
      price: '.influence-item .price-num',
      trend: '.influence-item .trend',
    }
  },
  // 链家南宁房价页面
  lianjia: {
    url: 'https://nn.lianjia.com/house/',
    selectors: {
      district: '.district-info .name',
      price: '.district-info .price',
    }
  },
};

// 南宁主要区域列表（备用：如果网页结构复杂无法解析）
const NANNING_DISTRICTS = [
  '青秀区', '西乡塘区', '兴宁区', '江南区', '良庆区', '邕宁区', '武鸣区'
];

// ========== 爬虫核心函数 ==========

/**
 * 爬取安居客南宁房价数据
 * @returns {Promise<Array>} 房价数据列表
 */
async function crawlAnjuku() {
  console.log('[爬虫] 正在从安居客爬取南宁房价数据...');
  try {
    const { url, selectors } = CONFIG.anjuku;

    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9',
        'Referer': 'https://www.anjuke.com/',
      },
      timeout: 10000,
    });

    const $ = cheerio.load(response.data);
    const results = [];

    // 尝试解析页面结构（可能需要根据实际页面调整）
    $(selectors.district).each((i, el) => {
      const district = $(el).text().trim();
      const priceEl = $(el).next(selectors.price);
      const price = parseFloat(priceEl.text().replace(/[^\d.]/g, '')) || 0;

      if (district && price > 0) {
        results.push({ district, avg_price: price });
      }
    });

    // 备选：手动匹配区域
    if (results.length === 0) {
      const bodyText = response.data;
      for (const district of NANNING_DISTRICTS) {
        const match = bodyText.match(new RegExp(`${district}[^\\d]*(\\d+(?:\\.\\d+)?)\\s*元`));
        if (match) {
          results.push({ district, avg_price: parseFloat(match[1]) });
        }
      }
    }

    console.log(`[爬虫] 安居客：成功解析 ${results.length} 条数据`);
    return results;
  } catch (err) {
    console.error('[爬虫] 安居客爬取失败:', err.message);
    return [];
  }
}

/**
 * 计算环比变化（模拟，需要有历史数据才能准确计算）
 * @param {number} currentPrice 当前价格
 * @param {number} lastPrice 上期价格
 * @returns {number} 变化百分比
 */
function calcChangeRate(currentPrice, lastPrice) {
  if (!lastPrice || lastPrice === 0) return 0;
  return Math.round(((currentPrice - lastPrice) / lastPrice) * 10000) / 100;
}

/**
 * 获取本周的周标签
 * @returns {string} 格式：2026-W20
 */
function getWeekLabel() {
  const now = new Date();
  const year = now.getFullYear();
  // 计算第几周
  const firstDay = new Date(year, 0, 1);
  const pastDays = (now - firstDay) / (1000 * 60 * 60 * 24);
  const weekNum = Math.ceil((pastDays + firstDay.getDay() + 1) / 7);
  return `${year}-W${weekNum}`;
}

// ========== 主函数 ==========

async function runCrawl() {
  console.log('='.repeat(50));
  console.log(`[爬虫] 南宁房价数据采集任务启动 - ${new Date().toLocaleString('zh-CN')}`);
  console.log('='.repeat(50));

  // 1. 爬取数据
  const data = await crawlAnjuku();

  if (data.length === 0) {
    console.log('[爬虫] 未获取到数据，请检查：');
    console.log('  1. 网络连接是否正常');
    console.log('  2. 目标网站是否可访问');
    console.log('  3. 页面结构是否已变化');
    console.log('\n[提示] 建议先用手动方式录入数据，参考 db/init.sql 中的 INSERT 语句');
    return;
  }

  // 2. 计算环比变化
  const weekLabel = getWeekLabel();
  const dataDate = new Date().toISOString().split('T')[0];

  const processedData = data.map(item => ({
    ...item,
    change_rate: 0, // 需要对比历史数据才能计算，这里暂设为0
    week_label: weekLabel,
    data_date: dataDate,
    source: 'anjuku',
  }));

  // 3. 打印结果
  console.log('\n[爬虫] 本周南宁房价数据：');
  console.log('-'.repeat(40));
  processedData.forEach(item => {
    const change = item.change_rate >= 0 ? `↑${item.change_rate}%` : `↓${Math.abs(item.change_rate)}%`;
    console.log(`  ${item.district}: ¥${item.avg_price}/㎡ (${change})`);
  });
  console.log('-'.repeat(40));
  console.log(`\n[爬虫] 完整数据已准备好，等待入库...`);

  return processedData;
}

// 单独运行此文件时执行爬虫
if (require.main === module) {
  runCrawl()
    .then(data => {
      if (data && data.length > 0) {
        console.log('\n[爬虫] 数据采集成功！');
        console.log('[提示] 将数据导入数据库：');
        console.log('  INSERT INTO price_data (district, avg_price, change_rate, week_label, data_date, source) VALUES');
        data.forEach(item => {
          console.log(`    ('${item.district}', ${item.avg_price}, ${item.change_rate}, '${item.week_label}', '${item.data_date}', '${item.source}'),`);
        });
        console.log('  ON DUPLICATE KEY UPDATE avg_price = VALUES(avg_price), change_rate = VALUES(change_rate);');
      }
      process.exit(0);
    })
    .catch(err => {
      console.error('[爬虫] 任务执行失败:', err);
      process.exit(1);
    });
}

module.exports = { crawlAnjuku, runCrawl };
