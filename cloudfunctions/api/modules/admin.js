const { requireRole, requireUser } = require('../common/auth')
const { badRequest, notFound, conflict, forbidden } = require('../common/errors')
const {
  USER_ROLE,
  AUDIT_STATUS,
  APPLY_TYPE,
  POINT_STATUS,
  DELIVER_STATUS,
  ORDER_STATUS,
  ADMIN_ROLES,
  CLOTH_CATEGORIES,
} = require('../common/enums')
const { ensureInit, nextPointCode } = require('../common/db')
const { getRules, calcDeliverPoints, calcPickupPoints, grantPoints, countTodayDeliverLogs } = require('../common/points')

const OPERATOR = [USER_ROLE.OPERATOR]

// 把"实际总件数"按原分类比例分摊（管理端只改总数时的便捷处理）
function scaleItems(baseItems, target) {
  const total = Number(target)
  if (!Number.isInteger(total) || total <= 0) return []
  const base = (baseItems || []).filter((i) => i && i.count > 0)
  if (!base.length) return [{ category: 'other', count: total }]

  const sum = base.reduce((s, i) => s + i.count, 0)
  const scaled = base.map((i) => ({
    category: i.category,
    count: Math.max(0, Math.round((i.count * total) / sum)),
  }))

  let diff = total - scaled.reduce((s, i) => s + i.count, 0)
  let guard = 0
  while (diff !== 0 && scaled.length && guard < 200) {
    const item = scaled[guard % scaled.length]
    if (diff > 0) {
      item.count += 1
      diff -= 1
    } else if (item.count > 1) {
      item.count -= 1
      diff += 1
    }
    guard += 1
  }
  return scaled.filter((i) => i.count > 0)
}

// 手动/自动初始化数据库
async function initDb(ctx, payload = {}) {
  return ensureInit(ctx, { force: !!payload.force })
}

async function ping(ctx) {
  const user = await requireRole(ctx, ADMIN_ROLES)
  return { role: user.role, nickName: user.nickName || '' }
}

async function pendingApplies(ctx, payload = {}) {
  await requireRole(ctx, ADMIN_ROLES)
  const pageSize = Math.min(Number(payload.pageSize) || 10, 20)
  const skip = Math.max(Number(payload.page) || 0, 0) * pageSize
  const where = { status: AUDIT_STATUS.PENDING }
  if (payload.type) where.type = payload.type

  const res = await ctx.db
    .collection('point_apply')
    .where(where)
    .orderBy('createdAt', 'asc')
    .skip(skip)
    .limit(pageSize)
    .get()

  return {
    list: res.data.map((a) => ({
      _id: a._id,
      type: a.type,
      targetPointId: a.targetPointId,
      payload: a.payload || {},
      photos: a.photos || [],
      description: a.description || '',
      contactPhone: a.contactPhone || '',
      createdAt: a.createdAt,
    })),
    hasMore: res.data.length === pageSize,
  }
}

/**
 * 审核点位申请：通过则写入/更新 delivery_points
 */
