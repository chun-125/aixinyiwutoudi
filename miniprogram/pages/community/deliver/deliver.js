Page({
  data: {
    point: {},
    deliverCode: '',
    categories: [
      { id: 1, name: "上衣", value: "上衣", checked: false },
      { id: 2, name: "裤子", value: "裤子", checked: false },
      { id: 3, name: "外套", value: "外套", checked: false },
      { id: 4, name: "其他", value: "其他", checked: false }
    ],
    canSubmit: true
  },

  onLoad(options) {
    // 接收从详情页传过来的点位数据
    const eventChannel = this.getOpenerEventChannel()
    eventChannel.on('acceptDataFromOpenerPage', (data) => {
      if (data.point) {
        this.setData({ point: data.point })
      }
    })
  },

  scanCode() {
    wx.scanCode({
      success: (res) => {
        this.setData({ deliverCode: res.result })
        wx.showToast({ title: '扫码成功', icon: 'success' })
      },
      fail: () => {
        wx.showToast({ title: '扫码取消或失败', icon: 'none' })
      }
    })
  },

  onCodeInput(e) {
    this.setData({ deliverCode: e.detail.value })
  },

  onCategoryChange(e) {
    // 简单处理，实际可记录选中的分类
    console.log('选中分类：', e.detail.value)
  },

  submitDeliver() {
    if (!this.data.point || !this.data.point._id) {
      wx.showToast({ title: '点位信息错误', icon: 'none' })
      return
    }

    wx.showLoading({ title: '提交投递记录...' })

    const db = wx.cloud.database()
    const now = new Date()

    db.collection('deliver_records').add({
      data: {
        pointId: this.data.point._id,
        pointName: this.data.point.name,
        address: this.data.point.address,
        userId: '',                    // 后面会改成真实 openid
        deliverTime: db.serverDate(),  // 使用服务器时间
        categories: this.data.categories.filter(c => c.checked).map(c => c.name),
        deliverCode: this.data.deliverCode || '手动投递',
        points: 10,                    // 每次投递奖励10积分
        status: '已投递',
        createTime: now
      },
      success: (res) => {
        wx.hideLoading()

        const successData = {
          pointName: this.data.point ? this.data.point.name : '未知投递点',
          deliverTime: new Date().toLocaleString('zh-CN'),
          points: 10
        }

        wx.navigateTo({
          url: '/pages/community/success/success',
          success: (res2) => {
            // 通过 eventChannel 传递数据
            res2.eventChannel.emit('acceptSuccessData', successData)
          },
          fail: (err) => {
            console.error('跳转失败', err)
            wx.showToast({ title: '跳转失败，请重试', icon: 'none' })
            
            // 失败时回退到首页
            setTimeout(() => {
              wx.reLaunch({ url: '/pages/index/index' })
            }, 1500)
          }
        })
      },
      fail: (err) => {
        wx.hideLoading()
        console.error('保存失败', err)
        wx.showToast({ title: '提交失败，请重试', icon: 'none' })
      }
    })
  },
})