const api = require('./utils/api')

App({
  globalData: {
    openid: null,
    user: null,
    role: 'user',
  },

  onLaunch() {
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力')
      return
    }

    wx.cloud.init({
      env: 'cloud1-0gjs36z49a1ec9c4',
      traceUser: true,
    })

    // 登录（首次进入会自动建用户 + 初始化数据库）
    this.login()
  },

  login() {
    if (this._loginPromise) return this._loginPromise

    this._loginPromise = api
      .call('user', 'login', {}, { silent: true })
      .then((user) => {
        this.globalData.user = user
        this.globalData.openid = user.openid
        this.globalData.role = user.role
        console.log('✅ 登录成功，角色：', user.role)
        console.log('🔎 登录诊断：', JSON.stringify(user.debug || {}))
        if (user.isNew) console.log('🎉 数据库已自动初始化')
        return user
      })
      .catch((err) => {
        console.warn('⚠️ 登录失败：', err)
        this._loginPromise = null
        throw err
      })

    return this._loginPromise
  },

  // 页面里等待登录完成
  ready() {
    if (this.globalData.user) return Promise.resolve(this.globalData.user)
    return this.login().catch(() => null)
  },

  // 全局异常兜底：保证错误能在 Console 里被看到
  onError(err) {
    console.error('[全局异常]', err)
  },

  onUnhandledRejection(res) {
    console.error('[未捕获 Promise]', res && res.reason)
  },

  onPageNotFound(res) {
    console.error('[页面不存在]', res)
    wx.switchTab({ url: '/pages/index/index' })
  },
})
