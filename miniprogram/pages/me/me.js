const api = require('../../utils/api')
const { formatTime } = require('../../utils/format')
const { DELIVER_STATUS, ORDER_STATUS, AUDIT_STATUS, CATEGORY_LABEL } = require('../../utils/constants')
const { uploadImages } = require('../../utils/upload')

const app = getApp()

const TABS = [
  { key: 'deliver', label: '我的投递' },
  { key: 'pickup', label: '我的预约' },
  { key: 'apply', label: '我上传的点位' },
]

/**
 * 从 input / blur 的 detail 里取出昵称字符串
 * 兼容两种回传：detail.value 为字符串，或为 { value | nickName } 对象
 */
function pickNickName(detail) {
  if (!detail) return ''
  let value = detail.value
  if (value && typeof value === 'object') {
    value = value.nickName || value.value || value.text || ''
  }
  if (!value && detail.nickName) value = detail.nickName
  return typeof value === 'string' ? value : ''
}

Page({
  data: {
    tabs: TABS,
    currentTab: 0,
    user: null,
    role: 'user',
    isAdmin: false,
    stats: { points: 0, pointsThisMonth: 0, pendingPoints: 0, deliverCount: 0, pickupCount: 0 },
    lists: { deliver: [], pickup: [], apply: [] },
    pages: { deliver: 0, pickup: 0, apply: 0 },
    hasMore: { deliver: true, pickup: true, apply: true },
    hasMoreNow: false,
    loading: false,
    // 头像昵称：true = 使用微信官方能力（chooseAvatar / type=nickname）
    // 若基础库不兼容可置为 false，自动退回"相册选图 + 弹窗改名"
    useOfficialAvatar: true,
    editing: false,
    nickInput: '',
  },

  onShow() {
    this.init()
  },

  async init() {
    this.setData({ loading: true })
    try {
      const user = await app.ready()
      if (!user) {
        this.setData({ loading: false })
        return
      }
      this.setData({
        user,
        role: user.role,
        isAdmin: user.role === 'operator' || user.role === 'recycler',
        nickInput: user.nickName || '',
      })
      await this.loadStats()
      await this.reloadTab()
    } catch (e) {
      console.error('个人中心加载失败', e)
    } finally {
      this.setData({ loading: false })
    }
  },

  async loadStats() {
    try {
      const stats = await api.call('user', 'getStats', {}, { silent: true })
      this.setData({ stats })
    } catch (e) {
      // 统计失败不阻塞页面
    }
  },

  // ========== Tab ==========
  switchTab(e) {
    const index = Number(e.currentTarget.dataset.index)
    if (index === this.data.currentTab) return
    this.setData({ currentTab: index })
    this.reloadTab()
  },

  currentKey() {
    return TABS[this.data.currentTab].key
  },

  reloadTab() {
    const key = this.currentKey()
    this.setData({
      [`pages.${key}`]: 0,
      [`hasMore.${key}`]: true,
      [`lists.${key}`]: [],
      hasMoreNow: true,
    })
    return this.loadMore(true)
  },

  async loadMore(reset = false) {
    const key = this.currentKey()
    if (!this.data.hasMore[key] && !reset) return

    const page = reset ? 0 : this.data.pages[key]
    try {
      let list = []
      let hasMore = false

      if (key === 'deliver') {
        const res = await api.call('deliver', 'list', { page, pageSize: 10 }, { silent: true })
        list = (res.list || []).map((r) => ({
          ...r,
          timeText: formatTime(r.createdAt),
          statusLabel: (DELIVER_STATUS[r.status] || {}).label || r.status,
          itemsText: (r.items || [])
            .map((i) => `${CATEGORY_LABEL[i.category] || i.category}×${i.count}`)
            .join('、'),
        }))
        hasMore = res.hasMore
      } else if (key === 'pickup') {
        const res = await api.call('pickup', 'list', { page, pageSize: 10 }, { silent: true })
        list = (res.list || []).map((o) => ({
          ...o,
          timeText: formatTime(o.createdAt),
          statusLabel: (ORDER_STATUS[o.status] || {}).label || o.status,
        }))
        hasMore = res.hasMore
      } else {
        const res = await api.call('point', 'myApplies', { page, pageSize: 10 }, { silent: true })
        list = (res.list || []).map((a) => ({
          ...a,
          timeText: formatTime(a.createdAt),
          statusLabel: (AUDIT_STATUS[a.status] || {}).label || a.status,
        }))
        hasMore = res.hasMore
      }

      this.setData({
        [`lists.${key}`]: reset ? list : this.data.lists[key].concat(list),
        [`pages.${key}`]: page + 1,
        [`hasMore.${key}`]: !!hasMore,
        hasMoreNow: !!hasMore,
      })
    } catch (e) {
      this.setData({ [`hasMore.${key}`]: false, hasMoreNow: false })
    }
  },

  onReachBottom() {
    this.loadMore()
  },

  loadMoreTap() {
    this.loadMore()
  },

  // ========== 资料 ==========
  // 头像：用 chooseMedia 选图后上传（避开 chooseAvatar 组件在部分基础库的兼容问题）
  onTapAvatar() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: async (res) => {
        const path = res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath
        if (path) this.uploadAvatar(path)
      },
      fail: () => {},
    })
  },

  // 官方能力：chooseAvatar 直接给临时头像路径
  onChooseAvatar(e) {
    const path = e && e.detail && e.detail.avatarUrl
    if (path) this.uploadAvatar(path)
  },

  async uploadAvatar(path) {
    if (!path) return
    try {
      wx.showLoading({ title: '上传头像…', mask: true })
      const [fileID] = await uploadImages([path], 'avatar')
      wx.hideLoading()
      if (!fileID) throw new Error('上传失败')
      await api.call('user', 'updateProfile', { avatarUrl: fileID }, { silent: true })
      const user = { ...this.data.user, avatarUrl: fileID }
      this.setData({ user })
      app.globalData.user = { ...(app.globalData.user || {}), avatarUrl: fileID }
      wx.showToast({ title: '头像已更新', icon: 'success' })
    } catch (e) {
      wx.hideLoading()
      wx.showToast({ title: '头像更新失败', icon: 'none' })
    }
  },

  // 昵称：官方能力下用输入框，否则退回可编辑弹窗
  toggleEdit() {
    this.setData({
      editing: true,
      nickInput: (this.data.user && this.data.user.nickName) || '',
    })
  },

  cancelEdit() {
    this.setData({ editing: false })
  },

  onNickInput(e) {
    this.setData({ nickInput: pickNickName(e.detail) })
  },

  // type="nickname" 在部分基础库下，选微信昵称回传的是对象
  onNickBlur(e) {
    const value = pickNickName(e.detail)
    if (value) this.setData({ nickInput: value })
  },

  onEditNickname() {
    const current = (this.data.user && this.data.user.nickName) || ''
    wx.showModal({
      title: '修改昵称',
      editable: true,
      placeholderText: '20 字以内',
      content: current,
      success: (r) => {
        if (r.confirm) this.saveNickname(r.content)
      },
    })
  },

  async saveNickname(raw) {
    const nickName = String(raw === undefined ? this.data.nickInput : raw || '').trim()
    if (!nickName) {
      wx.showToast({ title: '昵称不能为空', icon: 'none' })
      return
    }
    if (nickName.length > 20) {
      wx.showToast({ title: '昵称不能超过 20 个字', icon: 'none' })
      return
    }
    try {
      await api.call('user', 'updateProfile', { nickName }, { loading: true, loadingText: '保存中...' })
      const user = { ...this.data.user, nickName }
      this.setData({ user, editing: false })
      app.globalData.user = { ...(app.globalData.user || {}), nickName }
      wx.showToast({ title: '已保存', icon: 'success' })
    } catch (e) {
      // api 层已提示
    }
  },

  // ========== 跳转 ==========
  goMap() {
    wx.navigateTo({ url: '/pages/community/map/map' })
  },

  goPickup() {
    wx.navigateTo({ url: '/pages/pickup/pickup' })
  },

  goAdmin() {
    wx.navigateTo({ url: '/pages/admin/index/index' })
  },

  goDetail(e) {
    const id = e.currentTarget.dataset.id
    if (id) wx.navigateTo({ url: `/pages/community/detail/detail?id=${id}` })
  },
})
