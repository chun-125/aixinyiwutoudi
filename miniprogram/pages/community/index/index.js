Page({
  data: {
    currentTab: 0,
    forumPosts: []   // 社区交流帖子列表
  },

  onShow() {
    if (this.data.currentTab === 1) {
      this.loadForumPosts()
    }
  },

  switchTab(e) {
    const index = parseInt(e.currentTarget.dataset.index)
    this.setData({ currentTab: index })

    if (index === 1) {
      this.loadForumPosts()
    }
  },

  goCommunity() {
    wx.navigateTo({
      url: '/pages/community/map/map'
    })
  },

  // 加载社区交流帖子
  async loadForumPosts() {
    wx.showLoading({ title: '加载中...' })
    try {
      const db = wx.cloud.database()
      const res = await db.collection('community_posts')
        .orderBy('createTime', 'desc')
        .get()

      const posts = res.data.map(item => ({
        ...item,
        createTime: item.createTime ? new Date(item.createTime).toLocaleString('zh-CN') : '未知时间'
      }))

      this.setData({ forumPosts: posts })
    } catch (err) {
      console.error(err)
    } finally {
      wx.hideLoading()
    }
  },

  goToPost() {
    wx.navigateTo({
      url: '/pages/community/forum/post/post'
    })
  },

  goToDiscover() {
    wx.navigateTo({
      url: '/pages/community/discover/discover'
    })
  },

    // 点赞（后续完善）
    likePost(e) {
      wx.showToast({
        title: '点赞功能开发中',
        icon: 'none'
      })
    },
})