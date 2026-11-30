Page({
  data: {
    currentTab: 0,
    pickupList: [],
    pointApplyList: []
  },

  onShow() {
    this.loadPickupOrders()
    this.loadPointApply()
  },

  switchTab(e) {
    this.setData({ currentTab: parseInt(e.currentTarget.dataset.index) })
  },

  // 加载上门取件预约
  async loadPickupOrders() {
    const db = wx.cloud.database()
    const res = await db.collection('pickup_orders')
      .orderBy('createTime', 'desc')
      .get()
    this.setData({ pickupList: res.data })
  },

  // 加载待审核投递点
  async loadPointApply() {
    const db = wx.cloud.database()
    const res = await db.collection('point_apply')
      .where({ status: '待审核' })
      .orderBy('createTime', 'desc')
      .get()
    this.setData({ pointApplyList: res.data })
  },

  // 审核通过 - 关键功能
    // 审核通过 - 完善版
    approvePoint(e) {
      const id = e.currentTarget.dataset.id
      wx.showModal({
        title: '确认审核通过',
        content: '通过后该投递点将显示在地图中，确定吗？',
        success: async (res) => {
          if (res.confirm) {
            wx.showLoading({ title: '处理中...' })
  
            const db = wx.cloud.database()
  
            // 1. 获取当前待审核记录
            const applyRes = await db.collection('point_apply').doc(id).get()
            const applyData = applyRes.data
  
            // 2. 添加到 delivery_points 集合（关键：补充经纬度）
            await db.collection('delivery_points').add({
              data: {
                name: applyData.name,
                address: applyData.address,
                // === 重要：如果用户上传时没有经纬度，这里用默认上海坐标或提示补充 ===
                latitude: applyData.latitude || 31.23,     // 默认值（可改为你测试城市的坐标）
                longitude: applyData.longitude || 121.48,
                status: '正常',
                capacity: 100,
                auditStatus: '通过',
                openTime: '8:00-22:00',
                createTime: db.serverDate()
              }
            })
  
            // 3. 更新 point_apply 状态
            await db.collection('point_apply').doc(id).update({
              data: { 
                status: '通过',
                auditTime: db.serverDate()
              }
            })
  
            wx.hideLoading()
            wx.showToast({ 
              title: '审核通过！已加入地图', 
              icon: 'success' 
            })
  
            // 刷新列表
            this.loadPointApply()
          }
        }
      })
    },

  // 审核驳回
  rejectPoint(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '确认驳回',
      content: '确定要驳回该投递点吗？',
      success: (res) => {
        if (res.confirm) {
          const db = wx.cloud.database()
          db.collection('point_apply').doc(id).update({
            data: { 
              status: '已驳回',
              auditTime: db.serverDate()
            }
          }).then(() => {
            wx.showToast({ title: '已驳回', icon: 'success' })
            this.loadPointApply()
          })
        }
      }
    })
  },
    // ========== 新增：标记上门取件为已完成 ==========
    async markPickupComplete(e) {
      const id = e.currentTarget.dataset.id
      if (!id) return
  
      wx.showModal({
        title: '确认操作',
        content: '确定将此预约标记为【已完成】吗？\n\n用户端将同步显示“已完成”状态。',
        confirmText: '确认完成',
        confirmColor: '#07C160',
        success: async (res) => {
          if (res.confirm) {
            wx.showLoading({ title: '处理中...' })
  
            try {
              const db = wx.cloud.database()
  
              await db.collection('pickup_orders').doc(id).update({
                data: {
                  status: '已完成',
                  completeTime: db.serverDate()
                }
              })
  
              wx.showToast({
                title: '已标记为已完成',
                icon: 'success'
              })
  
              // 刷新列表
              this.loadPickupOrders()
  
            } catch (err) {
              console.error('更新失败', err)
              wx.showToast({ title: '操作失败，请重试', icon: 'none' })
            } finally {
              wx.hideLoading()
            }
          }
        }
      })
    },
})