async function auditApply(ctx, payload = {}) {
  const admin = await requireRole(ctx, OPERATOR)
  if (!payload.applyId) throw badRequest('缺少申请 ID')

  let apply = null
  try {
    const res = await ctx.db.collection('point_apply').doc(payload.applyId).get()
    apply = res.data
  } catch (e) {
    throw notFound('申请不存在')
  }
  if (!apply) throw notFound('申请不存在')
  if (apply.status !== AUDIT_STATUS.PENDING) throw conflict('该申请已处理')

  const now = ctx.db.serverDate()

  if (!payload.approve) {
    const comment = String(payload.comment || '').trim()
    if (!comment) throw badRequest('驳回时请填写原因')
    await ctx.db
      .collection('point_apply')
      .doc(apply._id)
      .update({
        data: {
          status: AUDIT_STATUS.REJECTED,
          reviewerId: ctx.openid,
          reviewComment: comment.slice(0, 100),
          reviewedAt: now,
          updatedAt: now,
        },
      })
    return { ok: true, status: AUDIT_STATUS.REJECTED }
  }

  const body = apply.payload || {}
  let resultPointId = apply.targetPointId || ''

  if (apply.type === APPLY_TYPE.NEW) {
    const code = await nextPointCode(ctx)
    const res = await ctx.db.collection('delivery_points').add({
      data: {
        name: body.name,
        address: body.address,
        communityName: body.communityName || '',
        location: ctx.db.Geo.Point(body.longitude, body.latitude),
        latitude: body.latitude,
        longitude: body.longitude,
        province: '',
        city: '贵阳市',
        district: '',
        photos: apply.photos || [],
        openTime: { weekdays: [1, 2, 3, 4, 5, 6, 7], text: body.openTimeText || '' },
        capacity: 100,
        currentLoad: 0,
        pointStatus: POINT_STATUS.NORMAL,
        auditStatus: AUDIT_STATUS.APPROVED,
        code,
        qrFileID: '',
        ownerType: 'user',
        ownerId: apply._openid,
        ownerName: '',
        contactPhone: body.contactPhone || '',
        facilities: [],
        ratingAvg: 0,
        ratingCount: 0,
        lastReportAt: null,
        rejectReason: '',
        createdBy: apply._openid,
        createdAt: now,
        updatedAt: now,
        deleted: false,
      },
    })
    resultPointId = res._id
  } else if (apply.type === APPLY_TYPE.STATUS_REPORT) {
    const point = await ctx.db.collection('delivery_points').doc(apply.targetPointId).get()
    if (!point.data) throw notFound('点位不存在')
    await ctx.db
      .collection('delivery_points')
      .doc(apply.targetPointId)
      .update({
        data: {
          pointStatus: body.pointStatus,
          lastReportAt: now,
          updatedAt: now,
        },
      })
  } else {
    // 信息纠错：白名单字段
    const patch = {}
    for (const key of ['name', 'address', 'communityName', 'contactPhone', 'openTimeText']) {
      if (typeof body[key] === 'string' && body[key]) {
        patch[key === 'openTimeText' ? 'openTime' : key] =
          key === 'openTimeText' ? { weekdays: [1, 2, 3, 4, 5, 6, 7], text: body[key] } : body[key]
      }
    }
    if (isFinite(Number(body.latitude)) && isFinite(Number(body.longitude))) {
      patch.latitude = Number(body.latitude)
      patch.longitude = Number(body.longitude)
      patch.location = ctx.db.Geo.Point(Number(body.longitude), Number(body.latitude))
    }
    patch.updatedAt = now
    await ctx.db.collection('delivery_points').doc(apply.targetPointId).update({ data: patch })
    resultPointId = apply.targetPointId
  }

  await ctx.db
    .collection('point_apply')
    .doc(apply._id)
    .update({
      data: {
        status: AUDIT_STATUS.APPROVED,
        reviewerId: ctx.openid,
        reviewComment: String(payload.comment || '').slice(0, 100),
        reviewedAt: now,
        resultPointId,
        updatedAt: now,
      },
    })

  return { ok: true, status: AUDIT_STATUS.APPROVED, pointId: resultPointId }
}

async function updatePointStatus(ctx, payload = {}) {
  const admin = await requireRole(ctx, ADMIN_ROLES)
  if (!payload.pointId) throw badRequest('缺少点位 ID')

  const patch = { updatedAt: ctx.db.serverDate() }
  if (payload.pointStatus) {
    if (!Object.values(POINT_STATUS).includes(payload.pointStatus)) throw badRequest('状态值不正确')
    patch.pointStatus = payload.pointStatus
  }
  if (payload.currentLoad !== undefined) {
    const load = Number(payload.currentLoad)
    if (!isFinite(load) || load < 0 || load > 100) throw badRequest('满载度需为 0-100')
    patch.currentLoad = load
    if (load >= 90 && !payload.pointStatus) patch.pointStatus = POINT_STATUS.FULL
  }
  patch.lastReportAt = ctx.db.serverDate()

  await ctx.db.collection('delivery_points').doc(payload.pointId).update({ data: patch })

  return { ok: true, operator: admin.nickName || admin.role }
}

async function listDeliverRecords(ctx, payload = {}) {
  await requireRole(ctx, ADMIN_ROLES)
  const pageSize = Math.min(Number(payload.pageSize) || 10, 20)
  const skip = Math.max(Number(payload.page) || 0, 0) * pageSize
  const where = { deleted: false }
  where.status = payload.status || DELIVER_STATUS.SUBMITTED

  const res = await ctx.db
    .collection('deliver_records')
    .where(where)
    .orderBy('createdAt', 'asc')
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
      estimatedPoints: r.estimatedPoints || 0,
      status: r.status,
      createdAt: r.createdAt,
    })),
    hasMore: res.data.length === pageSize,
  }
}

