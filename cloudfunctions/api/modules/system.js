// 公共配置读取（前端只读，不暴露敏感项）
const { notFound } = require('../common/errors')

const PUBLIC_KEYS = [
  'points.rules',
  'deliver.categories',
  'home.marquee',
  'home.donateGuide',
  'home.forbiddenItems',
  'switch.community',
]

async function publicConfig(ctx, payload = {}) {
  const keys = Array.isArray(payload.keys) && payload.keys.length ? payload.keys : PUBLIC_KEYS
  const res = await ctx.db
    .collection('system_configs')
    .where({ key: ctx._.in(keys) })
    .limit(50)
    .get()

  return (res.data || []).reduce((map, item) => {
    map[item.key] = item.value
    return map
  }, {})
}

module.exports = { publicConfig }
