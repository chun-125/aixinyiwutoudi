const { unauthenticated, forbidden } = require('./errors')
const { USER_STATUS, ADMIN_ROLES } = require('./enums')

// 按 openid 查用户
// 注意：老数据可能没有 deleted 字段，因此不能直接 where({ deleted: false })，
// 否则会查不到旧记录并重复创建用户
async function findUser(ctx, openid) {
  const target = openid || ctx.openid
  const res = await ctx.db.collection('users').where({ _openid: target }).limit(5).get()
  if (!res.data.length) return null
  const active = res.data.filter((u) => u.deleted !== true)
  if (!active.length) return res.data[0]
  // 有多条时取最近登录的那条
  active.sort((a, b) => {
    const ta = a.lastLoginAt ? new Date(a.lastLoginAt).getTime() : 0
    const tb = b.lastLoginAt ? new Date(b.lastLoginAt).getTime() : 0
    return tb - ta
  })
  return active[0]
}

// 要求已登录且用户存在
async function requireUser(ctx) {
  if (!ctx.openid) throw unauthenticated()
  const user = await findUser(ctx)
  if (!user) throw unauthenticated('用户信息不存在，请重新进入小程序')
  if (user.status === USER_STATUS.DISABLED) throw forbidden('账号已被禁用，如有疑问请联系管理员')
  return user
}

// 要求指定角色
async function requireRole(ctx, roles) {
  const user = await requireUser(ctx)
  if (!roles.includes(user.role)) throw forbidden('没有操作权限')
  return user
}

const isAdmin = (user) => !!user && ADMIN_ROLES.includes(user.role)

module.exports = { findUser, requireUser, requireRole, isAdmin }
