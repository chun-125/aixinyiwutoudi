const { notFound } = require('./errors')

// 与 system_configs.points.rules 合并的默认值（配置缺失时兜底）
const DEFAULT_RULES = {
  deliverBase: 10,
  deliverPerItem: 2,
  deliverMaxPerRecord: 60,
  deliverDailyCap: 5,
  pickupBase: 20,
  pickupPerKg: 5,
  pickupMaxPerOrder: 100,
}

async function getRules(ctx) {
  try {
    const res = await ctx.db.collection('system_configs').where({ key: 'points.rules' }).limit(1).get()
    const value = res.data[0] && res.data[0].value
    return { ...DEFAULT_RULES, ...(value || {}) }
  } catch (e) {
    return { ...DEFAULT_RULES }
  }
}

const calcDeliverPoints = (totalItems, rules) =>
  Math.min(rules.deliverBase + rules.deliverPerItem * totalItems, rules.deliverMaxPerRecord)

const calcPickupPoints = (weightKg, rules) =>
  Math.min(rules.pickupBase + rules.pickupPerKg * Math.ceil(weightKg || 0), rules.pickupMaxPerOrder)

/**
 * 发放积分（幂等）
 * 流水 _id 用 `${refType}_${refId}` 确定性生成，重复调用不会重复加分
 */
async function grantPoints(ctx, { userId, change, reason, refType, refId, remark = '' }) {
  const logId = `${refType}_${refId}`

  let existing = null
  try {
    const res = await ctx.db.collection('points_log').doc(logId).get()
    existing = res.data
  } catch (e) {
    existing = null
  }
  if (existing) {
    return { granted: false, duplicate: true, points: existing.change, balance: existing.balanceAfter }
  }

  const userRes = await ctx.db.collection('users').where({ _openid: userId }).limit(1).get()
  const user = userRes.data[0]
  if (!user) throw notFound('用户不存在，无法发放积分')

  const balanceAfter = (user.points || 0) + change

  await ctx.db.collection('points_log').add({
    data: {
      _id: logId,
      userId,
      change,
      balanceAfter,
      reason,
      refType,
      refId,
      remark,
      createdAt: ctx.db.serverDate(),
    },
  })

  await ctx.db
    .collection('users')
    .doc(user._id)
    .update({ data: { points: ctx._.inc(change), updatedAt: ctx.db.serverDate() } })

  return { granted: true, duplicate: false, points: change, balance: balanceAfter }
}

module.exports = { DEFAULT_RULES, getRules, calcDeliverPoints, calcPickupPoints, grantPoints }
