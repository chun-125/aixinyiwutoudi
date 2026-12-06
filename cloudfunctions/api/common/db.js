const { COLLECTIONS, SEED_CONFIGS, SEED_POINTS, ADMIN_OPENIDS } = require('../config')
const { USER_ROLE } = require('./enums')
const { DEFAULT_TIERS } = require('./points')

// 升级历史配置：老版本的 points.rules 没有批量阶梯，这里补齐一次
async function upgradeConfigs(ctx) {
  try {
    const res = await ctx.db.collection('system_configs').where({ key: 'points.rules' }).limit(1).get()
    const doc = res.data[0]
    if (!doc) return false
    const v = doc.value || {}
    if (Array.isArray(v.deliverTiers) && v.deliverTiers.length) return false

    const next = {
      deliverBase: v.deliverBase === undefined ? 10 : v.deliverBase,
      deliverTiers: DEFAULT_TIERS,
      deliverMaxPerRecord: 200,
      deliverDailyCap: v.deliverDailyCap === undefined ? 5 : v.deliverDailyCap,
      pickupBase: v.pickupBase === undefined ? 20 : v.pickupBase,
      pickupPerKg: v.pickupPerKg === undefined ? 5 : v.pickupPerKg,
      pickupMaxPerOrder: v.pickupMaxPerOrder === undefined ? 100 : v.pickupMaxPerOrder,
    }

    await ctx.db
      .collection('system_configs')
      .doc(doc._id)
      .update({ data: { value: next, updatedAt: ctx.db.serverDate() } })
    return true
  } catch (e) {
    return false
  }
}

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

// 管理员名单：优先读配置（可在控制台维护），缺失时用代码里的初始名单
async function getAdminOpenids(ctx) {
  try {
    const res = await ctx.db.collection('system_configs').where({ key: 'admin.openids' }).limit(1).get()
    const list = res.data[0] && res.data[0].value
    if (Array.isArray(list) && list.length) return list
  } catch (e) {
    // 读不到就用兜底
  }
  return ADMIN_OPENIDS
}

// 把某个 openid 追加进管理员名单（自动去重）
async function appendAdminOpenid(ctx, openid) {
  if (!openid) return
  try {
    const res = await ctx.db.collection('system_configs').where({ key: 'admin.openids' }).limit(1).get()
    const doc = res.data[0]
    const list = (doc && Array.isArray(doc.value)) ? doc.value.slice() : ADMIN_OPENIDS.slice()
    if (list.includes(openid)) return
    list.push(openid)
    if (doc) {
      await ctx.db
        .collection('system_configs')
        .doc(doc._id)
        .update({ data: { value: list, updatedAt: ctx.db.serverDate() } })
    } else {
      await ctx.db.collection('system_configs').add({
        data: {
          key: 'admin.openids',
          value: list,
          group: 'system',
          description: '管理员 openid 名单',
          createdAt: ctx.db.serverDate(),
          updatedAt: ctx.db.serverDate(),
        },
      })
    }
  } catch (e) {
    // 失败不影响主流程
  }
}

