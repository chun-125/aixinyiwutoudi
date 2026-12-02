const { COLLECTIONS, SEED_CONFIGS, SEED_POINTS, ADMIN_OPENIDS } = require('../config')
const { USER_ROLE } = require('./enums')

// 投递码字符集：去掉容易混淆的 0/O/1/I
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function randomCode(len = 6) {
  let s = ''
  for (let i = 0; i < len; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
  return s
}

// 生成一个未被占用的投递码
async function nextPointCode(ctx) {
  for (let i = 0; i < 20; i++) {
    const code = randomCode(6)
    const res = await ctx.db.collection('delivery_points').where({ code }).limit(1).get()
    if (!res.data.length) return code
  }
  throw new Error('投递码生成失败')
}

// 集合不存在时创建；已存在会抛错，忽略即可
async function ensureCollections(ctx) {
  const created = []
  for (const name of COLLECTIONS) {
    try {
      await ctx.db.createCollection(name)
      created.push(name)
    } catch (e) {
      // 已存在，忽略
    }
  }
  return created
}

async function isInitialized(ctx) {
  try {
    const res = await ctx.db
      .collection('system_configs')
      .where({ key: 'db.initialized' })
      .limit(1)
      .get()
    return res.data.length > 0
  } catch (e) {
    return false
  }
}

async function setConfig(ctx, key, value, group = 'system', description = '') {
  let exist = null
  try {
    const res = await ctx.db.collection('system_configs').where({ key }).limit(1).get()
    exist = res.data[0] || null
  } catch (e) {
    exist = null
  }
  if (exist) {
    await ctx.db
      .collection('system_configs')
      .doc(exist._id)
      .update({ data: { value, updatedAt: ctx.db.serverDate() } })
    return 'updated'
  }
  await ctx.db.collection('system_configs').add({
    data: { key, value, group, description, createdAt: ctx.db.serverDate(), updatedAt: ctx.db.serverDate() },
  })
  return 'created'
}

async function seedConfigs(ctx) {
  for (const item of SEED_CONFIGS) {
    let exist = null
    try {
      const res = await ctx.db.collection('system_configs').where({ key: item.key }).limit(1).get()
      exist = res.data[0] || null
    } catch (e) {
      exist = null
    }
    // 已存在则不覆盖，避免把运营改过的文案冲掉
    if (exist) continue
    await ctx.db.collection('system_configs').add({
      data: {
        key: item.key,
        value: item.value,
        group: item.group,
        description: item.description,
        createdAt: ctx.db.serverDate(),
        updatedAt: ctx.db.serverDate(),
      },
    })
  }
}

async function seedPoints(ctx) {
  const count = await ctx.db.collection('delivery_points').count()
  if (count.total > 0) return 0

  let n = 0
  for (const p of SEED_POINTS) {
    await ctx.db.collection('delivery_points').add({
      data: {
        name: p.name,
        address: p.address,
        communityName: p.communityName,
        location: ctx.db.Geo.Point(p.lng, p.lat),
        latitude: p.lat,
        longitude: p.lng,
        province: '贵州省',
        city: '贵阳市',
        district: '',
        photos: [],
        openTime: { weekdays: [1, 2, 3, 4, 5, 6, 7], text: p.openTimeText },
        capacity: 100,
        currentLoad: p.currentLoad,
        pointStatus: p.pointStatus,
        auditStatus: 'approved',
        code: randomCode(6),
        qrFileID: '',
        ownerType: 'platform',
        ownerId: '',
        ownerName: '公益回收点',
        contactPhone: '',
        facilities: [],
        ratingAvg: 0,
        ratingCount: 0,
        lastReportAt: null,
        rejectReason: '',
        createdBy: 'system',
        createdAt: ctx.db.serverDate(),
        updatedAt: ctx.db.serverDate(),
        deleted: false,
      },
    })
    n++
  }
  return n
}

// 把配置里的引导管理员角色补上（只升不降，不覆盖已有 role）
async function ensureAdmins(ctx) {
  const result = []
  for (const openid of ADMIN_OPENIDS) {
    try {
      const res = await ctx.db.collection('users').where({ _openid: openid }).limit(1).get()
      const user = res.data[0]
      if (!user) {
        result.push({ openid, action: 'pending' }) // 该用户还没登录过，等他第一次进入
        continue
      }
      if (user.role !== USER_ROLE.OPERATOR) {
        await ctx.db
          .collection('users')
          .doc(user._id)
          .update({ data: { role: USER_ROLE.OPERATOR, updatedAt: ctx.db.serverDate() } })
        result.push({ openid, action: 'granted' })
      } else {
        result.push({ openid, action: 'already' })
      }
    } catch (e) {
      result.push({ openid, action: 'error', error: e.message })
    }
  }
  return result
}

/**
 * 幂等初始化：建集合 → 种子配置 → 种子点位 → 标记已初始化
 * 重复调用安全；force=true 时重新补种子（仍不覆盖已有 key/点位）
 */
async function ensureInit(ctx, { force = false } = {}) {
  // 先判断是否已初始化：已初始化时只补管理员角色，避免每次冷启动都尝试建集合
  const initialized = await isInitialized(ctx)
  if (initialized && !force) {
    const admins = await ensureAdmins(ctx)
    return { created: [], initialized: false, admins }
  }

  const created = await ensureCollections(ctx)
  await seedConfigs(ctx)
  const seededPoints = await seedPoints(ctx)
  await setConfig(ctx, 'db.initialized', { at: Date.now() }, 'system', '数据库初始化标记')
  const admins = await ensureAdmins(ctx)

  return { created, initialized: true, seededPoints, admins }
}

module.exports = {
  ensureInit,
  ensureCollections,
  isInitialized,
  setConfig,
  ensureAdmins,
  nextPointCode,
  randomCode,
}
