const api = require('../../../utils/api')
const { POINT_STATUS } = require('../../../utils/constants')
const { formatTime } = require('../../../utils/format')

Page({
  data: {
    pointId: '',
    point: null,
    reviews: [],
    loading: true,
    error: '',
    statusLabel: '',
    statusColor: '',
    canDeliver: false,
  },

  onLoad(options = {}) {
    // 支持三种进入方式：分享/深链 (?id=)、小程序码 (?scene=)、列表跳转 (?id=)
    const id = options.id || this.decodeScene(options.scene)
    if (!id) {
      this.setData({ loading: false, error: '缺少点位信息' })
      return
    }
    this.setData({ pointId: id })
    this.loadDetail(id)
  },

  // 小程序码的 scene 是 encodeURIComponent 过的
  decodeScene(scene) {
    if (!scene) return ''
    try {
      return decodeURIComponent(scene)
    } catch (e) {
      return scene
    }
  },

  async loadDetail(id) {
    this.setData({ loading: true, error: '' })
    try {
      const p = await api.call('point', 'detail', { pointId: id })
      const status = POINT_STATUS[p.pointStatus] || {}
      this.setData({
        point: {
          ...p,
          openTimeText: (p.openTime && p.openTime.text) || '未标注开放时间',
          ratingText: p.ratingCount > 0 ? p.ratingAvg.toFixed(1) : '暂无评分',
        },
        reviews: (p.reviews || []).map((r) => ({
          ...r,
          timeText: formatTime(r.createdAt, false),
        })),
        statusLabel: status.label || p.pointStatus,
        statusColor: status.color || '#999999',
        canDeliver: p.pointStatus === 'normal',
      })
    } catch (e) {
      console.error('加载点位详情失败', e)
      this.setData({ error: e.message || '加载失败' })
    } finally {
      this.setData({ loading: false })
    }
  },

  // 一键导航
  navigateToPoint() {
    const p = this.data.point
    if (!p) return
    wx.openLocation({
      latitude: Number(p.latitude),
      longitude: Number(p.longitude),
      name: p.name || '投递点',
      address: p.address || '',
      scale: 18,
    })
  },

  // 我要投递
  goDeliver() {
    const p = this.data.point
    if (!p) return
    if (!this.data.canDeliver) {
      wx.showToast({ title: '该点位当前不可投递', icon: 'none' })
      return
    }
    wx.navigateTo({ url: `/pages/community/deliver/deliver?pointId=${p._id}&code=${p.code || ''}` })
  },

  // 信息纠错
  goCorrect() {
    const p = this.data.point
    if (!p) return
    wx.navigateTo({
      url: `/pages/community/discover/discover?pointId=${p._id}&mode=correction&name=${encodeURIComponent(p.name || '')}`,
    })
  },

  // 分享（带 id，别人点开能直接看到）
  onShareAppMessage() {
    const p = this.data.point
    return {
      title: p ? `【${p.name}】旧衣投递点` : '旧衣投递点',
      path: `/pages/community/detail/detail?id=${this.data.pointId}`,
    }
  },

  onShareTimeline() {
    return { title: '身边的旧衣投递点', query: `id=${this.data.pointId}` }
  },

  retry() {
    if (this.data.pointId) this.loadDetail(this.data.pointId)
  },

  goBack() {
    wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/index/index' }) })
  },
})
