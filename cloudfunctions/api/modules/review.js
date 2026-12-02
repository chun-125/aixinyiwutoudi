const { requireUser } = require('../common/auth')
const { badRequest, conflict, notFound, AppError } = require('../common/errors')
const { AUDIT_STATUS, CONTENT_STATUS } = require('../common/enums')

const ymd = () => {
  const d = new Date(Date.now() + 8 * 3600 * 1000)
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(
    d.getUTCDate()
  ).padStart(2, '0')}`
}

/**
 * 提交评价：每人每点位每天 1 条，_id 确定性生成
 */
async function create(ctx, payload = {}) {
  const user = await requireUser(ctx)
  const pointId = String(payload.pointId || '')
  if (!pointId) throw badRequest('缺少点位 ID')

  const rating = Number(payload.rating)
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw badRequest('评分需为 1-5 星')

  const content = String(payload.content || '').trim()
  if (content.length > 200) throw badRequest('评价内容不能超过 200 字')
  const photos = Array.isArray(payload.photos) ? payload.photos.slice(0, 3) : []

  let point = null
  try {
    const res = await ctx.db.collection('delivery_points').doc(pointId).get()
    point = res.data
  } catch (e) {
    throw notFound('点位不存在')
  }
  if (!point || point.auditStatus !== AUDIT_STATUS.APPROVED) throw notFound('点位不存在')

  const reviewId = `${pointId}_${ctx.openid}_${ymd()}`

  let exists = null
  try {
    const res = await ctx.db.collection('point_reviews').doc(reviewId).get()
    exists = res.data
  } catch (e) {
    if (e instanceof AppError) throw e
    exists = null
  }
  if (exists) throw conflict('今天已经评价过这个点位了')

  await ctx.db.collection('point_reviews').add({
    data: {
      _id: reviewId,
      pointId,
      userId: ctx.openid,
      userNickName: user.nickName || '匿名用户',
      userAvatar: user.avatarUrl || '',
      rating,
      content,
      photos,
      status: CONTENT_STATUS.VISIBLE,
      reply: null,
      createdAt: ctx.db.serverDate(),
      deleted: false,
    },
  })

  const count = point.ratingCount || 0
  const avg = point.ratingAvg || 0
  const newCount = count + 1
  const newAvg = Number(((avg * count + rating) / newCount).toFixed(2))

  await ctx.db
    .collection('delivery_points')
    .doc(pointId)
    .update({ data: { ratingAvg: newAvg, ratingCount: newCount, updatedAt: ctx.db.serverDate() } })

  return { ok: true, ratingAvg: newAvg, ratingCount: newCount }
}

async function list(ctx, payload = {}) {
  if (!payload.pointId) throw badRequest('缺少点位 ID')
  const pageSize = Math.min(Number(payload.pageSize) || 10, 20)
  const skip = Math.max(Number(payload.page) || 0, 0) * pageSize

  const res = await ctx.db
    .collection('point_reviews')
    .where({ pointId: payload.pointId, status: CONTENT_STATUS.VISIBLE, deleted: false })
    .orderBy('createdAt', 'desc')
    .skip(skip)
    .limit(pageSize)
    .get()

  return {
    list: res.data.map((r) => ({
      rating: r.rating,
      content: r.content || '',
      userNickName: r.userNickName || '匿名用户',
      userAvatar: r.userAvatar || '',
      reply: r.reply || null,
      createdAt: r.createdAt,
    })),
    hasMore: res.data.length === pageSize,
  }
}

module.exports = { create, list }
