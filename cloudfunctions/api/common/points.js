const { notFound } = require('./errors')

// 批量阶梯：件数越多，单件分越高，鼓励一次多投
// upTo 为该档件的"累计上限"，per 为该档内每件得分
const DEFAULT_TIERS = [
  { upTo: 3, per: 3 },
  { upTo: 10, per: 4 },
  { upTo: 999, per: 5 },
]

// 与 system_configs.points.rules 合并的默认值（配置缺失时兜底）
const DEFAULT_RULES = {
  deliverBase: 10, // 当日首单保底分（后续投递不再给保底）
  deliverTiers: DEFAULT_TIERS,
  deliverMaxPerRecord: 200,
  deliverDailyCap: 5, // 每人每天最多计分的投递次数
  pickupBase: 20,
  pickupPerKg: 5,
  pickupMaxPerOrder: 100,
}

async function getRules(ctx) {
  try {
    const res = await ctx.db.collection('system_configs').where({ key: 'points.rules' }).limit(1).get()
    const value = res.data[0] && res.data[0].value
    const merged = { ...DEFAULT_RULES, ...(value || {}) }
    if (!Array.isArray(merged.deliverTiers) || !merged.deliverTiers.length) {
      merged.deliverTiers = DEFAULT_TIERS
    }
    return merged
  } catch (e) {
    return { ...DEFAULT_RULES }
  }
}

// 按阶梯累计：例 5 件 = 3×3 + 2×4 = 17 分
function tieredItemPoints(totalItems, tiers) {
  let sum = 0
  let prev = 0
  for (const tier of tiers) {
    const upTo = Number(tier.upTo)
    const per = Number(tier.per) || 0
    if (!isFinite(upTo)) continue
    const upper = Math.min(totalItems, upTo)
    if (upper > prev) {
      sum += (upper - prev) * per
      prev = upper
    }
    if (totalItems <= upTo) break
  }
  return sum
}

/**
 * 社区投递积分
 * @param {number} totalItems 件数
 * @param {object} rules 规则
 * @param {boolean} isFirstToday 是否是当天第一单（决定是否给保底）
 */
function calcDeliverPoints(totalItems, rules, isFirstToday = false) {
  const base = isFirstToday ? Number(rules.deliverBase) || 0 : 0
  const tiers = Array.isArray(rules.deliverTiers) ? rules.deliverTiers : DEFAULT_TIERS
  const raw = base + tieredItemPoints(totalItems, tiers)
  return Math.min(raw, Number(rules.deliverMaxPerRecord) || 200)
}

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

// 当天已发放的投递积分次数（用于判断首单与每日上限）
async function countTodayDeliverLogs(ctx, userId) {
  const startOfDay = new Date()
  startOfDay.setHours(0, 0, 0, 0)
  try {
    const res = await ctx.db
      .collection('points_log')
      .where({ userId, reason: 'deliver', createdAt: ctx.db.command.gte(startOfDay) })
      .count()
    return res.total
  } catch (e) {
    return 0
  }
}

module.exports = {
  DEFAULT_RULES,
  DEFAULT_TIERS,
  getRules,
  tieredItemPoints,
  calcDeliverPoints,
  calcPickupPoints,
  grantPoints,
  countTodayDeliverLogs,
}
