const api = require('../../../utils/api')
const { formatTime } = require('../../../utils/format')

Page({
  data: {
    postId: '',
    post: null,
    comments: [],
    loading: true,
    error: '',
    input: '',
    sending: false,
  },

  onLoad(options = {}) {
    const postId = options.id || ''
    if (!postId) {
      this.setData({ loading: false, error: '缺少帖子信息' })
      return
    }
    this.setData({ postId })
    this.load()
  },

  async load() {
    this.setData({ loading: true, error: '' })
    try {
      const res = await api.call('community', 'postDetail', { postId: this.data.postId })
      const post = res.post || {}
      this.setData({
        post: {
          ...post,
          timeText: formatTime(post.createdAt),
        },
        comments: (res.comments || []).map((c) => ({
          ...c,
          timeText: formatTime(c.createdAt),
          nickName: (c.authorSnapshot && c.authorSnapshot.nickName) || '匿名用户',
          avatarUrl: (c.authorSnapshot && c.authorSnapshot.avatarUrl) || '',
        })),
      })
    } catch (e) {
      this.setData({ error: e.message || '帖子加载失败' })
    } finally {
      this.setData({ loading: false })
    }
  },

  onInput(e) {
    this.setData({ input: e.detail.value })
  },

  async sendComment() {
    if (this.data.sending) return
    const content = this.data.input.trim()
    if (!content) {
      wx.showToast({ title: '说点什么吧', icon: 'none' })
      return
    }

    this.setData({ sending: true })
    try {
      await api.call('community', 'comment', { postId: this.data.postId, content }, { silent: true })
      this.setData({ input: '' })
      // 重新拉一次，保证顺序与计数都是服务端的真值
      await this.load()
      wx.showToast({ title: '评论成功', icon: 'success' })
    } catch (e) {
      wx.showToast({ title: e.message || '评论失败', icon: 'none' })
    } finally {
      this.setData({ sending: false })
    }
  },

  async toggleLike() {
    const post = this.data.post
    if (!post) return
    const wasLiked = !!post.liked
    const nextLiked = !wasLiked
    this.setData({
      'post.liked': nextLiked,
      'post.likeCount': Math.max(0, (post.likeCount || 0) + (nextLiked ? 1 : -1)),
    })
    try {
      await api.call('community', nextLiked ? 'like' : 'unlike', { postId: this.data.postId }, { silent: true })
    } catch (e) {
      this.setData({
        'post.liked': wasLiked,
        'post.likeCount': post.likeCount || 0,
      })
    }
  },

  previewImage(e) {
    const { url, urls } = e.currentTarget.dataset
    if (urls && urls.length) wx.previewImage({ current: url, urls })
  },

  report() {
    wx.showModal({
      title: '举报帖子',
      editable: true,
      placeholderText: '请填写举报原因',
      confirmText: '提交举报',
      success: async (r) => {
        if (!r.confirm) return
        const reason = String(r.content || '').trim()
        if (!reason) {
          wx.showToast({ title: '请填写举报原因', icon: 'none' })
          return
        }
        try {
          await api.call('community', 'report', { postId: this.data.postId, reason }, { loading: true, loadingText: '提交中...' })
          wx.showToast({ title: '已提交，我们会尽快处理', icon: 'none' })
        } catch (e) {}
      },
    })
  },

  retry() {
    this.load()
  },

  goBack() {
    wx.navigateBack({ fail: () => wx.switchTab({ url: '/pages/community/index/index' }) })
  },
})
