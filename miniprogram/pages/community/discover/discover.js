const api = require('../../../utils/api')
const { POINT_STATUS_OPTIONS } = require('../../../utils/constants')
const { uploadImages } = require('../../../utils/upload')

const MODES = [
  { value: 'new', label: '新增点位' },
  { value: 'correction', label: '信息纠错' },
  { value: 'status_report', label: '状态反馈' },
]

Page({
  data: {
    modes: MODES,
    mode: 'new',
    targetPointId: '',
    targetName: '',
    fromPoint: false,

    // 表单
    name: '',
    communityName: '',
    address: '',
    phone: '',
    openTimeText: '',
    latitude: null,
    longitude: null,
    locationName: '',
    description: '',
    reportStatus: '',
    pointStatusOptions: POINT_STATUS_OPTIONS.filter((s) => s.value !== 'closed'),

    photos: [],
    maxPhotos: 3,
    submitting: false,
    canSubmit: false,
  },

  onLoad(options = {}) {
    const mode = MODES.some((m) => m.value === options.mode) ? options.mode : 'new'
    const targetPointId = options.pointId || ''
    const fromPoint = !!targetPointId

    this.setData({
      mode: fromPoint && mode === 'new' ? 'correction' : mode,
      targetPointId,
      fromPoint,
      targetName: options.name ? decodeURIComponent(options.name) : '',
    })

    if (targetPointId && this.data.mode !== 'new') this.loadTarget()
    this.refreshCanSubmit()
  },

  // 带点位进来时，预填已有信息
  async loadTarget() {
    try {
      const p = await api.call('point', 'detail', { pointId: this.data.targetPointId }, { silent: true })
      this.setData({
        name: p.name || '',
        address: p.address || '',
        communityName: p.communityName || '',
        phone: p.contactPhone || '',
        openTimeText: (p.openTime && p.openTime.text) || '',
        latitude: p.latitude,
        longitude: p.longitude,
        reportStatus: p.pointStatus || '',
      })
      this.refreshCanSubmit()
    } catch (e) {
      wx.showToast({ title: '点位信息加载失败', icon: 'none' })
    }
  },

  switchMode(e) {
    const mode = e.currentTarget.dataset.value
    if (mode === 'new' && this.data.fromPoint) {
      wx.showToast({ title: '从点位进入只能纠错或反馈', icon: 'none' })
      return
    }
    this.setData({ mode })
    this.refreshCanSubmit()
  },

  // ========== 表单 ==========
  onInput(e) {
    const field = e.currentTarget.dataset.field
    this.setData({ [field]: e.detail.value })
    this.refreshCanSubmit()
  },

  chooseLocation() {
    wx.chooseLocation({
      success: (res) => {
        this.setData({
          latitude: res.latitude,
          longitude: res.longitude,
          address: res.address || this.data.address,
          locationName: res.name || '',
        })
        this.refreshCanSubmit()
        wx.showToast({ title: '位置已选', icon: 'success' })
      },
      fail: () => {},
    })
  },

  selectStatus(e) {
    this.setData({ reportStatus: e.currentTarget.dataset.value })
    this.refreshCanSubmit()
  },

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
        this.refreshCanSubmit()
      },
      fail: () => {},
    })
  },

  removePhoto(e) {
    const index = Number(e.currentTarget.dataset.index)
    const photos = this.data.photos.slice()
    photos.splice(index, 1)
    this.setData({ photos })
    this.refreshCanSubmit()
  },

  previewPhoto(e) {
    const index = Number(e.currentTarget.dataset.index)
    wx.previewImage({ current: this.data.photos[index], urls: this.data.photos })
  },

  refreshCanSubmit() {
    const d = this.data
    let ok = false

    if (d.mode === 'new') {
      ok = d.name.trim().length >= 2 && d.address.trim().length >= 5 && d.latitude !== null && d.photos.length >= 1
    } else if (d.mode === 'correction') {
      ok = !!d.targetPointId && d.name.trim().length >= 2 && d.address.trim().length >= 5
    } else {
      ok = !!d.targetPointId && !!d.reportStatus
    }

    this.setData({ canSubmit: ok })
  },

  // ========== 提交 ==========
  async submit() {
    if (this.data.submitting) return
    const d = this.data

    if (d.mode === 'new' && d.photos.length === 0) {
      wx.showToast({ title: '请至少上传 1 张现场照片', icon: 'none' })
      return
    }
    if (d.mode === 'status_report' && !d.reportStatus) {
      wx.showToast({ title: '请选择当前状态', icon: 'none' })
      return
    }

    let payload = {}
    if (d.mode === 'new') {
      payload = {
        name: d.name.trim(),
        address: d.address.trim(),
        communityName: d.communityName.trim(),
        contactPhone: d.phone.trim(),
        openTimeText: d.openTimeText.trim(),
        latitude: d.latitude,
        longitude: d.longitude,
      }
    } else if (d.mode === 'correction') {
      payload = {
        name: d.name.trim(),
        address: d.address.trim(),
        communityName: d.communityName.trim(),
        contactPhone: d.phone.trim(),
        openTimeText: d.openTimeText.trim(),
      }
    } else {
      payload = { pointStatus: d.reportStatus, note: d.description.trim() }
    }

    this.setData({ submitting: true })
    try {
      let fileIDs = []
      if (d.photos.length) {
        wx.showLoading({ title: '上传照片…', mask: true })
        this._uploading = true
        fileIDs = await uploadImages(d.photos, 'apply')
        wx.hideLoading()
        this._uploading = false
      }

      await api.call(
        'point',
        'createApply',
        {
          type: d.mode,
          targetPointId: d.targetPointId || undefined,
          payload,
          photos: fileIDs,
          description: d.mode === 'status_report' ? d.description.trim() : d.description.trim(),
        },
        { loading: true, loadingText: '提交审核...' }
      )

      this.setData({ submitting: false })
      wx.showToast({ title: '已提交，等待审核', icon: 'success', duration: 1500 })
      setTimeout(() => wx.navigateBack(), 1200)
    } catch (e) {
      if (this._uploading) {
        wx.hideLoading()
        this._uploading = false
      }
      this.setData({ submitting: false })
    }
  },

  goBack() {
    wx.navigateBack({ fail: () => wx.switchTab({ url: '/pages/community/index/index' }) })
  },
})
