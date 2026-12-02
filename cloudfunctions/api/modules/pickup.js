const { requireUser } = require('../common/auth')
const { badRequest, notFound, conflict } = require('../common/errors')
const { ORDER_STATUS, TIME_SLOTS } = require('../common/enums')

const DATE_STR = () => {
  const d = new Date(Date.now() + 8 * 3600 * 1000)
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(
    d.getUTCDate()
  ).padStart(2, '0')}`
}
const rand4 = () => String(Math.floor(1000 + Math.random() * 9000))

const toYmd = (d) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(
    x.getDate()
  ).padStart(2, '0')}`
}

async function create(ctx, payload = {}) {
  const user = await requireUser(ctx)

  const contactName = String(payload.contactName || '').trim()
  const contactPhone = String(payload.contactPhone || '').trim()
  const region = Array.isArray(payload.region) ? payload.region.filter(Boolean) : []
  const address = String(payload.address || '').trim()
  const expectDate = String(payload.expectDate || '')
  const expectSlot = String(payload.expectSlot || '')
  const clothesDesc = String(payload.clothesDesc || '').slice(0, 200)
  const estimatedWeight = Number(payload.estimatedWeight) || 0
  const photos = Array.isArray(payload.photos) ? payload.photos.slice(0, 3) : []

  if (!contactName || contactName.length > 10) throw badRequest('请填写联系人姓名（10 字以内）')
  if (!/^1[3-9]\d{9}$/.test(contactPhone)) throw badRequest('手机号格式不正确')
  if (region.length < 2) throw badRequest('请选择所在地区')
  if (address.length < 5 || address.length > 100) throw badRequest('请填写详细地址（5-100 字）')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expectDate)) throw badRequest('请选择上门日期')
  if (!TIME_SLOTS.includes(expectSlot)) throw badRequest('请选择上门时段')

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const picked = new Date(`${expectDate}T00:00:00`)
  const maxDate = new Date(today.getTime() + 7 * 24 * 3600 * 1000)
  if (isNaN(picked.getTime()) || picked < today || picked > maxDate) {
    throw badRequest('上门日期需在今天至 7 天内')
  }

  if (!payload.clientRequestId) throw badRequest('缺少请求标识')
  const dup = await ctx.db
    .collection('pickup_orders')
    .where({ _openid: ctx.openid, clientRequestId: payload.clientRequestId })
    .limit(1)
    .get()
  if (dup.data.length) {
    return { orderNo: dup.data[0].orderNo, status: dup.data[0].status, duplicate: true }
  }

  const now = ctx.db.serverDate()
  const orderNo = `SQ${DATE_STR()}${rand4()}`

  const data = {
    _openid: ctx.openid,
    userId: ctx.openid,
    orderNo,
    contactName,
    contactPhone,
    region,
    address,
    expectDate,
    expectSlot,
    clothesDesc,
    estimatedWeight,
    photos,
    status: ORDER_STATUS.PENDING,
    recyclerId: '',
    acceptedAt: null,
    completedAt: null,
    cancelledAt: null,
    cancelReason: '',
    actualWeightKg: 0,
    points: 0,
    clientRequestId: payload.clientRequestId,
    createdAt: now,
    updatedAt: now,
    deleted: false,
  }

  if (isFinite(Number(payload.latitude)) && isFinite(Number(payload.longitude))) {
    data.latitude = Number(payload.latitude)
    data.longitude = Number(payload.longitude)
    data.location = ctx.db.Geo.Point(Number(payload.longitude), Number(payload.latitude))
  }

  await ctx.db.collection('pickup_orders').add({ data })

  return { orderNo, status: ORDER_STATUS.PENDING, duplicate: false }
}

async function list(ctx, payload = {}) {
  await requireUser(ctx)
  const pageSize = Math.min(Number(payload.pageSize) || 10, 20)
  const skip = Math.max(Number(payload.page) || 0, 0) * pageSize
  const where = { _openid: ctx.openid, deleted: false }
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
      status: o.status,
      points: o.points || 0,
      createdAt: o.createdAt,
    })),
    hasMore: res.data.length === pageSize,
  }
}

async function detail(ctx, payload = {}) {
  await requireUser(ctx)
  if (!payload.orderNo) throw badRequest('缺少订单号')
  const res = await ctx.db
    .collection('pickup_orders')
    .where({ orderNo: payload.orderNo, _openid: ctx.openid })
    .limit(1)
    .get()
  const order = res.data[0]
  if (!order) throw notFound('订单不存在')
  return order
}

async function cancel(ctx, payload = {}) {
  const user = await requireUser(ctx)
  if (!payload.orderNo) throw badRequest('缺少订单号')

  const res = await ctx.db
    .collection('pickup_orders')
    .where({ orderNo: payload.orderNo, _openid: ctx.openid })
    .limit(1)
    .get()
  const order = res.data[0]
  if (!order) throw notFound('订单不存在')
  if (order.status !== ORDER_STATUS.PENDING) throw conflict('当前订单状态不可取消')

  await ctx.db
    .collection('pickup_orders')
    .doc(order._id)
    .update({
      data: {
        status: ORDER_STATUS.CANCELLED,
        cancelReason: String(payload.reason || '用户取消').slice(0, 100),
        cancelledAt: ctx.db.serverDate(),
        updatedAt: ctx.db.serverDate(),
      },
    })

  return { ok: true }
}

module.exports = { create, list, detail, cancel }
