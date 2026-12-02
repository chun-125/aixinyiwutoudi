const api = require('../../../utils/api')
const { CLOTH_CATEGORIES, POINT_STATUS } = require('../../../utils/constants')

Page({
  data: {
    pointId: '',
    code: '',
    point: null,
    loading: true,
    error: '',
    canDeliver: false,
    statusLabel: '',
    statusColor: '',
    categories: [],
    totalItems: 0,
    estimatedPoints: 0,
    rules: { deliverBase: 10, deliverPerItem: 2, deliverMaxPerRecord: 60 },
    submitting: false,
  },

  onLoad(options = {}) {
    const pointId = options.pointId || ''
    const code = String(options.code || '').toUpperCase()

    this.setData({
      pointId,
      code,
      categories: CLOTH_CATEGORIES.map((c) => ({ value: c.value, label: c.label, count: 0 })),
    })

    this.loadRules()

    if (code) {
      this.verifyByCode(code)
    } else if (pointId) {
      this.loadPoint(pointId)
    } else {
      this.setData({ loading: false, error: '缺少点位信息，请从点位详情页进入' })
    }
  },

  // 读取积分规则（服务端配置，前端只用于展示预估）
  async loadRules() {
    try {
      const cfg = await api.call('system', 'publicConfig', { keys: ['points.rules'] }, { silent: true })
      if (cfg && cfg['points.rules']) {
        this.setData({ rules: { ...this.data.rules, ...cfg['points.rules'] } })
        this.recalc()
      }
    } catch (e) {
      // 读不到就用默认规则展示
    }
  },

  // 用投递码换点位
  async verifyByCode(code) {
    this.setData({ loading: true, error: '' })
    try {
      const p = await api.call('deliver', 'verifyCode', { code })
      this.applyPoint({
        _id: p.pointId,
        name: p.name,
        address: p.address,
        communityName: p.communityName,
        pointStatus: p.pointStatus,
      })
    } catch (e) {
      this.setData({ loading: false, error: e.message || '投递码校验失败' })
    }
  },

  // 直接从详情页带入
  async loadPoint(pointId) {
    this.setData({ loading: true, error: '' })
    try {
      const p = await api.call('point', 'detail', { pointId })
      this.applyPoint(p)
    } catch (e) {
      this.setData({ loading: false, error: e.message || '点位加载失败' })
    }
  },

  applyPoint(p) {
    const status = POINT_STATUS[p.pointStatus] || {}
    this.setData({
      pointId: p._id,
      point: p,
      loading: false,
      statusLabel: status.label || p.pointStatus,
      statusColor: status.color || '#999999',
      canDeliver: p.pointStatus === 'normal',
    })
  },

  // ========== 投递码 ==========
  onCodeInput(e) {
    const code = String(e.detail.value || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 8)
    this.setData({ code })
  },

  confirmCode() {
    const code = this.data.code.trim()
    if (!code) {
      wx.showToast({ title: '请输入投递码', icon: 'none' })
      return
    }
    this.verifyByCode(code)
  },

  // 扫普通二维码/条形码，取出其中的 6 位码
  scanCode() {
    wx.scanCode({
      onlyFromCamera: false,
      success: (res) => {
        const text = String(res.result || '')
        const matched = text.toUpperCase().match(/[A-Z0-9]{6,8}/g)
        const code = matched ? matched[matched.length - 1] : ''
        if (!code) {
          wx.showToast({ title: '没识别到投递码', icon: 'none' })
          return
        }
        this.setData({ code })
        this.verifyByCode(code)
      },
      fail: () => {},
    })
  },

  // ========== 衣物分类与件数 ==========
  changeCount(e) {
    const index = Number(e.currentTarget.dataset.index)
    const delta = Number(e.currentTarget.dataset.delta)
    const categories = this.data.categories.slice()
    const item = categories[index]
    if (!item) return

    const next = (item.count || 0) + delta
    if (next < 0) return
    if (next > 20) {
      wx.showToast({ title: '单类最多 20 件', icon: 'none' })
      return
    }
    item.count = next
    this.setData({ categories })
    this.recalc()
  },

  recalc() {
    const totalItems = this.data.categories.reduce((s, c) => s + (c.count || 0), 0)
    const { deliverBase, deliverPerItem, deliverMaxPerRecord } = this.data.rules
    const estimatedPoints = totalItems
      ? Math.min(deliverBase + deliverPerItem * totalItems, deliverMaxPerRecord)
      : 0
    this.setData({ totalItems, estimatedPoints })
  },

  // ========== 提交 ==========
  async submit() {
    if (this.data.submitting) return
    if (!this.data.pointId) {
      wx.showToast({ title: '请先确认投递点', icon: 'none' })
      return
    }
    if (!this.data.canDeliver) {
      wx.showToast({ title: '该点位当前不可投递', icon: 'none' })
      return
    }
    if (this.data.totalItems === 0) {
      wx.showToast({ title: '请至少选择一类衣物并填写件数', icon: 'none' })
      return
    }

    const items = this.data.categories
      .filter((c) => c.count > 0)
      .map((c) => ({ category: c.value, count: c.count }))

    this.setData({ submitting: true })
    try {
      const res = await api.call(
        'deliver',
        'submit',
        {
          pointId: this.data.pointId,
          code: this.data.code || undefined,
          items,
          clientRequestId: api.uuid(),
        },
        { loading: true, loadingText: '提交中...' }
      )

      wx.redirectTo({
        url:
          `/pages/community/success/success?recordNo=${res.recordNo}` +
          `&pointName=${encodeURIComponent((this.data.point && this.data.point.name) || '')}` +
          `&estimatedPoints=${res.estimatedPoints || 0}` +
          `&totalItems=${this.data.totalItems}`,
      })
    } catch (e) {
      // api 层已提示，这里恢复按钮
      this.setData({ submitting: false })
    }
  },

  retry() {
    if (this.data.code) this.verifyByCode(this.data.code)
    else if (this.data.pointId) this.loadPoint(this.data.pointId)
  },

  goBack() {
    wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/index/index' }) })
  },
})