// 把配置里的引导管理员角色补上（只升不降，不覆盖其他角色）
async function ensureAdmins(ctx) {
  const result = []
  const openids = await getAdminOpenids(ctx)
  for (const openid of openids) {
    try {
      const res = await ctx.db.collection('users').where({ _openid: openid }).limit(5).get()
      if (!res.data.length) {
        result.push({ openid, action: 'pending' }) // 该用户还没登录过，等他第一次进入
        continue
      }
      const hasAdmin = res.data.some((u) => u.role === USER_ROLE.OPERATOR && u.deleted !== true)
      if (!hasAdmin) {
        await ctx.db
          .collection('users')
          .where({ _openid: openid })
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

// 修复历史脏数据：补 deleted/role/createdAt，合并同一 openid 的重复记录
async function normalizeUsers(ctx) {
  const result = { patched: 0, deduped: 0 }
  let res
  try {
    res = await ctx.db.collection('users').limit(100).get()
  } catch (e) {
    return result
  }

  const users = res.data || []
  const score = (u) => (u.lastLoginAt ? new Date(u.lastLoginAt).getTime() : 0)

  // 同一 openid 保留"最近登录"的那条
  const keeper = {}
  for (const u of users) {
    if (!u._openid) continue
    const cur = keeper[u._openid]
    if (!cur || score(u) > score(cur)) keeper[u._openid] = u
  }

  for (const u of users) {
    const patch = {}
    if (u.deleted === undefined) patch.deleted = false
    if (!u.role) patch.role = USER_ROLE.USER
    if (!u.createdAt) patch.createdAt = u.createTime || new Date()

    if (u._openid && keeper[u._openid] && keeper[u._openid]._id !== u._id && u.deleted !== true) {
      patch.deleted = true
      result.deduped++
    }

    if (Object.keys(patch).length) {
      try {
        await ctx.db.collection('users').doc(u._id).update({ data: patch })
        result.patched++
      } catch (e) {
        // 单条失败不影响整体
      }
    }
  }

  return result
}

// 历史数据里的中文状态值 → 英文枚举
const AUDIT_STATUS_MAP = {
  待审核: 'pending',
  通过: 'approved',
  已通过: 'approved',
  已驳回: 'rejected',
  驳回: 'rejected',
}
const POINT_STATUS_MAP = {
  正常: 'normal',
  可投递: 'normal',
  满箱: 'full',
  已满箱: 'full',
  维护中: 'maintenance',
  已关闭: 'closed',
}

// 修复历史点位：中文状态 → 英文枚举，补齐 deleted/code/location 等缺失字段
async function normalizePoints(ctx) {
  const result = { scanned: 0, patched: 0 }
  let res
  try {
    res = await ctx.db.collection('delivery_points').limit(100).get()
  } catch (e) {
    return result
  }

  const list = res.data || []
  result.scanned = list.length

  for (const p of list) {
    const patch = {}
    if (p.deleted === undefined) patch.deleted = false

    const audit = p.auditStatus !== undefined ? p.auditStatus : p.status
    if (audit === undefined) patch.auditStatus = 'approved'
    else if (AUDIT_STATUS_MAP[audit]) patch.auditStatus = AUDIT_STATUS_MAP[audit]
    else if (!['pending', 'approved', 'rejected'].includes(audit)) patch.auditStatus = 'approved'

    if (p.pointStatus === undefined) patch.pointStatus = 'normal'
    else if (POINT_STATUS_MAP[p.pointStatus]) patch.pointStatus = POINT_STATUS_MAP[p.pointStatus]

    if (!p.code) patch.code = await nextPointCode(ctx)
    if (p.location === undefined && isFinite(p.latitude) && isFinite(p.longitude)) {
      patch.location = ctx.db.Geo.Point(Number(p.longitude), Number(p.latitude))
    }
    if (p.ratingAvg === undefined) patch.ratingAvg = 0
    if (p.ratingCount === undefined) patch.ratingCount = 0
    if (p.currentLoad === undefined) patch.currentLoad = 0
    if (p.communityName === undefined) patch.communityName = ''
    if (p.photos === undefined) patch.photos = []
    if (p.openTime === undefined) patch.openTime = { weekdays: [1, 2, 3, 4, 5, 6, 7], text: '' }
    if (p.ownerType === undefined) patch.ownerType = 'platform'
    if (p.createdAt === undefined) patch.createdAt = p.createTime || new Date()

    if (Object.keys(patch).length) {
      patch.updatedAt = ctx.db.serverDate()
      try {
        await ctx.db.collection('delivery_points').doc(p._id).update({ data: patch })
        result.patched++
      } catch (e) {
        // 单条失败不影响其他记录
      }
    }
  }

  return result
}

// 修复历史帖子：补 authorId / authorSnapshot / status / 计数等字段
async function normalizePosts(ctx) {
  const result = { scanned: 0, patched: 0 }
  let res
  try {
    res = await ctx.db.collection('community_posts').limit(100).get()
  } catch (e) {
    return result
  }

  const list = res.data || []
  result.scanned = list.length

  for (const p of list) {
    const patch = {}
    if (!p.authorId && p._openid) patch.authorId = p._openid
    if (!p.authorSnapshot) {
      patch.authorSnapshot = { nickName: p.nickName || '匿名用户', avatarUrl: p.avatarUrl || '' }
    }
    if (!p.status) patch.status = 'visible'
    if (p.deleted === undefined) patch.deleted = false
    if (p.likeCount === undefined) patch.likeCount = 0
    if (p.commentCount === undefined) patch.commentCount = 0
    if (p.reportCount === undefined) patch.reportCount = 0
    if (!p.images) patch.images = []
    if (!p.createdAt) patch.createdAt = p.createTime || new Date()

    if (Object.keys(patch).length) {
      try {
        await ctx.db.collection('community_posts').doc(p._id).update({ data: patch })
        result.patched++
      } catch (e) {
        // 单条失败不影响整体
      }
    }
  }

  return result
}

/**
 * 幂等初始化：建集合 → 种子配置 → 种子点位 → 标记已初始化
 * 重复调用安全；force=true 时重新补种子（仍不覆盖已有 key/点位）
 */
async function ensureInit(ctx, { force = false } = {}) {
  // 先判断是否已初始化：已初始化时只做数据修复与管理员补齐
  const initialized = await isInitialized(ctx)
  if (initialized && !force) {
    // 已初始化也要补建集合：后续新增的集合（评论/点赞/举报）需要在此创建
    // createCollection 对已存在的集合会抛错，内部已忽略
    const created = await ensureCollections(ctx)
    // 补齐后来新增的配置键（只补缺失的，不覆盖已有值）
    await seedConfigs(ctx)
    await upgradeConfigs(ctx)
    const normalized = await normalizeUsers(ctx)
    const points = await normalizePoints(ctx)
    const posts = await normalizePosts(ctx)
    const admins = await ensureAdmins(ctx)
    return { created, initialized: false, normalized, points, posts, admins }
  }

  const created = await ensureCollections(ctx)
  await seedConfigs(ctx)
  const seededPoints = await seedPoints(ctx)
  await setConfig(ctx, 'db.initialized', { at: Date.now() }, 'system', '数据库初始化标记')
  const normalized = await normalizeUsers(ctx)
  const points = await normalizePoints(ctx)
  const posts = await normalizePosts(ctx)
  const admins = await ensureAdmins(ctx)

  return { created, initialized: true, seededPoints, normalized, points, posts, admins }
}

module.exports = {
  ensureInit,
  ensureCollections,
  isInitialized,
  setConfig,
  ensureAdmins,
  getAdminOpenids,
  appendAdminOpenid,
  normalizeUsers,
  normalizePoints,
  normalizePosts,
  upgradeConfigs,
  nextPointCode,
  randomCode,
}
