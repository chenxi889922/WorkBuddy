// app.js - 南宁房价周报小程序
App({
  globalData: {
    openid: '',
    apiBase: 'http://localhost:3000/api',  // 替换成你的服务器地址
    isSubscribed: false,
  },

  onLaunch() {
    this.login();
  },

  // 微信登录，获取 openid
  login() {
    wx.login({
      success: (res) => {
        if (res.code) {
          wx.request({
            url: this.globalData.apiBase + '/auth/login',
            method: 'POST',
            data: { code: res.code },
            success: (loginRes) => {
              if (loginRes.data.code === 0) {
                this.globalData.openid = loginRes.data.data.openid;
                // 查询订阅状态
                this.checkSubscribeStatus();
              }
            },
            fail: () => {
              console.log('后端服务未启动，使用模拟数据模式');
            }
          });
        }
      }
    });
  },

  // 查询用户订阅状态
  checkSubscribeStatus() {
    const { openid, apiBase } = this.globalData;
    if (!openid) return;
    wx.request({
      url: apiBase + '/subscribe/status?openid=' + openid,
      success: (res) => {
        if (res.data.code === 0) {
          this.globalData.isSubscribed = res.data.data.subscribed;
        }
      }
    });
  }
});
