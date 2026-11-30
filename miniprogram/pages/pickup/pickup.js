Page({
  data: {
    phone: '',
    address: '',
    date: '',
    description: '',
    canSubmit: false
  },

  // 输入绑定
  onPhoneInput(e) {
    this.setData({ phone: e.detail.value })
    this.checkCanSubmit()
  },

  onAddressInput(e) {
    this.setData({ address: e.detail.value })
    this.checkCanSubmit()
  },

  onDateChange(e) {
    this.setData({ date: e.detail.value })
    this.checkCanSubmit()
  },

  onDescInput(e) {
    this.setData({ description: e.detail.value })
  },

  // 注意：如果你有 onRemarksInput，可以保留；没有就删掉或加上这个空方法
  onRemarksInput(e) {
    // 如果你暂时没有使用 remarks，可以留空
  },

  checkCanSubmit() {
    const canSubmit = 
      this.data.phone.length === 11 && 
      this.data.address.length > 5 && 
      this.data.date !== '';

    this.setData({ canSubmit: canSubmit })
  },

  // 提交预约
  submitPickup() {
    if (!this.data.phone || !this.data.address || !this.data.date) {
      wx.showToast({ 
        title: '请填写手机号、地址和预约时间', 
        icon: 'none' 
      })
      return
    }

    if (!/^1\d{10}$/.test(this.data.phone)) {
      wx.showToast({ title: '请输入正确的11位手机号', icon: 'none' })
      return
    }

    wx.showLoading({ title: '提交预约中...' })

    const db = wx.cloud.database()
    const app = getApp()

    db.collection('pickup_orders').add({
      data: {
        // 不要手动写 _openid，微信会自动添加
        phone: this.data.phone,
        address: this.data.address,
        pickupTime: this.data.date,
        clothesDesc: this.data.description || '',
        status: '待取件',
        createTime: db.serverDate()
      },
      success: (res) => {
        wx.hideLoading()
        wx.showToast({
          title: '预约成功！我们会尽快联系您',
          icon: 'success',
          duration: 2000
        })

        setTimeout(() => {
          wx.navigateBack({ delta: 1 })
        }, 1500)
      },
      fail: (err) => {
        wx.hideLoading()
        console.error('预约失败', err)
        wx.showToast({
          title: '提交失败，请重试',
          icon: 'none'
        })
      }
    })
  }
})