/**
 * 核验回收并发放积分（幂等）
 */
async function verifyDeliver(ctx, payload = {}) {
  await requireRole(ctx, ADMIN_ROLES)
  if (!payload.recordNo) throw badRequest('缺少记录号')

  const res = await ctx.db
    .collection('deliver_records')
    .where({ recordNo: payload.recordNo, deleted: false })
    .limit(1)
    .get()
  const record = res.data[0]
  if (!record) throw notFound('投递记录不存在')

  if (record.status === DELIVER_STATUS.VERIFIED) {
    return {
      granted: false,
      duplicate: true,
      points: record.points || 0,
      message: '该记录已核验过',
    }
  }
  if (record.status !== DELIVER_STATUS.SUBMITTED) throw conflict('当前记录状态不可核验')

  const now = ctx.db.serverDate()

  if (!payload.approve) {
    const note = String(payload.note || '').trim()
    if (!note) throw badRequest('判无效时请填写原因')
    await ctx.db
      .collection('deliver_records')
      .doc(record._id)
      .update({
        data: {
          status: DELIVER_STATUS.REJECTED,
          remark: note.slice(0, 100),
          verifiedBy: ctx.openid,
          verifiedAt: now,
          updatedAt: now,
        },
      })
    return { granted: false, duplicate: false, points: 0 }
  }

  // 实际件数：管理员可修正用户填报
  let items = payload.verifiedItems
  if ((!Array.isArray(items) || !items.length) && payload.verifiedTotal) {
    items = scaleItems(record.items, payload.verifiedTotal)
  }
  if (!Array.isArray(items) || !items.length) items = record.items || []
  const merged = {}
  for (const it of items) {
    const category = String((it && it.category) || '')
    const count = Number(it && it.count)
    if (!CLOTH_CATEGORIES.includes(category)) throw badRequest('衣物分类不正确')
    if (!Number.isInteger(count) || count < 0 || count > 20) throw badRequest('件数需为 0-20 的整数')
    if (count > 0) merged[category] = (merged[category] || 0) + count
  }
  const list = Object.keys(merged).map((category) => ({ category, count: merged[category] }))
  const totalItems = list.reduce((s, i) => s + i.count, 0)
  if (!totalItems) throw badRequest('核验件数不能为 0，若未收到衣物请选择"判无效"')

  const rules = await getRules(ctx)
  const todayCount = await countTodayDeliverLogs(ctx, record._openid)

  // 当日计分次数已达上限：仍然记入核验，但不发放积分
  let capped = false
  let points = 0
  if (todayCount >= rules.deliverDailyCap) {
    capped = true
  } else {
    points = calcDeliverPoints(totalItems, rules, todayCount === 0)
  }

  let grant = { granted: false, points: 0, balance: 0 }
  if (points > 0) {
    grant = await grantPoints(ctx, {
      userId: record._openid,
      change: points,
      reason: 'deliver',
      refType: 'deliver_record',
      refId: record.recordNo,
      remark: `社区投递核验 ${totalItems} 件`,
    })
  }

  await ctx.db
    .collection('deliver_records')
    .doc(record._id)
    .update({
      data: {
        status: DELIVER_STATUS.VERIFIED,
        items: list,
        totalItems,
        categories: list.map((i) => i.category),
        points: grant.points || 0,
        verifiedBy: ctx.openid,
        verifiedAt: now,
        pointsGrantedAt: points > 0 ? now : null,
        remark: capped ? '超出当日计分上限，本次不发放积分' : '',
        updatedAt: now,
      },
    })

  return {
    granted: grant.granted,
    duplicate: grant.duplicate || false,
    points: grant.points || 0,
    balance: grant.balance || 0,
    totalItems,
    capped,
  }
}

