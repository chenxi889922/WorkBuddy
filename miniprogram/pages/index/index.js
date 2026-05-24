// pages/index/index.js
const app = getApp();

Page({
  data: {
    weekLabel: '',
    updateTime: '',
    avgPrice: '--',
    upCount: 0,
    downCount: 0,
    districts: [],
    loading: true,
    useMock: true,  // 后端未启动时用模拟数据
  },

  onLoad() {
    this.fetchData();
  },

  onPullDownRefresh() {
    this.fetchData();
    wx.stopPullDownRefresh();
  },

  // 获取房价数据
  fetchData() {
    const { useMock } = this.data;
    this.setData({ loading: true });

    if (useMock || !app.globalData.openid) {
      // 模拟数据（后端未启动时显示）
      this.useMockData();
      return;
    }

    wx.request({
      url: app.globalData.apiBase + '/price/latest',
      success: (res) => {
        if (res.data.code === 0) {
          this.processData(res.data.data.latest);
        } else {
          this.useMockData();
        }
      },
      fail: () => {
        this.useMockData();
      }
    });
  },

  // 处理数据，更新页面
  processData(list) {
    if (!list || !list.length) return;
    const upCount = list.filter(d => d.change_rate >= 0).length;
    const downCount = list.length - upCount;
    const total = list.reduce((s, d) => s + d.avg_price, 0);
    const avgPrice = Math.round(total / list.length);

    this.setData({
      districts: list,
      weekLabel: list[0]?.week_label || '--',
      updateTime: this.formatDate(list[0]?.data_date),
      avgPrice,
      upCount,
      downCount,
      loading: false,
    });
  },

  // 模拟数据（用于无后端时展示效果）
  useMockData() {
    const mock = [
      { district: '青秀区', avg_price: 14800, change_rate: 0.52, week_label: '2026-W20' },
      { district: '西乡塘区', avg_price: 9200, change_rate: -0.35, week_label: '2026-W20' },
      { district: '兴宁区', avg_price: 10500, change_rate: 1.20, week_label: '2026-W20' },
      { district: '江南区', avg_price: 8800, change_rate: -0.80, week_label: '2026-W20' },
      { district: '良庆区', avg_price: 11800, change_rate: 2.10, week_label: '2026-W20' },
      { district: '邕宁区', avg_price: 7800, change_rate: 0.00, week_label: '2026-W20' },
      { district: '武鸣区', avg_price: 5200, change_rate: -0.15, week_label: '2026-W20' },
    ];
    this.processData(mock);
    this.setData({ useMock: true });
  },

  formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  },

  // 跳转区域详情
  goDetail(e) {
    const name = e.currentTarget.dataset.name;
    wx.navigateTo({ url: '/pages/detail/detail?name=' + encodeURIComponent(name) });
  }
});
