const { ADMIN_OPENIDS } = require('../config')
const { findUser, requireUser } = require('../common/auth')
const { ensureInit, appendAdminOpenid } = require('../common/db')
const { USER_ROLE, USER_STATUS } = require('../common/enums')
const { badRequest } = require('../common/errors')

// 每个云函数实例只做一次初始化检查
let _ready = false

async function bootstrap(ctx) {
  if (_ready) return null
  const res = await ensureInit(ctx)
  _ready = true
  return res
}

async function grantBootstrapAdmin(ctx, user) {
  if (!user) return user
  if (!ADMIN_OPENIDS.includes(ctx.openid)) return user
  if (user.role === USER_ROLE.OPERATOR) return user
  // 按 openid 批量更新，兼容历史重复记录
  await ctx.db
    .collection('users')
    .where({ _openid: ctx.openid })
    .update({ data: { role: USER_ROLE.OPERATOR, updatedAt: ctx.db.serverDate() } })
  return { ...user, role: USER_ROLE.OPERATOR }
}

/**
 * 兜底：系统里一个管理员都没有时，把当前登录用户提升为运营
 * 受 system_configs['bootstrap.firstUserAdmin'] 开关控制，上线前可关闭
 */
async function maybePromoteFirstUser(ctx, user) {
  if (!user || user.role === USER_ROLE.OPERATOR) return user
  try {
    const cfg = await ctx.db
      .collection('system_configs')
      .where({ key: 'bootstrap.firstUserAdmin' })
      .limit(1)
      .get()
    // 配置键不存在时默认开启（老库没有这个键，不能让兜底失效）
    const enabled = cfg.data.length === 0 ? true : cfg.data[0].value === true
    if (!enabled) return user

    const admins = await ctx.db.collection('users').where({ role: USER_ROLE.OPERATOR }).count()
    if (admins.total > 0) return user

    await ctx.db
      .collection('users')
      .where({ _openid: ctx.openid })
      .update({ data: { role: USER_ROLE.OPERATOR, updatedAt: ctx.db.serverDate() } })

    // 顺手把他写进管理员名单，下次不再依赖"首个用户"兜底
    await appendAdminOpenid(ctx, ctx.openid)
    return { ...user, role: USER_ROLE.OPERATOR }
  } catch (e) {
    return user
  }
}

/**
 * 登录：首次自动建用户；顺带完成数据库初始化
 */
async function login(ctx, payload = {}) {
  if (!ctx.openid) throw badRequest('未获取到微信身份')
  const boot = await bootstrap(ctx)

  let user = await findUser(ctx, ctx.openid)
  if (!user) {
    const now = ctx.db.serverDate()
    const res = await ctx.db.collection('users').add({
      data: {
        _openid: ctx.openid,
        nickName: payload.nickName || '微信用户',
        avatarUrl: payload.avatarUrl || '',
        phone: '',
        role: USER_ROLE.USER,
        status: USER_STATUS.ACTIVE,
        points: 0,
        deliverCount: 0,
        pickupCount: 0,
        subscribe: {},
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
        deleted: false,
      },
    })
    user = await findUser(ctx, ctx.openid)
    user = user || { _id: res._id, role: USER_ROLE.USER, points: 0, deliverCount: 0 }
  } else {
    await ctx.db
      .collection('users')
      .doc(user._id)
      .update({ data: { lastLoginAt: ctx.db.serverDate() } })
  }

  user = await grantBootstrapAdmin(ctx, user)
  user = await maybePromoteFirstUser(ctx, user)

  return {
    openid: ctx.openid,
    role: user.role,
    nickName: user.nickName || '微信用户',
    avatarUrl: user.avatarUrl || '',
    points: user.points || 0,
    deliverCount: user.deliverCount || 0,
    pickupCount: user.pickupCount || 0,
    isNew: !!(boot && boot.initialized),
    debug: {
      whitelisted: ADMIN_OPENIDS.includes(ctx.openid),
      openidTail: ctx.openid ? ctx.openid.slice(-6) : '',
      initialized: boot ? boot.initialized : null,
    },
  }
}

async function getProfile(ctx) {
  const user = await requireUser(ctx)
  return {
    openid: ctx.openid,
    role: user.role,
    nickName: user.nickName || '',
    avatarUrl: user.avatarUrl || '',
    phone: user.phone || '',
    points: user.points || 0,
    deliverCount: user.deliverCount || 0,
    pickupCount: user.pickupCount || 0,
  }
}

async function updateProfile(ctx, payload = {}) {
  const user = await requireUser(ctx)
  const data = { updatedAt: ctx.db.serverDate() }

  if (payload.nickName !== undefined) {
    if (typeof payload.nickName !== 'string') throw badRequest('昵称格式不正确')
    const nickName = payload.nickName.trim()
    if (!nickName || nickName.length > 20) throw badRequest('昵称需为 1-20 个字符')
    // 兜底：防止前端把对象直接转成字符串存进来
    if (nickName.indexOf('[object') !== -1) throw badRequest('昵称格式不正确，请重新填写')
    data.nickName = nickName
  }
  if (typeof payload.avatarUrl === 'string') data.avatarUrl = payload.avatarUrl.trim()
  if (typeof payload.phone === 'string') {
    const phone = payload.phone.trim()
    if (phone && !/^1[3-9]\d{9}$/.test(phone)) throw badRequest('手机号格式不正确')
    data.phone = phone
  }

  await ctx.db.collection('users').doc(user._id).update({ data })
  return { ok: true }
}

async function getStats(ctx) {
  const user = await requireUser(ctx)
  const db = ctx.db

  const monthStart = new Date()
  monthStart.setDate(1)
  monthStart.setHours(0, 0, 0, 0)

  let pointsThisMonth = 0
  try {
    const logs = await db
      .collection('points_log')
      .where({ userId: ctx.openid, createdAt: db.command.gte(monthStart) })
      .limit(100)
      .get()
    pointsThisMonth = logs.data.reduce((sum, l) => sum + (l.change || 0), 0)
  } catch (e) {
    pointsThisMonth = 0
  }

  const [deliverCount, pickupCount] = await Promise.all([
    db.collection('deliver_records').where({ _openid: ctx.openid }).count(),
    db.collection('pickup_orders').where({ _openid: ctx.openid }).count(),
  ])

  // 待发放积分（已提交但未核验）
  let pendingPoints = 0
  try {
    const pend = await db
      .collection('deliver_records')
      .where({ _openid: ctx.openid, status: 'submitted' })
      .limit(100)
      .get()
    pendingPoints = pend.data.reduce((s, r) => s + (r.totalItems || 0) * 2 + 10, 0)
  } catch (e) {
    pendingPoints = 0
  }

  return {
    points: user.points || 0,
    pointsThisMonth,
    pendingPoints,
    deliverCount: deliverCount.total,
    pickupCount: pickupCount.total,
  }
}

async function listPointsLog(ctx, payload = {}) {
  const user = await requireUser(ctx)
  const pageSize = Math.min(Number(payload.pageSize) || 20, 50)
  const skip = Math.max(Number(payload.page) || 0, 0) * pageSize

  const res = await ctx.db
    .collection('points_log')
    .where({ userId: ctx.openid })
    .orderBy('createdAt', 'desc')
    .skip(skip)
    .limit(pageSize)
    .get()

  return {
    list: res.data.map((l) => ({
      change: l.change,
      balanceAfter: l.balanceAfter,
      reason: l.reason,
      remark: l.remark || '',
      createdAt: l.createdAt,
    })),
    hasMore: res.data.length === pageSize,
  }
}

module.exports = { login, getProfile, updateProfile, getStats, listPointsLog }
