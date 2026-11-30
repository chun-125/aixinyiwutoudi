Page({
  data: {
    pointName: '未知投递点',
    deliverTime: '',
    points: 10
  },

  onLoad() {
    // 安全地接收从投递页传来的数据
    const eventChannel = this.getOpenerEventChannel()
    
    if (eventChannel && typeof eventChannel.on === 'function') {
      eventChannel.on('acceptSuccessData', (data) => {
        this.setData({
          pointName: data.pointName || '未知投递点',
          deliverTime: data.deliverTime || new Date().toLocaleString('zh-CN', { 
            month: 'short', 
            day: 'numeric', 
            hour: '2-digit', 
            minute: '2-digit' 
          }),
          points: data.points || 10
        })
      })
    } else {
      // 如果没有接收到数据，使用默认值
      this.setData({
        deliverTime: new Date().toLocaleString('zh-CN', { 
          month: 'short', 
          day: 'numeric', 
          hour: '2-digit', 
          minute: '2-digit' 
        })
      })
    }
  },

  // 分享配置（正确写法）
  onShareAppMessage() {
    return {
      title: '我刚刚通过爱心衣物投递小程序捐出了衣物！感谢你的支持❤️',
      path: '/pages/index/index',
      imageUrl: 'https://picsum.photos/id/1015/600/400'
    }
  },

  // 点击分享按钮时的提示
  onShare() {
    wx.showToast({
      title: '点击右上角「...」进行分享',
      icon: 'none'
    })
  },

  goHome() {
    wx.reLaunch({
      url: '/pages/index/index'
    })
  }
})