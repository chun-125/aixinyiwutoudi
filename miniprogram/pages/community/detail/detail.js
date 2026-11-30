Page({
  data: {
    point: {}
  },

  onLoad() {
    const eventChannel = this.getOpenerEventChannel()
    
    // 接收从地图页传过来的点位数据
    eventChannel.on('acceptDataFromOpenerPage', (data) => {
      if (data && data.point) {
        this.setData({ 
          point: data.point 
        })
        console.log('收到点位数据：', data.point)
      } else {
        wx.showToast({ title: '点位数据加载失败', icon: 'none' })
      }
    })

    // 兼容处理：如果没有通过 eventChannel 传数据，尝试从 options 获取
    // （当前我们用 eventChannel，所以这个是备用）
  },

  // 一键导航
  navigateToPoint() {
    const p = this.data.point
    if (!p || !p.latitude) {
      wx.showToast({ title: '点位信息不完整', icon: 'none' })
      return
    }

    wx.openLocation({
      latitude: p.latitude,
      longitude: p.longitude,
      name: p.name || '投递点',
      address: p.address || ''
    })
  },

  // 我要投递（后面会完善）
  goDeliver() {
    const p = this.data.point
    if (!p || !p._id) {
      wx.showToast({ title: '点位信息错误', icon: 'none' })
      return
    }

    wx.navigateTo({
      url: '/pages/community/deliver/deliver',
      success: (res) => {
        res.eventChannel.emit('acceptDataFromOpenerPage', { point: p })
      }
    })
  }
})