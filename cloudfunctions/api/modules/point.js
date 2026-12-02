const { requireUser } = require('../common/auth')
const { badRequest, notFound } = require('../common/errors')
const { APPLY_TYPE, AUDIT_STATUS, POINT_STATUS } = require('../common/enums')

const EARTH_R = 6371000 // 米

// 球面距离（米），仅在没有地理索引时作为降级方案
function haversine(lat1, lng1, lat2, lng2) {
  const rad = (x) => (x * Math.PI) / 180
  const dLat = rad(lat2 - lat1)
  const dLng = rad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
  return EARTH_R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

const toCard = (p) => ({
  _id: p._id,
  name: p.name,
  address: p.address,
  communityName: p.communityName || '',
  latitude: p.latitude,
  longitude: p.longitude,
  distanceM: Math.round(p.distanceM || 0),
  pointStatus: p.pointStatus,
  ratingAvg: p.ratingAvg || 0,
  ratingCount: p.ratingCount || 0,
  openTimeText: (p.openTime && p.openTime.text) || '',
  cover: (p.photos && p.photos[0]) || '',
  facilities: p.facilities || [],
})

/**
 * 附近点位：优先 geoNear（需要地理位置索引），失败则降级为全量取回后本地计算距离
 */
async function nearby(ctx, payload = {}) {
  const lat = Number(payload.lat)
  const lng = Number(payload.lng)
  if (!isFinite(lat) || !isFinite(lng)) throw badRequest('缺少定位坐标')

  const radius = Math.min(Number(payload.radius) || 5000, 50000)
  const pageSize = Math.min(Number(payload.pageSize) || 10, 20)
  const keyword = String(payload.keyword || '').trim()

  const where = { auditStatus: AUDIT_STATUS.APPROVED, deleted: false }
  if (payload.pointStatus) where.pointStatus = payload.pointStatus

  let list = []
  let source = 'geoNear'

  try {
    const res = await ctx.db
      .collection('delivery_points')
      .aggregate()
      .geoNear({
        distanceField: 'distanceM',
        spherical: true,
        near: ctx.db.Geo.Point(lng, lat),
        maxDistance: radius,
        query: where,
      })
      .limit(100)
      .end()
    list = res.list || []
  } catch (e) {
    // 未建地理位置索引时走这里，保证功能可用
    source = 'fallback'
    const res = await ctx.db.collection('delivery_points').where(where).limit(100).get()
    list = res.data
      .map((p) => ({
        ...p,
        distanceM: haversine(lat, lng, p.latitude, p.longitude),
      }))
      .filter((p) => p.distanceM <= radius)
  }

  if (keyword) {
    const safe = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(safe, 'i')
    list = list.filter(
      (p) => re.test(p.name || '') || re.test(p.address || '') || re.test(p.communityName || '')
    )
  }

  list.sort((a, b) => (a.distanceM || 0) - (b.distanceM || 0))

  return {
    list: list.slice(0, pageSize).map(toCard),
    total: list.length,
    source,
  }
}

async function detail(ctx, payload = {}) {
  if (!payload.pointId) throw badRequest('缺少点位 ID')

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

  let reviews = []
  try {
    const res = await ctx.db
      .collection('point_reviews')
      .where({ pointId: payload.pointId, status: 'visible' })
      .orderBy('createdAt', 'desc')
      .limit(3)
      .get()
    reviews = res.data.map((r) => ({
      rating: r.rating,
      content: r.content || '',
      userNickName: r.userNickName || '匿名用户',
      createdAt: r.createdAt,
    }))
  } catch (e) {
    reviews = []
  }

  let myReview = null
  if (ctx.openid) {
    const today = new Date()
    const ymd = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(
      today.getDate()
    ).padStart(2, '0')}`
    const id = `${payload.pointId}_${ctx.openid}_${ymd}`
    try {
      const res = await ctx.db.collection('point_reviews').doc(id).get()
      myReview = res.data || null
    } catch (e) {
      myReview = null
    }
  }

  return {
    _id: point._id,
    name: point.name,
    address: point.address,
    communityName: point.communityName || '',
    latitude: point.latitude,
    longitude: point.longitude,
    pointStatus: point.pointStatus,
    code: point.code,
    photos: point.photos || [],
    openTime: point.openTime || {},
    capacity: point.capacity || 0,
    currentLoad: point.currentLoad || 0,
    contactPhone: point.contactPhone || '',
    facilities: point.facilities || [],
    ratingAvg: point.ratingAvg || 0,
    ratingCount: point.ratingCount || 0,
    lastReportAt: point.lastReportAt || null,
    reviews,
    myReview: myReview ? { rating: myReview.rating, content: myReview.content } : null,
    canReview: !!ctx.openid && !myReview,
  }
}

/**
 * 提交点位申请：新增 / 纠错 / 状态反馈
 */
async function createApply(ctx, payload = {}) {
  const user = await requireUser(ctx)
  const type = payload.type || APPLY_TYPE.NEW
  if (!Object.values(APPLY_TYPE).includes(type)) throw badRequest('申请类型不正确')

  const photos = Array.isArray(payload.photos) ? payload.photos.slice(0, 3) : []
  const description = String(payload.description || '').slice(0, 200)

  let targetPointId = ''
  let body = {}

  if (type === APPLY_TYPE.NEW) {
    const p = payload.payload || {}
    const name = String(p.name || '').trim()
    const address = String(p.address || '').trim()
    const lat = Number(p.latitude)
    const lng = Number(p.longitude)
    if (name.length < 2 || name.length > 30) throw badRequest('点位名称需为 2-30 个字')
    if (address.length < 5 || address.length > 100) throw badRequest('地址需为 5-100 个字')
    if (!isFinite(lat) || !isFinite(lng)) throw badRequest('请在地图上选择点位位置')
    body = {
      name,
      address,
      communityName: String(p.communityName || '').slice(0, 20),
      latitude: lat,
      longitude: lng,
      contactPhone: String(p.contactPhone || '').slice(0, 20),
      openTimeText: String(p.openTimeText || '').slice(0, 40),
    }
  } else {
    targetPointId = String(payload.targetPointId || '')
    if (!targetPointId) throw badRequest('缺少目标点位')
    let point = null
    try {
      const res = await ctx.db.collection('delivery_points').doc(targetPointId).get()
      point = res.data
    } catch (e) {
      throw notFound('点位不存在')
    }
    if (!point) throw notFound('点位不存在')

    if (type === APPLY_TYPE.STATUS_REPORT) {
      const status = payload.payload && payload.payload.pointStatus
      if (!Object.values(POINT_STATUS).includes(status)) throw badRequest('状态值不正确')
      body = { pointStatus: status, note: String((payload.payload && payload.payload.note) || '').slice(0, 100) }
    } else {
      body = Object.assign({}, payload.payload || {})
      delete body.code
      delete body.auditStatus
    }
  }

  const now = ctx.db.serverDate()
  const res = await ctx.db.collection('point_apply').add({
    data: {
      _openid: ctx.openid,
      type,
      targetPointId,
      payload: body,
      photos,
      description,
      contactPhone: user.phone || '',
      status: AUDIT_STATUS.PENDING,
      reviewerId: '',
      reviewComment: '',
      reviewedAt: null,
      resultPointId: '',
      source: payload.source || 'app',
      createdAt: now,
      updatedAt: now,
      deleted: false,
    },
  })

  return { applyId: res._id, status: AUDIT_STATUS.PENDING }
}

async function myApplies(ctx, payload = {}) {
  await requireUser(ctx)
  const pageSize = Math.min(Number(payload.pageSize) || 10, 20)
  const skip = Math.max(Number(payload.page) || 0, 0) * pageSize

  const res = await ctx.db
    .collection('point_apply')
    .where({ _openid: ctx.openid })
    .orderBy('createdAt', 'desc')
    .skip(skip)
    .limit(pageSize)
    .get()

  return {
    list: res.data.map((a) => ({
      _id: a._id,
      type: a.type,
      name: (a.payload && a.payload.name) || '',
      address: (a.payload && a.payload.address) || '',
      status: a.status,
      reviewComment: a.reviewComment || '',
      createdAt: a.createdAt,
    })),
    hasMore: res.data.length === pageSize,
  }
}

/**
 * 生成点位小程序码（需要小程序已发布；未发布会失败，前端降级为手输码）
 */
async function getQRCode(ctx, payload = {}) {
  await requireUser(ctx)
  if (!payload.pointId) throw badRequest('缺少点位 ID')

  const res = await ctx.db.collection('delivery_points').doc(payload.pointId).get()
  const point = res.data
  if (!point) throw notFound('点位不存在')
  if (point.qrFileID) return { fileID: point.qrFileID, cached: true }

  const wxRes = await ctx.cloud.openapi.wxacode.getUnlimited({
    scene: point.code,
    page: 'pages/community/deliver/deliver',
    checkPath: false,
    envVersion: 'release',
  })

  const upload = await ctx.cloud.uploadFile({
    cloudPath: `point/qr/${point._id}.png`,
    fileContent: wxRes.buffer,
  })

  await ctx.db
    .collection('delivery_points')
    .doc(point._id)
    .update({ data: { qrFileID: upload.fileID, updatedAt: ctx.db.serverDate() } })

  return { fileID: upload.fileID, cached: false }
}

module.exports = { nearby, detail, createApply, myApplies, getQRCode }
