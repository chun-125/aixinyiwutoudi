const { requireUser } = require('../common/auth')
const { badRequest, notFound, conflict } = require('../common/errors')
const { AUDIT_STATUS, POINT_STATUS, DELIVER_STATUS, CLOTH_CATEGORIES } = require('../common/enums')
const { getRules, calcDeliverPoints, countTodayDeliverLogs } = require('../common/points')

const DATE_STR = () => {
  const d = new Date(Date.now() + 8 * 3600 * 1000) // 东八区
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(
    d.getUTCDate()
  ).padStart(2, '0')}`
}

const rand4 = () => String(Math.floor(1000 + Math.random() * 9000))

// 校验并归一化 items
function normalizeItems(items) {
  if (!Array.isArray(items) || !items.length) throw badRequest('请至少选择一种衣物分类')
  const merged = {}
  for (const it of items) {
    const category = String((it && it.category) || '')
    const count = Number(it && it.count)
    if (!CLOTH_CATEGORIES.includes(category)) throw badRequest('衣物分类不正确')
    if (!Number.isInteger(count) || count < 1 || count > 20) throw badRequest('每类件数需为 1-20 的整数')
    merged[category] = (merged[category] || 0) + count
  }
  const list = Object.keys(merged).map((category) => ({ category, count: merged[category] }))
  const totalItems = list.reduce((s, i) => s + i.count, 0)
  if (totalItems > 50) throw badRequest('单次投递不能超过 50 件')
  return { list, totalItems }
}

/**
 * 扫码/手输投递码 → 返回点位信息
 */
async function verifyCode(ctx, payload = {}) {
  const code = String(payload.code || '').trim().toUpperCase()
  if (!/^[A-Z0-9]{4,10}$/.test(code)) throw badRequest('投递码格式不正确')

  const res = await ctx.db
    .collection('delivery_points')
    .where({ code, auditStatus: AUDIT_STATUS.APPROVED, deleted: false })
    .limit(1)
    .get()
  const point = res.data[0]
  if (!point) throw notFound('投递码无效，请确认点位是否已上线')

  return {
    pointId: point._id,
    name: point.name,
    address: point.address,
    communityName: point.communityName || '',
    pointStatus: point.pointStatus,
    canDeliver: point.pointStatus === POINT_STATUS.NORMAL,
  }
}

/**
 * 预估积分（前端实时展示用，服务端口径与核验时一致）
 */
async function estimate(ctx, payload = {}) {
  const user = await requireUser(ctx)
  const items = Array.isArray(payload.items) ? payload.items.filter((i) => i && Number(i.count) > 0) : []

  const rules = await getRules(ctx)
  const todayCount = await countTodayDeliverLogs(ctx, ctx.openid)

  if (!items.length) {
    return { points: 0, totalItems: 0, isFirstToday: todayCount === 0, dailyCount: todayCount, dailyCap: rules.deliverDailyCap }
  }

  const { totalItems } = normalizeItems(items)
  const points = calcDeliverPoints(totalItems, rules, todayCount === 0)

  return {
    points,
    totalItems,
    isFirstToday: todayCount === 0,
    dailyCount: todayCount,
    dailyCap: rules.deliverDailyCap,
    capped: todayCount >= rules.deliverDailyCap,
  }
}

/**
 * 提交投递记录：此时不发积分，只记录预估分
 */
async function submit(ctx, payload = {}) {
  const user = await requireUser(ctx)
  if (!payload.pointId) throw badRequest('缺少点位 ID')
  if (!payload.clientRequestId) throw badRequest('缺少请求标识')

  const { list, totalItems } = normalizeItems(payload.items)
  const categories = list.map((i) => i.category)
  const photos = Array.isArray(payload.photos)
    ? payload.photos.filter((p) => typeof p === 'string' && p.indexOf('cloud://') === 0).slice(0, 3)
    : []

  // 强制上传照片：避免空投递与恶意刷分
  if (photos.length < 1) throw badRequest('请至少上传 1 张衣物照片')

  // 幂等：同一请求标识只生成一条
  const dup = await ctx.db
    .collection('deliver_records')
    .where({ _openid: ctx.openid, clientRequestId: payload.clientRequestId })
    .limit(1)
    .get()
  if (dup.data.length) {
    const r = dup.data[0]
    return { recordNo: r.recordNo, status: r.status, estimatedPoints: r.estimatedPoints || 0, duplicate: true }
  }

  let point = null
  try {
    const res = await ctx.db.collection('delivery_points').doc(payload.pointId).get()
    point = res.data
  } catch (e) {
    throw notFound('点位不存在')
  }
  if (!point || point.deleted || point.auditStatus !== AUDIT_STATUS.APPROVED) {
    throw notFound('点位不存在或已下架')
  }
  if (point.pointStatus !== POINT_STATUS.NORMAL) {
    throw conflict('该点位当前不可投递（满箱或维护中），请换一个点位')
  }
  if (payload.code && String(payload.code).trim().toUpperCase() !== point.code) {
    throw conflict('投递码与点位不匹配')
  }

  const rules = await getRules(ctx)
  const todayCount = await countTodayDeliverLogs(ctx, ctx.openid)
  const estimatedPoints = calcDeliverPoints(totalItems, rules, todayCount === 0)
  const recordNo = `DJ${DATE_STR()}${rand4()}`
  const now = ctx.db.serverDate()

  await ctx.db.collection('deliver_records').add({
    data: {
      _openid: ctx.openid,
      userId: ctx.openid,
      recordNo,
      pointId: point._id,
      pointName: point.name,
      pointCode: point.code,
      items: list,
      totalItems,
      categories,
      weightKg: 0,
      photos,
      points: 0,
      estimatedPoints,
      status: DELIVER_STATUS.SUBMITTED,
      verifiedBy: '',
      verifiedAt: null,
      pointsGrantedAt: null,
      remark: '',
      clientRequestId: payload.clientRequestId,
      legacy: false,
      createdAt: now,
      updatedAt: now,
      deleted: false,
    },
  })

  await ctx.db
    .collection('users')
    .doc(user._id)
    .update({ data: { deliverCount: ctx._.inc(1), updatedAt: ctx.db.serverDate() } })

  return { recordNo, status: DELIVER_STATUS.SUBMITTED, estimatedPoints, duplicate: false }
}

async function list(ctx, payload = {}) {
  await requireUser(ctx)
  const pageSize = Math.min(Number(payload.pageSize) || 10, 20)
  const skip = Math.max(Number(payload.page) || 0, 0) * pageSize
  const where = { _openid: ctx.openid, deleted: false }
  if (payload.status) where.status = payload.status

  const res = await ctx.db
    .collection('deliver_records')
    .where(where)
    .orderBy('createdAt', 'desc')
    .skip(skip)
    .limit(pageSize)
    .get()

  return {
    list: res.data.map((r) => ({
      _id: r._id,
      recordNo: r.recordNo,
      pointName: r.pointName,
      items: r.items || [],
      totalItems: r.totalItems || 0,
      points: r.points || 0,
      estimatedPoints: r.estimatedPoints || 0,
      status: r.status,
      createdAt: r.createdAt,
    })),
    hasMore: res.data.length === pageSize,
  }
}

async function detail(ctx, payload = {}) {
  await requireUser(ctx)
  if (!payload.recordNo) throw badRequest('缺少记录号')
  const res = await ctx.db
    .collection('deliver_records')
    .where({ recordNo: payload.recordNo, _openid: ctx.openid })
    .limit(1)
    .get()
  const r = res.data[0]
  if (!r) throw notFound('记录不存在')
  return r
}

module.exports = { verifyCode, estimate, submit, list, detail }
