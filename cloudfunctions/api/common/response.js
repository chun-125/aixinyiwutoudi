// 统一响应体：{ code, msg, data }
const ok = (data = null) => ({ code: 0, msg: 'ok', data })
const fail = (code, msg) => ({ code, msg: msg || '请求失败', data: null })

module.exports = { ok, fail }
