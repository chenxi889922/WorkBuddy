// pages/detail/detail.js
const app = getApp();

Page({
  data: {
    district: '',
    latestPrice: '--',
    changeRate: 0,
    headerBg: 'linear-gradient(135deg, #1a73e8, #4a9af5)',
    history: [],
    avgLine: 10000,
  },

  onLoad(options) {
    const name = decodeURIComponent(options.name || '青秀区');
    wx.setNavigationBarTitle({ title: name + ' - 房价详情' });
    this.setData({ district: name });
    this.fetchHistory(name);
  },

  fetchHistory(name) {
    const mockHistory = this.getMockHistory(name);
    this.processHistory(mockHistory);

    if (!app.globalData.openid) return;
    wx.request({
      url: app.globalData.apiBase + '/price/district/' + encodeURIComponent(name),
      success: (res) => {
        if (res.data.code === 0 && res.data.data.length) {
          this.processHistory(res.data.data);
        }
      }
    });
  },

  processHistory(list) {
    if (!list.length) return;
    const maxPrice = Math.max(...list.map(d => d.avg_price));
    const minPrice = Math.min(...list.map(d => d.avg_price));
    const range = maxPrice - minPrice || 1;
    const maxH = 200;

    const processed = list.map(item => ({
      ...item,
      _barH: Math.round(((item.avg_price - minPrice) / range) * maxH + 40),
      _shortWeek: item.week_label ? item.week_label.replace('2026-', '') : '',
    }));

    this.setData({
      history: processed,
      latestPrice: list[list.length - 1]?.avg_price || '--',
      changeRate: list[list.length - 1]?.change_rate || 0,
      avgLine: Math.round(list.reduce((s, d) => s + d.avg_price, 0) / list.length),
    });
  },

  // 模拟历史数据
  getMockHistory(name) {
    const basePrices = {
      '青秀区': 14800, '西乡塘区': 9200, '兴宁区': 10500,
      '江南区': 8800, '良庆区': 11800, '邕宁区': 7800, '武鸣区': 5200,
    };
    const base = basePrices[name] || 10000;
    const weeks = ['W16', 'W17', 'W18', 'W19', 'W20'];
    return weeks.map((w, i) => ({
      district: name,
      avg_price: Math.round(base + (i - 2) * (base * 0.01)),
      change_rate: Math.round((i - 2) * 0.4 * 100) / 100,
      week_label: '2026-' + w,
    }));
  }
});
