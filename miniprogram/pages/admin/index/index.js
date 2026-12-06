const api = require('../../../utils/api')
const { formatTime } = require('../../../utils/format')
const { DELIVER_STATUS, ORDER_STATUS, CATEGORY_LABEL } = require('../../../utils/constants')

const TABS = [
  { key: 'apply', label: '待审核点位' },
  { key: 'deliver', label: '待核验投递' },
  { key: 'order', label: '上门订单' },
  { key: 'content', label: '内容管理' },
]

const APPLY_TYPE_LABEL = { new: '新点位', correction: '信息纠错', status_report: '状态反馈' }

Page({
  data: {
    tabs: TABS,
    currentTab: 0,
    role: '',
    authorized: false,
    stats: null,
    applies: [],
    delivers: [],
    orders: [],
    posts: [],
    loading: false,
    counts: { apply: 0, deliver: 0, order: 0, content: 0 },
  },

  async onLoad() {
    // 进入即校验角色，无权限直接返回
    try {
      const res = await api.call('admin', 'ping', {}, { silent: true })
      this.setData({ authorized: true, role: res.role })
    } catch (e) {
      this.setData({ authorized: false })
      wx.showModal({
        title: '无访问权限',
        content: '只有管理员账号可以进入管理后台。',
        showCancel: false,
        success: () => wx.navigateBack(),
      })
      return
    }
    this.loadStats()
    this.loadCurrent()
  },

  onPullDownRefresh() {
    Promise.all([this.loadStats(), this.loadCurrent()]).then(() => wx.stopPullDownRefresh())
  },

  async loadStats() {
    try {
      const stats = await api.call('admin', 'stats', {}, { silent: true })
      this.setData({ stats })
    } catch (e) {
      // 统计数据失败不阻塞
    }
  },

  currentKey() {
    return TABS[this.data.currentTab].key
  },

  switchTab(e) {
    const index = Number(e.currentTarget.dataset.index)
    if (index === this.data.currentTab) return
    this.setData({ currentTab: index })
    this.loadCurrent()
  },

  async loadCurrent() {
    const key = this.currentKey()
    this.setData({ loading: true })
    try {
      if (key === 'apply') {
        const res = await api.call('admin', 'pendingApplies', { pageSize: 20 }, { silent: true })
        const list = (res.list || []).map((a) => ({
          ...a,
          typeLabel: APPLY_TYPE_LABEL[a.type] || a.type,
          name: (a.payload && a.payload.name) || '未命名点位',
          address: (a.payload && a.payload.address) || '',
          communityName: (a.payload && a.payload.communityName) || '',
          timeText: formatTime(a.createdAt),
        }))
        this.setData({ applies: list, 'counts.apply': list.length })
      } else if (key === 'deliver') {
        const res = await api.call('admin', 'listDeliverRecords', { pageSize: 20 }, { silent: true })
        const list = (res.list || []).map((r) => ({
          ...r,
          timeText: formatTime(r.createdAt),
          itemsText: (r.items || [])
            .map((i) => `${CATEGORY_LABEL[i.category] || i.category}×${i.count}`)
            .join('、'),
        }))
        this.setData({ delivers: list, 'counts.deliver': list.length })
      } else if (key === 'order') {
        const res = await api.call('admin', 'listOrders', { pageSize: 20 }, { silent: true })
        const list = (res.list || []).map((o) => ({
          ...o,
          timeText: formatTime(o.createdAt),
          statusLabel: (ORDER_STATUS[o.status] || {}).label || o.status,
        }))
        this.setData({ orders: list, 'counts.order': list.length })
      } else {
        const res = await api.call('admin', 'listReportedPosts', { pageSize: 20 }, { silent: true })
        const list = (res.list || []).map((p) => ({
          ...p,
          timeText: formatTime(p.createdAt),
          statusLabel: p.status === 'hidden' ? '已下架' : p.status === 'pending' ? '待复核' : '正常',
        }))
        this.setData({ posts: list, 'counts.content': list.length })
      }
    } catch (e) {
      // api 层已提示
    } finally {
      this.setData({ loading: false })
    }
  },

  // ========== 点位审核 ==========
  approveApply(e) {
    const id = e.currentTarget.dataset.id
    const name = e.currentTarget.dataset.name || '该点位'
    wx.showModal({
      title: '审核通过',
      content: `确认通过「${name}」？通过后会立即出现在地图上。`,
      confirmText: '通过',
      success: async (r) => {
        if (!r.confirm) return
        try {
          await api.call('admin', 'auditApply', { applyId: id, approve: true }, { loading: true, loadingText: '处理中...' })
          wx.showToast({ title: '已通过', icon: 'success' })
          this.loadCurrent()
          this.loadStats()
        } catch (err) {}
      },
    })
  },

  rejectApply(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '驳回原因',
      editable: true,
      placeholderText: '请填写驳回原因，会展示给提交者',
      confirmText: '驳回',
      success: async (r) => {
        if (!r.confirm) return
        const comment = String(r.content || '').trim()
        if (!comment) {
          wx.showToast({ title: '驳回必须填写原因', icon: 'none' })
          return
        }
        try {
          await api.call('admin', 'auditApply', { applyId: id, approve: false, comment }, { loading: true, loadingText: '处理中...' })
          wx.showToast({ title: '已驳回', icon: 'success' })
          this.loadCurrent()
          this.loadStats()
        } catch (err) {}
      },
    })
  },

  // ========== 投递核验 ==========
  verifyDeliver(e) {
    const recordNo = e.currentTarget.dataset.no
    const totalItems = Number(e.currentTarget.dataset.items) || 1
    wx.showModal({
      title: '核验回收',
      editable: true,
      content: String(totalItems),
      placeholderText: '实际收到件数',
      confirmText: '确认发分',
      success: async (r) => {
        if (!r.confirm) return
        const verifiedTotal = Number(String(r.content || '').trim())
        if (!Number.isInteger(verifiedTotal) || verifiedTotal <= 0 || verifiedTotal > 50) {
          wx.showToast({ title: '件数需为 1-50 的整数', icon: 'none' })
          return
        }
        try {
          const res = await api.call(
            'admin',
            'verifyDeliver',
            { recordNo, approve: true, verifiedTotal },
            { loading: true, loadingText: '发放积分中...' }
          )
          wx.showToast({
            title: res.capped ? '已核验（今日达上限，未发分）' : `已核验，发放 ${res.points} 分`,
            icon: 'none',
            duration: 2000,
          })
          this.loadCurrent()
          this.loadStats()
        } catch (err) {}
      },
    })
  },

  rejectDeliver(e) {
    const recordNo = e.currentTarget.dataset.no
    wx.showModal({
      title: '判为无效',
      editable: true,
      placeholderText: '例如：未收到衣物 / 照片与实际不符',
      confirmText: '确认判无效',
      success: async (r) => {
        if (!r.confirm) return
        const note = String(r.content || '').trim()
        if (!note) {
          wx.showToast({ title: '请填写判无效原因', icon: 'none' })
          return
        }
        try {
          await api.call('admin', 'verifyDeliver', { recordNo, approve: false, note }, { loading: true, loadingText: '处理中...' })
          wx.showToast({ title: '已判无效', icon: 'success' })
          this.loadCurrent()
        } catch (err) {}
      },
    })
  },

  // ========== 上门订单 ==========
  completeOrder(e) {
    const orderNo = e.currentTarget.dataset.no
    wx.showModal({
      title: '完成回收',
      editable: true,
      placeholderText: '实际重量（公斤），例如 5.5',
      confirmText: '完成并发分',
      success: async (r) => {
        if (!r.confirm) return
        const kg = Number(String(r.content || '').trim())
        if (!isFinite(kg) || kg <= 0 || kg > 500) {
          wx.showToast({ title: '请输入 0-500 之间的重量', icon: 'none' })
          return
        }
        try {
          const res = await api.call(
            'admin',
            'completeOrder',
            { orderNo, actualWeightKg: kg },
            { loading: true, loadingText: '处理中...' }
          )
          wx.showToast({ title: `已完成，发放 ${res.points} 分`, icon: 'none', duration: 2000 })
          this.loadCurrent()
          this.loadStats()
        } catch (err) {}
      },
    })
  },

  // ========== 内容管理 ==========
  hidePost(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '下架帖子',
      editable: true,
      placeholderText: '下架原因（会记录在案）',
      confirmText: '下架',
      success: async (r) => {
        if (!r.confirm) return
        const reason = String(r.content || '').trim()
        if (!reason) {
          wx.showToast({ title: '请填写下架原因', icon: 'none' })
          return
        }
        try {
          await api.call('admin', 'hidePost', { postId: id, reason }, { loading: true, loadingText: '处理中...' })
          wx.showToast({ title: '已下架', icon: 'success' })
          this.loadCurrent()
        } catch (err) {}
      },
    })
  },

  restorePost(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '恢复展示',
      content: '恢复后该帖子会重新出现在社区，并把举报计数清零。',
      success: async (r) => {
        if (!r.confirm) return
        try {
          await api.call('admin', 'restorePost', { postId: id }, { loading: true, loadingText: '处理中...' })
          wx.showToast({ title: '已恢复', icon: 'success' })
          this.loadCurrent()
        } catch (err) {}
      },
    })
  },

  previewPhoto(e) {
    const urls = e.currentTarget.dataset.urls || []
    const current = e.currentTarget.dataset.url
    if (urls.length) wx.previewImage({ current, urls })
  },
})
