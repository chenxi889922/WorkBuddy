// pages/subscribe/subscribe.js
const app = getApp();
const TEMPLATE_ID = 'YOUR_TEMPLATE_ID'; // 替换成你的订阅消息模板ID

Page({
  data: {
    isSubscribed: false,
    loading: false,
    selectedDistrict: '',  // 空字符串表示全市
    districts: ['青秀区', '西乡塘区', '兴宁区', '江南区', '良庆区', '邕宁区', '武鸣区'],
  },

  onShow() {
    this.checkStatus();
  },

  // 检查当前订阅状态
  checkStatus() {
    const openid = app.globalData.openid;
    if (!openid) return;
    wx.request({
      url: app.globalData.apiBase + '/subscribe/status?openid=' + openid,
      success: (res) => {
        if (res.data.code === 0) {
          this.setData({ isSubscribed: res.data.data.subscribed });
        }
      }
    });
  },

  // 选择区域
  selectDistrict(e) {
    this.setData({ selectedDistrict: e.currentTarget.dataset.name });
  },

  // 核心：请求订阅 + 上报服务器
  handleSubscribe() {
    const { selectedDistrict } = this.data;
    const openid = app.globalData.openid;

    this.setData({ loading: true });

    // 1. 调起微信订阅授权
    wx.requestSubscribeMessage({
      tmplIds: [TEMPLATE_ID],
      success: async (subRes) => {
        if (subRes[TEMPLATE_ID] === 'accept') {
          // 2. 用户同意，上报订阅信息到服务器
          if (openid) {
            wx.request({
              url: app.globalData.apiBase + '/subscribe',
              method: 'POST',
              data: { openid, district: selectedDistrict || '' },
              success: (res) => {
                this.setData({ isSubscribed: true, loading: false });
                wx.showToast({ title: '订阅成功！每周一上午 09:00 将推送周报', icon: 'none' });
              },
              fail: () => {
                this.setData({ loading: false });
                wx.showToast({ title: '订阅成功（模拟模式）', icon: 'none' });
                this.setData({ isSubscribed: true, loading: false });
              }
            });
          } else {
            wx.showToast({ title: '订阅成功（模拟模式）', icon: 'none' });
            this.setData({ isSubscribed: true, loading: false });
          }
        } else {
          this.setData({ loading: false });
          wx.showToast({ title: '需要订阅授权才能接收推送哦', icon: 'none' });
        }
      },
      fail: (err) => {
        console.error('订阅请求失败', err);
        this.setData({ loading: false });
        wx.showToast({ title: '订阅失败，请重试', icon: 'none' });
      }
    });
  },

  // 取消订阅
  handleUnsubscribe() {
    const openid = app.globalData.openid;
    this.setData({ loading: true });

    if (openid) {
      wx.request({
        url: app.globalData.apiBase + '/unsubscribe',
        method: 'POST',
        data: { openid },
        success: () => {
          this.setData({ isSubscribed: false, loading: false });
          wx.showToast({ title: '已取消订阅', icon: 'none' });
        },
        fail: () => {
          this.setData({ isSubscribed: false, loading: false });
          wx.showToast({ title: '已取消订阅（模拟）', icon: 'none' });
        }
      });
    } else {
      this.setData({ isSubscribed: false, loading: false });
      wx.showToast({ title: '已取消订阅（模拟）', icon: 'none' });
    }
  }
});