async function listOrders(ctx, payload = {}) {
  await requireRole(ctx, ADMIN_ROLES)
  const pageSize = Math.min(Number(payload.pageSize) || 10, 20)
  const skip = Math.max(Number(payload.page) || 0, 0) * pageSize
  const where = { deleted: false }
  if (payload.status) where.status = payload.status

  const res = await ctx.db
    .collection('pickup_orders')
    .where(where)
    .orderBy('createdAt', 'desc')
    .skip(skip)
    .limit(pageSize)
    .get()

  return {
    list: res.data.map((o) => ({
      _id: o._id,
      orderNo: o.orderNo,
      contactName: o.contactName,
      contactPhone: o.contactPhone,
      region: o.region,
      address: o.address,
      expectDate: o.expectDate,
      expectSlot: o.expectSlot,
      clothesDesc: o.clothesDesc,
      status: o.status,
      points: o.points || 0,
      createdAt: o.createdAt,
    })),
    hasMore: res.data.length === pageSize,
  }
}

async function completeOrder(ctx, payload = {}) {
  await requireRole(ctx, ADMIN_ROLES)
  if (!payload.orderNo) throw badRequest('缺少订单号')
  const weight = Number(payload.actualWeightKg)
  if (!isFinite(weight) || weight <= 0 || weight > 500) throw badRequest('实际重量需为 0-500 公斤')

  const res = await ctx.db
    .collection('pickup_orders')
    .where({ orderNo: payload.orderNo, deleted: false })
    .limit(1)
    .get()
  const order = res.data[0]
  if (!order) throw notFound('订单不存在')
  if (order.status === ORDER_STATUS.COMPLETED) return { granted: false, duplicate: true, points: order.points || 0 }
  if (![ORDER_STATUS.PENDING, ORDER_STATUS.ACCEPTED].includes(order.status)) {
    throw conflict('当前订单状态不可完成')
  }

  const rules = await getRules(ctx)
  const points = calcPickupPoints(weight, rules)
  const grant = await grantPoints(ctx, {
    userId: order._openid,
    change: points,
    reason: 'pickup',
    refType: 'pickup_order',
    refId: order.orderNo,
    remark: `上门回收 ${weight} 公斤`,
  })

  const now = ctx.db.serverDate()
  await ctx.db
    .collection('pickup_orders')
    .doc(order._id)
    .update({
      data: {
        status: ORDER_STATUS.COMPLETED,
        actualWeightKg: weight,
        points: grant.points || points,
        completedAt: now,
        updatedAt: now,
      },
    })

  await ctx.db
    .collection('users')
    .where({ _openid: order._openid })
    .update({ data: { pickupCount: ctx._.inc(1) } })

  return { granted: grant.granted, points: grant.points || points, balance: grant.balance || 0 }
}

async function stats(ctx) {
  await requireRole(ctx, OPERATOR)
  const db = ctx.db

  const [deliverTotal, deliverPending, pickupTotal, pickupPending, pointTotal] = await Promise.all([
    db.collection('deliver_records').count(),
    db.collection('deliver_records').where({ status: DELIVER_STATUS.SUBMITTED }).count(),
    db.collection('pickup_orders').count(),
    db.collection('pickup_orders').where({ status: ORDER_STATUS.PENDING }).count(),
    db.collection('delivery_points').where({ auditStatus: AUDIT_STATUS.APPROVED }).count(),
  ])

  const [normal, full, maintenance, pendingApply] = await Promise.all([
    db.collection('delivery_points').where({ pointStatus: POINT_STATUS.NORMAL }).count(),
    db.collection('delivery_points').where({ pointStatus: POINT_STATUS.FULL }).count(),
    db.collection('delivery_points').where({ pointStatus: POINT_STATUS.MAINTENANCE }).count(),
    db.collection('point_apply').where({ status: AUDIT_STATUS.PENDING }).count(),
  ])

  let pointsIssued = 0
  try {
    const logs = await db.collection('points_log').where({ change: ctx.db.command.gt(0) }).limit(100).get()
    pointsIssued = logs.data.reduce((s, l) => s + (l.change || 0), 0)
  } catch (e) {
    pointsIssued = 0
  }

  return {
    deliverTotal: deliverTotal.total,
    deliverPending: deliverPending.total,
    pickupTotal: pickupTotal.total,
    pickupPending: pickupPending.total,
    pointTotal: pointTotal.total,
    pointStatusDist: { normal: normal.total, full: full.total, maintenance: maintenance.total },
    pendingApply: pendingApply.total,
    pointsIssued,
  }
}

/**
 * 内容管理：被举报过 或 处于待复核状态的帖子
 */
