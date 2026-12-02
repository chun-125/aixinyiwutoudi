const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const { ok, fail } = require('./common/response')
const { AppError, CODES } = require('./common/errors')

const modules = {
  user: require('./modules/user'),
  point: require('./modules/point'),
  deliver: require('./modules/deliver'),
  pickup: require('./modules/pickup'),
  review: require('./modules/review'),
  community: require('./modules/community'),
  admin: require('./modules/admin'),
  system: require('./modules/system'),
}

/**
 * 统一入口
 * event: { module, action, payload }
 */
exports.main = async (event = {}) => {
  const started = Date.now()
  const { module: modName, action, payload = {} } = event

  if (!modName || !action) return fail(CODES.BAD_REQUEST, '缺少 module 或 action')
  const target = modules[modName]
  if (!target) return fail(CODES.BAD_REQUEST, `未知模块：${modName}`)
  const handler = target[action]
  if (typeof handler !== 'function') return fail(CODES.BAD_REQUEST, `未知操作：${modName}.${action}`)

  const wxContext = cloud.getWXContext()
  const db = cloud.database()
  const ctx = {
    cloud,
    db,
    _: db.command,
    openid: wxContext.OPENID || '',
    appid: wxContext.APPID || '',
  }

  try {
    const data = await handler(ctx, payload)
    console.log(`[api] ${modName}.${action} ok ${Date.now() - started}ms`)
    return ok(data)
  } catch (err) {
    if (err instanceof AppError) {
      console.warn(`[api] ${modName}.${action} ${err.code} ${err.message}`)
      return fail(err.code, err.message)
    }
    console.error(`[api] ${modName}.${action} 未捕获异常`, err)
    return fail(CODES.SERVER_ERROR, '服务异常，请稍后重试')
  }
}
