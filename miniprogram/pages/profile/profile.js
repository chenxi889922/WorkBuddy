// pages/profile/profile.js
const app = getApp();

Page({
  data: {
    nickname: '南宁房主',
    avatarText: '南',
    openidShort: '',
    isSubscribed: false,
  },

  onShow() {
    const { openid, isSubscribed } = app.globalData;
    this.setData({
      openidShort: openid ? openid.slice(0, 16) + '...' : '未登录',
      isSubscribed,
      avatarText: '南',
    });
  },

  goSubscribe() {
    wx.switchTab({ url: '/pages/subscribe/subscribe' });
  },

  goAbout() {
    wx.showModal({
      title: '关于南宁房价周报',
      content: '本小程序每周更新南宁各区域房价数据，并支持微信订阅推送。\n\n数据来源：南宁市房产交易公开数据。\n\n仅供参考，不构成任何投资建议。',
      showCancel: false,
    });
  },

  clearCache() {
    wx.showModal({
      title: '确认清除缓存？',
      content: '将清除本地登录状态和订阅缓存。',
      success: (res) => {
        if (res.confirm) {
          wx.clearStorageSync();
          app.globalData.openid = '';
          app.globalData.isSubscribed = false;
          this.setData({ openidShort: '未登录', isSubscribed: false });
          wx.showToast({ title: '缓存已清除', icon: 'success' });
        }
      }
    });
  }
});