async function listReportedPosts(ctx, payload = {}) {
  await requireRole(ctx, OPERATOR)
  const limit = Math.min(Number(payload.pageSize) || 20, 20)
  const db = ctx.db

  let reported = []
  let pending = []
  try {
    const res = await db
      .collection('community_posts')
      .where({ reportCount: db.command.gt(0) })
      .orderBy('reportCount', 'desc')
      .limit(limit)
      .get()
    reported = res.data || []
  } catch (e) {
    reported = []
  }
  try {
    const res = await db
      .collection('community_posts')
      .where({ status: 'pending' })
      .limit(limit)
      .get()
    pending = res.data || []
  } catch (e) {
    pending = []
  }

  const seen = {}
  const merged = []
  for (const p of reported.concat(pending)) {
    if (seen[p._id]) continue
    seen[p._id] = true
    merged.push({
      _id: p._id,
      content: p.content || '',
      images: p.images || [],
      topic: p.topic || '',
      status: p.status || 'visible',
      reportCount: p.reportCount || 0,
      likeCount: p.likeCount || 0,
      commentCount: p.commentCount || 0,
      author: p.authorSnapshot || { nickName: '匿名用户' },
      hiddenReason: p.hiddenReason || '',
      createdAt: p.createdAt,
    })
  }

  return { list: merged }
}

async function hidePost(ctx, payload = {}) {
  await requireRole(ctx, OPERATOR)
  if (!payload.postId) throw badRequest('缺少帖子 ID')
  const reason = String(payload.reason || '').trim()
  if (!reason) throw badRequest('请填写下架原因')

  await ctx.db
    .collection('community_posts')
    .doc(payload.postId)
    .update({
      data: {
        status: 'hidden',
        hiddenReason: reason.slice(0, 100),
        hiddenBy: ctx.openid,
        hiddenAt: ctx.db.serverDate(),
        updatedAt: ctx.db.serverDate(),
      },
    })

  return { ok: true }
}

async function restorePost(ctx, payload = {}) {
  await requireRole(ctx, OPERATOR)
  if (!payload.postId) throw badRequest('缺少帖子 ID')

  await ctx.db
    .collection('community_posts')
    .doc(payload.postId)
    .update({
      data: {
        status: 'visible',
        reportCount: 0,
        hiddenReason: '',
        updatedAt: ctx.db.serverDate(),
      },
    })

  return { ok: true }
}

async function listUsers(ctx, payload = {}) {
  await requireRole(ctx, OPERATOR)
  const pageSize = Math.min(Number(payload.pageSize) || 10, 20)
  const skip = Math.max(Number(payload.page) || 0, 0) * pageSize

  let query = ctx.db.collection('users')
  const keyword = String(payload.keyword || '').trim()
  if (keyword) {
    query = query.where({ nickName: ctx.db.RegExp({ regexp: keyword, options: 'i' }) })
  }

  const res = await query.orderBy('createdAt', 'desc').skip(skip).limit(pageSize).get()

  return {
    list: res.data.map((u) => ({
      _id: u._id,
      nickName: u.nickName || '微信用户',
      role: u.role,
      points: u.points || 0,
      deliverCount: u.deliverCount || 0,
      createdAt: u.createdAt,
    })),
    hasMore: res.data.length === pageSize,
  }
}

async function setRole(ctx, payload = {}) {
  await requireRole(ctx, OPERATOR)
  const role = payload.role
  if (!Object.values(USER_ROLE).includes(role)) throw badRequest('角色值不正确')
  if (!payload.userId) throw badRequest('缺少用户 ID')

  const res = await ctx.db.collection('users').doc(payload.userId).get()
  const target = res.data
  if (!target) throw notFound('用户不存在')
  if (target._openid === ctx.openid) throw forbidden('不能修改自己的角色')

  await ctx.db
    .collection('users')
    .doc(payload.userId)
    .update({ data: { role, updatedAt: ctx.db.serverDate() } })

  return { ok: true, role }
}

module.exports = {
  initDb,
  ping,
  pendingApplies,
  auditApply,
  updatePointStatus,
  listDeliverRecords,
  verifyDeliver,
  listOrders,
  completeOrder,
  stats,
  listUsers,
  setRole,
  listReportedPosts,
  hidePost,
  restorePost,
}
