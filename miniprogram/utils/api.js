/**
 * 云函数统一调用封装
 * 约定：云函数返回 { code, msg, data }，code===0 视为成功
 */

const FUNCTION_NAME = 'api'
const DEFAULT_TIMEOUT = 20000

function uuid() {
  const s = []
  const hex = '0123456789abcdef'
  for (let i = 0; i < 32; i++) s.push(hex[Math.floor(Math.random() * 16)])
  s[12] = '4'
  return `${s.slice(0, 8).join('')}-${s.slice(8, 12).join('')}-${s
    .slice(12, 16)
    .join('')}-${s.slice(16, 20).join('')}-${s.slice(20).join('')}`
}

/**
 * 调用云函数
 * @param {string} module  业务模块，如 'point'
 * @param {string} action  操作，如 'nearby'
 * @param {object} payload 参数
 * @param {object} opts    { loading, loadingText, silent, timeout }
 */
function call(module, action, payload = {}, opts = {}) {
  const { loading = false, loadingText = '加载中...', silent = false, timeout = DEFAULT_TIMEOUT } = opts

  if (loading) wx.showLoading({ title: loadingText, mask: true })

  return new Promise((resolve, reject) => {
    let settled = false
    let timer = null

    const finish = (fn, arg) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      if (loading) wx.hideLoading()
      fn(arg)
    }

    // 兜底超时：避免云函数回调丢失导致界面一直"提交中"
    timer = setTimeout(() => {
      const err = new Error('请求超时，请检查网络后重试')
      err.code = 50401
      finish(reject, err)
    }, timeout)

    wx.cloud.callFunction({
      name: FUNCTION_NAME,
      data: { module, action, payload },
      success: (res) => {
        const result = res && res.result
        if (result && result.code === 0) {
          finish(resolve, result.data)
          return
        }
        const err = new Error((result && result.msg) || '请求失败')
        err.code = result ? result.code : -1
        if (!silent) wx.showToast({ title: err.message, icon: 'none' })
        finish(reject, err)
      },
      fail: (e) => {
        console.error(`[api] ${module}.${action} 调用失败`, e)
        const err = new Error('网络异常，请稍后重试')
        err.code = -1
        if (!silent) wx.showToast({ title: err.message, icon: 'none' })
        finish(reject, err)
      },
    })
  })
}

module.exports = { call, uuid }
