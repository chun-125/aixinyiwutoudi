Page({
  data: {},

  onLoad() {
    console.log('❤️ 爱心衣物投递小程序 - 首页加载成功')
  },

  // 跳转到地图投递页面
  goCommunity() {
    wx.navigateTo({
      url: '/pages/community/map/map'
    })
  },

  // 跳转上门回收（旧衣回收）
  goPickup() {
    wx.navigateTo({
      url: '/pages/pickup/pickup'
    })
  },
})