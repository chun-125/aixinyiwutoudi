const api = require('../../../utils/api')
const { CLOTH_CATEGORIES, POINT_STATUS } = require('../../../utils/constants')
const { uploadImages } = require('../../../utils/upload')

const DEFAULT_RULES = {
  deliverBase: 10,
  deliverTiers: [
    { upTo: 3, per: 3 },
    { upTo: 10, per: 4 },
    { upTo: 999, per: 5 },
  ],
  deliverMaxPerRecord: 200,
  deliverDailyCap: 5,
}

// 把阶梯规则转成一句人话
function buildRulesText(rules) {
  const tiers = Array.isArray(rules.deliverTiers) ? rules.deliverTiers : DEFAULT_RULES.deliverTiers
  const parts = []
  let prev = 0
  for (const tier of tiers) {
    const from = prev + 1
    const to = Number(tier.upTo)
    const per = Number(tier.per)
    if (!isFinite(to) || !per) continue
    if (to >= 999) parts.push(`${from} 件以上 ${per} 分/件`)
    else parts.push(`${from}–${to} 件 ${per} 分/件`)
    prev = to
    if (to >= 999) break
  }
  return parts.join('，')
}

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
    isFirstToday: true,
    capped: false,
    photos: [],
    maxPhotos: 3,
    rules: DEFAULT_RULES,
    rulesText: buildRulesText(DEFAULT_RULES),
    submitting: false,
  },

  onLoad(options = {}) {
    try {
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
    } catch (e) {
      console.error('投递页初始化失败', e)
      this.setData({ loading: false, error: '页面初始化失败：' + ((e && e.message) || e) })
    }
  },

  onUnload() {
    if (this._estimateTimer) clearTimeout(this._estimateTimer)
  },

  // 读取积分规则（服务端配置，前端只用于展示）
  async loadRules() {
    try {
      const cfg = await api.call('system', 'publicConfig', { keys: ['points.rules'] }, { silent: true })
      const rules = { ...DEFAULT_RULES, ...((cfg && cfg['points.rules']) || {}) }
      if (!Array.isArray(rules.deliverTiers) || !rules.deliverTiers.length) {
        rules.deliverTiers = DEFAULT_RULES.deliverTiers
      }
      this.setData({ rules, rulesText: buildRulesText(rules) })
      this.recalc()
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

  // 从详情页带入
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
    this.setData({ totalItems })
    if (!totalItems) {
      this.setData({ estimatedPoints: 0 })
      return
    }
    if (this._estimateTimer) clearTimeout(this._estimateTimer)
    this._estimateTimer = setTimeout(() => this.fetchEstimate(), 250)
  },

  // 预估积分交给服务端算，保证和结算口径一致
  async fetchEstimate() {
    const items = this.data.categories
      .filter((c) => c.count > 0)
      .map((c) => ({ category: c.value, count: c.count }))
    try {
      const r = await api.call('deliver', 'estimate', { items }, { silent: true })
      this.setData({
        estimatedPoints: r.points || 0,
        isFirstToday: !!r.isFirstToday,
        capped: !!r.capped,
      })
    } catch (e) {
      this.setData({ estimatedPoints: 0 })
    }
  },

  // ========== 照片 ==========
  choosePhotos() {
    const remain = this.data.maxPhotos - this.data.photos.length
    if (remain <= 0) return
    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const paths = (res.tempFiles || []).map((f) => f.tempFilePath)
        this.setData({ photos: this.data.photos.concat(paths).slice(0, this.data.maxPhotos) })
      },
      fail: () => {},
    })
  },

  removePhoto(e) {
    const index = Number(e.currentTarget.dataset.index)
    const photos = this.data.photos.slice()
    photos.splice(index, 1)
    this.setData({ photos })
  },

  previewPhoto(e) {
    const index = Number(e.currentTarget.dataset.index)
    wx.previewImage({ current: this.data.photos[index], urls: this.data.photos })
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
    if (this.data.photos.length === 0) {
      wx.showToast({ title: '请上传至少 1 张衣物照片', icon: 'none' })
      return
    }

    const items = this.data.categories
      .filter((c) => c.count > 0)
      .map((c) => ({ category: c.value, count: c.count }))

    this.setData({ submitting: true })
    try {
      let fileIDs = []
      if (this.data.photos.length) {
        wx.showLoading({ title: '上传照片…', mask: true })
        this._uploading = true
        fileIDs = await uploadImages(this.data.photos, 'deliver')
        wx.hideLoading()
        this._uploading = false
      }

      if (!fileIDs.length) {
        wx.showToast({ title: '照片上传失败，请重试', icon: 'none' })
        this.setData({ submitting: false })
        return
      }

      const res = await api.call(
        'deliver',
        'submit',
        {
          pointId: this.data.pointId,
          code: this.data.code || undefined,
          items,
          photos: fileIDs,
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
      if (this._uploading) {
        wx.hideLoading()
        this._uploading = false
      }
      this.setData({ submitting: false })
      // 超时但服务端可能已建单：引导到"我的投递"确认
      if (e && e.code === 50401) {
        wx.showToast({ title: '网络较慢，请到“我的投递”查看', icon: 'none', duration: 2000 })
        setTimeout(() => wx.switchTab({ url: '/pages/me/me' }), 1200)
      }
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
