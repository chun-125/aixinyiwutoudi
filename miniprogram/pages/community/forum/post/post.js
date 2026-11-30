Page({
  data: {
    content: '',
    canPublish: false
  },

  onContentInput(e) {
    this.setData({
      content: e.detail.value,
      canPublish: e.detail.value.trim().length > 5
    })
  },

  publishPost() {
    if (this.data.content.trim().length < 5) {
      wx.showToast({ title: '内容太短，请多写一点', icon: 'none' })
      return
    }

    wx.showLoading({ title: '发布中...' })

    const db = wx.cloud.database()
    const app = getApp()

    db.collection('community_posts').add({
      data: {
        content: this.data.content,
        nickName: app.globalData.userInfo ? app.globalData.userInfo.nickName : '匿名用户',
        avatarUrl: app.globalData.userInfo ? app.globalData.userInfo.avatarUrl : '',
        likeCount: 0,
        commentCount: 0,
        createTime: db.serverDate()
      },
      success: () => {
        wx.hideLoading()
        wx.showToast({
          title: '发布成功！',
          icon: 'success'
        })
        setTimeout(() => {
          wx.navigateBack()
        }, 1500)
      },
      fail: (err) => {
        wx.hideLoading()
        wx.showToast({ title: '发布失败，请重试', icon: 'none' })
      }
    })
  }
})