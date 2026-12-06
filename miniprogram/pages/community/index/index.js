const api = require('../../../utils/api')
const { formatTime } = require('../../../utils/format')
const { uploadImages } = require('../../../utils/upload')

const TOPICS = ['环保心得', '投递攻略', '旧衣改造', '求助问答']

function toCard(p) {
  return Object.assign({}, p, {
    timeText: formatTime(p.createdAt),
    firstImage: (p.images && p.images[0]) || '',
    moreCount: Math.max(0, (p.images || []).length - 1),
  })
}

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
    task.then(function () {
      wx.stopPullDownRefresh()
    })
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

  loadPosts() {
    const self = this
    if (this.data.loading || !this.data.hasMore) return Promise.resolve()

    this.setData({ loading: true })
    return api
      .call(
        'community',
        'feed',
        { page: this.data.page, pageSize: 10, topic: this.data.topic || undefined },
        { silent: true }
      )
      .then(function (res) {
        const incoming = (res.list || []).map(toCard)
        const list = self.data.page === 0 ? incoming : self.data.posts.concat(incoming)
        self.setData({
          posts: list,
          page: self.data.page + 1,
          hasMore: !!res.hasMore,
          loading: false,
        })
      })
      .catch(function (err) {
        console.error('加载帖子失败', err)
        self.setData({ loading: false })
      })
  },

  filterTopic(e) {
    const topic = e.currentTarget.dataset.topic
    this.setData({ topic: this.data.topic === topic ? '' : topic })
    this.reloadPosts()
  },

  // 点赞 / 取消（整数组回写，避免动态 key 触发编译辅助函数）
  toggleLike(e) {
    const self = this
    const id = e.currentTarget.dataset.id
    const index = Number(e.currentTarget.dataset.index)
    const post = this.data.posts[index]
    if (!post) return

    const wasLiked = !!post.liked
    const nextLiked = !wasLiked

    function apply(liked, count) {
      const list = self.data.posts.slice()
      list[index] = Object.assign({}, list[index], { liked: liked, likeCount: count })
      self.setData({ posts: list })
    }

    apply(nextLiked, Math.max(0, (post.likeCount || 0) + (nextLiked ? 1 : -1)))

    api
      .call('community', nextLiked ? 'like' : 'unlike', { postId: id }, { silent: true })
      .catch(function () {
        apply(wasLiked, post.likeCount || 0)
        wx.showToast({ title: '操作失败，请重试', icon: 'none' })
      })
  },

  goDetail(e) {
    const id = e.currentTarget.dataset.id
    if (id) wx.navigateTo({ url: '/pages/community/postDetail/postDetail?id=' + id })
  },

  previewImage(e) {
    const urls = e.currentTarget.dataset.urls
    const url = e.currentTarget.dataset.url
    if (urls && urls.length) wx.previewImage({ current: url, urls: urls })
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
    this.setData({ content: content, canPublish: content.trim().length >= 5 })
  },

  selectTopic(e) {
    const topic = e.currentTarget.dataset.topic
    this.setData({ topic: this.data.topic === topic ? '' : topic })
  },

  chooseImages() {
    const self = this
    const remain = this.data.maxImages - this.data.images.length
    if (remain <= 0) return
    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: function (res) {
        const paths = (res.tempFiles || []).map(function (f) {
          return f.tempFilePath
        })
        self.setData({ images: self.data.images.concat(paths).slice(0, self.data.maxImages) })
      },
      fail: function () {},
    })
  },

  removeImage(e) {
    const index = Number(e.currentTarget.dataset.index)
    const images = this.data.images.slice()
    images.splice(index, 1)
    this.setData({ images: images })
  },

  previewLocal(e) {
    const index = Number(e.currentTarget.dataset.index)
    wx.previewImage({ current: this.data.images[index], urls: this.data.images })
  },

  publish() {
    const self = this
    if (this.data.publishing) return
    const content = this.data.content.trim()
    if (content.length < 5) {
      wx.showToast({ title: '至少写 5 个字', icon: 'none' })
      return
    }

    this.setData({ publishing: true })
    let imageIDs = []

    const uploadStep = this.data.images.length
      ? new Promise(function (resolve) {
          wx.showLoading({ title: '上传图片…', mask: true })
          uploadImages(self.data.images, 'post').then(function (ids) {
            wx.hideLoading()
            resolve(ids)
          })
        })
      : Promise.resolve([])

    uploadStep
      .then(function (ids) {
        imageIDs = ids || []
        return api.call(
          'community',
          'createPost',
          { content: content, images: imageIDs, topic: self.data.topic },
          { loading: true, loadingText: '发布中...' }
        )
      })
      .then(function () {
        self.setData({ publishing: false, content: '', images: [], topic: '', canPublish: false, currentTab: 1 })
        wx.showToast({ title: '发布成功', icon: 'success' })
        self.reloadPosts()
      })
      .catch(function (err) {
        console.error('发布失败', err)
        self.setData({ publishing: false })
      })
  },
})
