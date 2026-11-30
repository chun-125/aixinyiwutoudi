Page({
  data: {
    posts: []
  },

  onShow() {
    this.loadPosts()
  },

  async loadPosts() {
    wx.showLoading({ title: '加载帖子...' })

    try {
      const db = wx.cloud.database()
      const res = await db.collection('community_posts')
        .orderBy('createTime', 'desc')
        .get()

      const posts = res.data.map(item => ({
        ...item,
        createTime: item.createTime ? new Date(item.createTime).toLocaleString('zh-CN') : '未知时间'
      }))

      this.setData({ posts })
    } catch (err) {
      console.error(err)
      wx.showToast({ title: '加载失败', icon: 'none' })
    } finally {
      wx.hideLoading()
    }
  },

  goToPost() {
    wx.navigateTo({
      url: '/pages/community/forum/post/post'
    })
  },
})