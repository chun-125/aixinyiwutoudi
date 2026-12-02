Page({
  data: {
    recordNo: '',
    pointName: '投递点',
    estimatedPoints: 0,
    totalItems: 0,
  },

  onLoad(options = {}) {
    this.setData({
      recordNo: options.recordNo || '',
      pointName: options.pointName ? decodeURIComponent(options.pointName) : '投递点',
      estimatedPoints: Number(options.estimatedPoints) || 0,
      totalItems: Number(options.totalItems) || 0,
    })
  },

  // 查看我的投递（me 是 tabBar 页面，必须用 switchTab）
  goMyRecords() {
    wx.switchTab({ url: '/pages/me/me' })
  },

  // 继续投递：回到地图
  goMap() {
    wx.redirectTo({ url: '/pages/community/map/map' })
  },

  goHome() {
    wx.switchTab({ url: '/pages/index/index' })
  },

  onShareAppMessage() {
    return {
      title: '我刚通过爱心衣物投递小程序捐出了衣物，一起来参与吧',
      path: '/pages/index/index',
    }
  },
})
