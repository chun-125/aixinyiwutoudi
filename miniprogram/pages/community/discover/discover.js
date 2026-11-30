Page({
  data: {
    name: '',
    address: '',
    phone: '',
    remark: '',
    latitude: null,
    longitude: null,
    locationName: '',
    canSubmit: false
  },

  // 选择位置
  chooseLocation() {
    wx.chooseLocation({
      success: (res) => {
        this.setData({
          latitude: res.latitude,
          longitude: res.longitude,
          address: res.address,        // 自动填充详细地址
          locationName: res.name || '已选择位置'
        })
        this.checkCanSubmit()
        wx.showToast({ title: '位置选择成功', icon: 'success' })
      },
      fail: (err) => {
        console.log('取消选择位置', err)
      }
    })
  },

  onNameInput(e) {
    this.setData({ name: e.detail.value })
    this.checkCanSubmit()
  },

  onAddressInput(e) {
    this.setData({ address: e.detail.value })
    this.checkCanSubmit()
  },

  onPhoneInput(e) {
    this.setData({ phone: e.detail.value })
  },

  onRemarkInput(e) {
    this.setData({ remark: e.detail.value })
  },

  checkCanSubmit() {
    const canSubmit = this.data.name.length > 1 && 
                     (this.data.address.length > 5 || this.data.latitude);
    this.setData({ canSubmit })
  },

  // 提交
  submitPoint() {
    if (!this.data.name || (!this.data.address && !this.data.latitude)) {
      wx.showToast({ title: '请填写点位名称和位置信息', icon: 'none' })
      return
    }

    wx.showLoading({ title: '提交审核中...' })

    const db = wx.cloud.database()

    db.collection('point_apply').add({
      data: {
        name: this.data.name,
        address: this.data.address,
        latitude: this.data.latitude,
        longitude: this.data.longitude,
        phone: this.data.phone,
        remark: this.data.remark,
        status: '待审核',
        createTime: db.serverDate()
      },
      success: () => {
        wx.hideLoading()
        wx.showToast({
          title: '提交成功！平台将尽快审核',
          icon: 'success',
          duration: 2000
        })
        setTimeout(() => wx.navigateBack(), 1500)
      },
      fail: (err) => {
        wx.hideLoading()
        wx.showToast({ title: '提交失败，请重试', icon: 'none' })
      }
    })
  }
})