App({
  globalData: {
    openid: null
  },

  onLaunch() {
    // 关键：先初始化云开发
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力')
    } else {
      wx.cloud.init({
        env: 'cloud1-0gjs36z49a1ec9c4',   // ←←← 这里很重要！
        traceUser: true,
      })
    }

    // 延迟获取 openid
    setTimeout(() => {
      this.getOpenid()
    }, 1000)
  },

  getOpenid() {
    wx.cloud.callFunction({
      name: 'login',
      success: res => {
        if (res.result && res.result.openid) {
          this.globalData.openid = res.result.openid
          console.log('✅ openid 获取成功:', res.result.openid)
        }
      },
      fail: err => {
        console.warn('openid 获取失败（不影响地图显示）', err)
      }
    })
  }
})