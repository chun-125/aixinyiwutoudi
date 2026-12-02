const api = require('../../utils/api')
const { TIME_SLOTS } = require('../../utils/constants')

const pad = (x) => String(x).padStart(2, '0')
const toYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

Page({
  data: {
    contactName: '',
    contactPhone: '',
    region: ['贵州省', '贵阳市', ''],
    address: '',
    location: null,
    expectDate: '',
    minDate: '',
    maxDate: '',
    slots: TIME_SLOTS,
    expectSlot: 'morning',
    clothesDesc: '',
    estimatedWeight: '',
    submitting: false,
    canSubmit: false,
  },

  onLoad() {
    const today = new Date()
    const max = new Date(today.getTime() + 7 * 24 * 3600 * 1000)
    this.setData({
      minDate: toYmd(today),
      maxDate: toYmd(max),
      expectDate: toYmd(today),
    })
    this.refreshCanSubmit()
  },

  // ========== 表单 ==========
  onNameInput(e) {
    this.setData({ contactName: e.detail.value })
    this.refreshCanSubmit()
  },

  onPhoneInput(e) {
    this.setData({ contactPhone: e.detail.value.replace(/\D/g, '').slice(0, 11) })
    this.refreshCanSubmit()
  },

  onRegionChange(e) {
    this.setData({ region: e.detail.value })
    this.refreshCanSubmit()
  },

  onAddressInput(e) {
    this.setData({ address: e.detail.value })
    this.refreshCanSubmit()
  },

  onDateChange(e) {
    this.setData({ expectDate: e.detail.value })
    this.refreshCanSubmit()
  },

  onSlotTap(e) {
    this.setData({ expectSlot: e.currentTarget.dataset.value })
  },

  onDescInput(e) {
    this.setData({ clothesDesc: e.detail.value })
  },

  onWeightInput(e) {
    this.setData({ estimatedWeight: e.detail.value.replace(/[^\d.]/g, '').slice(0, 5) })
  },

  // 选点：便于回收员导航
  chooseLocation() {
    wx.chooseLocation({
      success: (res) => {
        this.setData({
          location: { latitude: res.latitude, longitude: res.longitude },
          address: this.data.address || res.address || '',
        })
        this.refreshCanSubmit()
        wx.showToast({ title: '已定位取件地址', icon: 'success' })
      },
      fail: () => {},
    })
  },

  refreshCanSubmit() {
    const d = this.data
    const ok =
      d.contactName.trim().length > 0 &&
      /^1[3-9]\d{9}$/.test(d.contactPhone) &&
      d.region.length >= 2 &&
      d.address.trim().length >= 5 &&
      !!d.expectDate &&
      !!d.expectSlot
    this.setData({ canSubmit: ok })
  },

  // ========== 提交 ==========
  async submit() {
    if (this.data.submitting) return

    const d = this.data
    const name = d.contactName.trim()
    const address = d.address.trim()

    if (!name) return wx.showToast({ title: '请填写联系人姓名', icon: 'none' })
    if (!/^1[3-9]\d{9}$/.test(d.contactPhone)) {
      return wx.showToast({ title: '请输入正确的 11 位手机号', icon: 'none' })
    }
    if (d.region.length < 2) return wx.showToast({ title: '请选择所在地区', icon: 'none' })
    if (address.length < 5) return wx.showToast({ title: '请填写详细地址（至少 5 个字）', icon: 'none' })
    if (!d.expectDate) return wx.showToast({ title: '请选择上门日期', icon: 'none' })

    this.setData({ submitting: true })
    try {
      const payload = {
        contactName: name,
        contactPhone: d.contactPhone,
        region: d.region,
        address,
        expectDate: d.expectDate,
        expectSlot: d.expectSlot,
        clothesDesc: d.clothesDesc.trim(),
        estimatedWeight: Number(d.estimatedWeight) || 0,
        clientRequestId: api.uuid(),
      }
      if (d.location) {
        payload.latitude = d.location.latitude
        payload.longitude = d.location.longitude
      }

      const res = await api.call('pickup', 'create', payload, {
        loading: true,
        loadingText: '提交预约中...',
      })

      this.setData({ submitting: false })

      // 不依赖弹窗：先 toast，再跳转，失败则兜底 reLaunch
      wx.showToast({ title: '预约成功', icon: 'success', duration: 1200 })
      setTimeout(() => {
        wx.switchTab({
          url: '/pages/me/me',
          fail: (err) => {
            console.error('[pickup] switchTab 失败', err)
            wx.reLaunch({ url: '/pages/me/me' })
          },
        })
      }, 900)
    } catch (e) {
      this.setData({ submitting: false })
      // 超时但服务端可能已建单：同样跳到"我的预约"，让用户自己确认
      if (e && e.code === 50401) {
        wx.showToast({ title: '网络较慢，请到“我的预约”查看', icon: 'none', duration: 2000 })
        setTimeout(() => wx.switchTab({ url: '/pages/me/me' }), 1200)
      }
    }
  },
})
