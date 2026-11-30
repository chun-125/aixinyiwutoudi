const app = getApp()

Page({
  data: {
    userInfo: {},
    openidSuffix: '',
    totalPoints: 0,
    deliverCount: 0,
    records: [],               // 我的投递记录
    currentRecordTab: 0,       // 记录导航栏当前Tab：0=我的投递，1=我的预约，2=发现投递点
    isAuthorizing: false,
    pickupCount: 0,
    pickupRecords: [],
    applyCount: 0,
    applyRecords: [],
  },

  onShow() {
    this.setUserInfo()
    this.loadMyRecords()

    // 自动尝试从数据库加载已保存的用户信息
    if (!this.data.userInfo.nickName && app.globalData.openid) {
      this.loadUserFromDatabase()
    }
  },

  // 设置 openid 后缀
  setUserInfo() {
    const openid = app.globalData.openid || ''
    this.setData({
      openidSuffix: openid ? openid.slice(-8) : '未登录'
    })
  },

  // 从数据库加载已保存的用户信息（无需重复授权）
  async loadUserFromDatabase() {
    const openid = app.globalData.openid
    if (!openid) return

    try {
      const db = wx.cloud.database()
      const { data } = await db.collection('users')
        .where({ _openid: openid })
        .get()

      if (data.length > 0) {
        this.setData({
          userInfo: {
            nickName: data[0].nickName,
            avatarUrl: data[0].avatarUrl
          }
        })
        console.log('从数据库读取用户信息成功')
      }
    } catch (err) {
      console.error('读取用户信息失败', err)
    }
  },

  // 用户授权并保存到数据库
    // 用户授权（必须通过按钮点击触发）
    getUserProfile(e) {
      if (this.data.isAuthorizing) return;
      this.setData({ isAuthorizing: true });
  
      // e.detail.userInfo 是从按钮返回的用户信息
      if (e.detail.userInfo) {
        const userInfo = e.detail.userInfo;
  
        this.setData({
          userInfo: {
            nickName: userInfo.nickName,
            avatarUrl: userInfo.avatarUrl
          }
        });
  
        wx.showToast({ title: '授权成功', icon: 'success' });
  
        // 保存到数据库
        this.saveOrUpdateUser(userInfo);
      } else {
        wx.showToast({ title: '授权取消', icon: 'none' });
      }
  
      this.setData({ isAuthorizing: false });
    },

  // 保存或更新用户信息到云数据库（修正版）
  async saveOrUpdateUser(userInfo) {
    const openid = app.globalData.openid;
    if (!openid) {
      console.error('openid 不存在，无法保存用户信息');
      return;
    }

    const db = wx.cloud.database();

    try {
      // 先查询是否已存在该用户（使用 _openid 自动匹配）
      const { data } = await db.collection('user')
        .where({ _openid: openid })
        .get();

      if (data.length > 0) {
        // 已存在 → 更新（不要手动写 _openid）
        await db.collection('user').doc(data[0]._id).update({
          data: {
            nickName: userInfo.nickName,
            avatarUrl: userInfo.avatarUrl,
            lastLoginTime: db.serverDate()
          }
        });
        console.log('用户信息已更新');
      } else {
        // 不存在 → 新增（不要手动写 _openid）
        await db.collection('user').add({
          data: {
            nickName: userInfo.nickName,
            avatarUrl: userInfo.avatarUrl,
            points: 0,
            deliverCount: 0,
            createTime: db.serverDate(),
            lastLoginTime: db.serverDate()
          }
        });
        console.log('新用户已保存到数据库');
      }
    } catch (err) {
      console.error('保存用户信息失败', err);
      wx.showToast({ title: '保存用户信息失败', icon: 'none' });
    }
  },

  // 加载我的投递记录
  async loadMyRecords() {
    try {
      const db = wx.cloud.database()
      const openid = app.globalData.openid || ''

      const res = await db.collection('deliver_records')
        .where(openid ? { _openid: openid } : {})
        .orderBy('createTime', 'desc')
        .get()

      let totalPoints = 0
      const records = res.data.map(item => {
        totalPoints += (item.points || 0)
        const time = item.deliverTime || item.createTime
        return {
          ...item,
          deliverTime: time ? new Date(time).toLocaleString('zh-CN', { 
            month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' 
          }) : '未知时间'
        }
      })

      this.setData({
        records,
        deliverCount: res.data.length,
        totalPoints
      })
    } catch (e) {
      console.error('加载记录失败', e)
    }
  },

  // 加载我的预约记录
  async loadMyPickupRecords() {
    try {
      const db = wx.cloud.database()
      const openid = app.globalData.openid || ''
      const res = await db.collection('pickup_orders')
        .where(openid ? { _openid: openid } : {})
        .orderBy('createTime', 'desc')
        .get()

      this.setData({
        pickupRecords: res.data,
        pickupCount: res.data.length
      })
    } catch (e) {
      console.error('加载预约记录失败', e)
    }
  },

  // 加载我上传的发现投递点
  async loadMyApplyRecords() {
    wx.showLoading({ title: '刷新审核状态...' })

    try {
      const db = wx.cloud.database()
      const openid = app.globalData.openid || ''

      const res = await db.collection('point_apply')
        .where(openid ? { _openid: openid } : {})
        .orderBy('createTime', 'desc')
        .get()

      this.setData({
        applyRecords: res.data,
        applyCount: res.data.length
      })

      wx.showToast({
        title: '已刷新，共 ' + res.data.length + ' 条',
        icon: 'none',
        duration: 1500
      })
    } catch (e) {
      console.error('加载上传点位失败', e)
      wx.showToast({ title: '刷新失败', icon: 'none' })
    } finally {
      wx.hideLoading()
    }
  },

  // 切换记录导航栏
  switchRecordTab(e) {
    const index = parseInt(e.currentTarget.dataset.index)
    this.setData({ currentRecordTab: index })

    if (index === 0) {
      this.loadMyRecords()
    } else if (index === 1) {
      this.loadMyPickupRecords()
    } else if (index === 2) {
      this.loadMyApplyRecords()
    }
  },

  // 查看全部投递记录
  goToAllRecords() {
    wx.navigateTo({
      url: '/pages/me/allRecords/allRecords'
    })
  },

  // 显示管理员登录弹窗
  showAdminLogin() {
    wx.showModal({
      title: '管理员登录',
      content: '请输入管理员账号',
      editable: true,
      placeholderText: '管理员账号',
      confirmText: '下一步',
      success: (res) => {
        if (res.confirm && res.content) {
          const username = res.content.trim()
          if (!username) {
            wx.showToast({ title: '账号不能为空', icon: 'none' })
            return
          }
          this.verifyAdminPassword(username)
        }
      }
    })
  },

  // 验证管理员密码
  async verifyAdminPassword(username) {
    wx.showLoading({ title: '查询中...' })

    try {
      const db = wx.cloud.database()

      const res2 = await db.collection('admin_users')
        .where({ username: username })
        .get()

      if (res2.data.length === 0) {
        wx.showModal({
          title: '登录失败',
          content: `账号 "${username}" 不存在`,
          showCancel: false
        })
        return
      }

      const admin = res2.data[0]

      wx.showModal({
        title: '请输入密码',
        editable: true,
        placeholderText: '密码',
        success: (res) => {
          if (res.confirm && res.content && res.content.trim() === admin.password) {
            wx.showToast({ title: '登录成功！', icon: 'success' })
            setTimeout(() => {
              wx.navigateTo({ url: '/pages/admin/index/index' })
            }, 800)
          } else {
            wx.showToast({ title: '密码错误', icon: 'none' })
          }
        }
      })

    } catch (err) {
      console.error('查询失败', err)
      wx.showToast({ title: '数据库查询失败', icon: 'none' })
    } finally {
      wx.hideLoading()
    }
  },
})