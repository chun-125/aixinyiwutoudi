const app = getApp()

Page({
  data: {
    records: [],
    total: 0
  },

  onLoad() {
    this.loadAllRecords()
  },

  async loadAllRecords() {
    wx.showLoading({ title: '加载中...' })

    try {
      const db = wx.cloud.database()
      const openid = app.globalData.openid || ''

      const res = await db.collection('deliver_records')
        .where(openid ? { _openid: openid } : {})
        .orderBy('createTime', 'desc')
        .get()

      const records = res.data.map(item => {
        const time = item.deliverTime || item.createTime
        return {
          ...item,
          deliverTime: time ? new Date(time).toLocaleString('zh-CN', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
          }) : '未知时间'
        }
      })

      this.setData({
        records: records,
        total: res.data.length
      })
    } catch (err) {
      console.error(err)
      wx.showToast({ title: '加载失败', icon: 'none' })
    } finally {
      wx.hideLoading()
    }
  }
})