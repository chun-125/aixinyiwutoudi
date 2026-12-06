const api = require('../../../utils/api')
const { formatTime } = require('../../../utils/format')
const { uploadImages } = require('../../../utils/upload')

const TOPICS = ['环保心得', '投递攻略', '旧衣改造', '求助问答']

Page({
  data: {
    currentTab: 0, // 0 社区投递 / 1 社区交流 / 2 发布
    posts: [],
    page: 0,
    hasMore: true,
    loading: false,
    topics: TOPICS,
    topic: '',
    content: '',
    images: [],
    maxImages: 9,
    publishing: false,
    canPublish: false,
  },

  onShow() {
    if (this.data.currentTab === 1) this.reloadPosts()
  },

  onPullDownRefresh() {
    const task = this.data.currentTab === 1 ? this.reloadPosts() : Promise.resolve()
    task.then(() => wx.stopPullDownRefresh())
  },

  onReachBottom() {
    if (this.data.currentTab === 1) this.loadPosts()
  },

  switchTab(e) {
    const index = Number(e.currentTarget.dataset.index)
    if (index === this.data.currentTab) return
    this.setData({ currentTab: index })
    if (index === 1 && this.data.posts.length === 0) this.reloadPosts()
  },

  goCommunity() {
    wx.navigateTo({ url: '/pages/community/map/map' })
  },

  // ========== 帖子流 ==========
  reloadPosts() {
    this.setData({ page: 0, hasMore: true, posts: [] })
    return this.loadPosts()
  },

  async loadPosts() {
    if (this.data.loading || !this.data.hasMore) return
    this.setData({ loading: true })
    try {
      const res = await api.call(
        'community',
        'feed',
        { page: this.data.page, pageSize: 10, topic: this.data.topic || undefined },
        { silent: true }
      )
      const list = (res.list || []).map((p) => ({
        ...p,
        timeText: formatTime(p.createdAt),
        firstImage: (p.images && p.images[0]) || '',
        moreCount: Math.max(0, (p.images || []).length - 1),
      }))
      this.setData({
        posts: this.data.page === 0 ? list : this.data.posts.concat(list),
        page: this.data.page + 1,
        hasMore: !!res.hasMore,
      })
    } catch (e) {
      console.error('加载帖子失败', e)
    } finally {
      this.setData({ loading: false })
    }
  },

  filterTopic(e) {
    const topic = e.currentTarget.dataset.topic
    this.setData({ topic: this.data.topic === topic ? '' : topic })
    this.reloadPosts()
  },

  // 点赞 / 取消（先本地反馈，失败回滚）
  async toggleLike(e) {
    const id = e.currentTarget.dataset.id
    const index = Number(e.currentTarget.dataset.index)
    const post = this.data.posts[index]
    if (!post) return

    const wasLiked = !!post.liked
    const nextLiked = !wasLiked
    const nextCount = Math.max(0, (post.likeCount || 0) + (nextLiked ? 1 : -1))

    this.setData({
      [`posts[${index}].liked`]: nextLiked,
      [`posts[${index}].likeCount`]: nextCount,
    })

    try {
      await api.call('community', nextLiked ? 'like' : 'unlike', { postId: id }, { silent: true })
    } catch (err) {
      this.setData({
        [`posts[${index}].liked`]: wasLiked,
        [`posts[${index}].likeCount`]: post.likeCount || 0,
      })
      wx.showToast({ title: '操作失败，请重试', icon: 'none' })
    }
  },

  goDetail(e) {
    const id = e.currentTarget.dataset.id
    if (id) wx.navigateTo({ url: `/pages/community/postDetail/postDetail?id=${id}` })
  },

  previewImage(e) {
    const { urls, url } = e.currentTarget.dataset
    if (urls && urls.length) wx.previewImage({ current: url, urls })
  },

  // ========== 发布 ==========
  goPublish() {
    this.setData({ currentTab: 2 })
  },

  backToFeed() {
    this.setData({ currentTab: 1 })
    if (this.data.posts.length === 0) this.reloadPosts()
  },

  onContentInput(e) {
    const content = e.detail.value
    this.setData({ content, canPublish: content.trim().length >= 5 })
  },

  selectTopic(e) {
    const topic = e.currentTarget.dataset.topic
    this.setData({ topic: this.data.topic === topic ? '' : topic })
  },

  chooseImages() {
    const remain = this.data.maxImages - this.data.images.length
    if (remain <= 0) return
    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const paths = (res.tempFiles || []).map((f) => f.tempFilePath)
        this.setData({ images: this.data.images.concat(paths).slice(0, this.data.maxImages) })
      },
      fail: () => {},
    })
  },

  removeImage(e) {
    const index = Number(e.currentTarget.dataset.index)
    const images = this.data.images.slice()
    images.splice(index, 1)
    this.setData({ images })
  },

  previewLocal(e) {
    const index = Number(e.currentTarget.dataset.index)
    wx.previewImage({ current: this.data.images[index], urls: this.data.images })
  },

  async publish() {
    if (this.data.publishing) return
    const content = this.data.content.trim()
    if (content.length < 5) {
      wx.showToast({ title: '至少写 5 个字', icon: 'none' })
      return
    }

    this.setData({ publishing: true })
    try {
      let imageIDs = []
      if (this.data.images.length) {
        wx.showLoading({ title: '上传图片…', mask: true })
        imageIDs = await uploadImages(this.data.images, 'post')
        wx.hideLoading()
      }

      await api.call(
        'community',
        'createPost',
        { content, images: imageIDs, topic: this.data.topic },
        { loading: true, loadingText: '发布中...' }
      )

      this.setData({ publishing: false, content: '', images: [], topic: '', canPublish: false, currentTab: 1 })
      wx.showToast({ title: '发布成功', icon: 'success' })
      this.reloadPosts()
    } catch (e) {
      wx.hideLoading()
      this.setData({ publishing: false })
    }
  },
})
