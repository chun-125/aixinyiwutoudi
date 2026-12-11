// 业务配置：集合清单、种子数据、引导管理员

// 引导管理员名单（兜底用）
// 实际名单请维护在数据库 system_configs['admin.openids']，代码里不写死 openid
// 首次启动且系统没有管理员时，会由 bootstrap.firstUserAdmin 自动提升首个用户
const ADMIN_OPENIDS = []

// 云环境 ID（仅用于日志提示，实际由 DYNAMIC_CURRENT_ENV 决定）
const ENV_ID = 'cloud1-0gjs36z49a1ec9c4'

// 需要自动创建的集合
const COLLECTIONS = [
  'users',
  'delivery_points',
  'point_apply',
  'deliver_records',
  'pickup_orders',
  'points_log',
  'point_reviews',
  'community_posts',
  'post_comments',
  'post_likes',
  'post_reports',
  'system_configs',
]

// 系统配置种子（key 已存在则不覆盖）
const SEED_CONFIGS = [
  {
    key: 'home.marquee',
    group: 'home',
    description: '首页滚动公告',
    value: '把闲置衣物，送到真正需要它的人手里',
  },
  {
    key: 'home.donateGuide',
    group: 'home',
    description: '捐赠须知',
    value: '请将衣物清洗干净、晾干后装袋；鞋类请成对捆扎；投递前可在小程序内查看点位状态。',
  },
  {
    key: 'home.forbiddenItems',
    group: 'home',
    description: '禁投说明',
    value: '破损严重、明显污渍、贴身内衣、潮湿发霉的衣物不可投递。',
  },
  {
    key: 'points.rules',
    group: 'points',
    description: '积分规则',
    value: {
      deliverBase: 10, // 当日首单保底分（当日后续投递不再给保底）
      deliverTiers: [
        { upTo: 3, per: 3 },
        { upTo: 10, per: 4 },
        { upTo: 999, per: 5 },
      ],
      deliverMaxPerRecord: 200, // 单次封顶
      deliverDailyCap: 5, // 每人每天最多计分次数
      pickupBase: 20, // 上门取件保底分
      pickupPerKg: 5, // 每公斤加成
      pickupMaxPerOrder: 100, // 单次上门封顶
    },
  },
  {
    key: 'deliver.categories',
    group: 'deliver',
    description: '衣物分类字典',
    value: [
      { value: 'top', label: '上衣' },
      { value: 'pants', label: '裤子' },
      { value: 'coat', label: '外套' },
      { value: 'shoes', label: '鞋帽' },
      { value: 'bag', label: '包袋' },
      { value: 'bedding', label: '床品' },
      { value: 'other', label: '其他' },
    ],
  },
  {
    key: 'switch.community',
    group: 'switch',
    description: '社区模块开关',
    value: true,
  },
  {
    key: 'bootstrap.firstUserAdmin',
    group: 'system',
    description: '当系统里还没有管理员时，自动把第一个登录的用户设为运营（单机开发期用，上线前可置为 false）',
    value: true,
  },
]

// 种子点位（贵阳），lng/lat 分别对应 Geo.Point(经度, 纬度)
const SEED_POINTS = [
  {
    name: '幸福小区东门回收站',
    communityName: '幸福小区',
    address: '贵阳市观山湖区长岭北路幸福小区东门',
    lng: 106.6285,
    lat: 26.6475,
    pointStatus: 'normal',
    currentLoad: 30,
    openTimeText: '每日 7:00-22:00',
  },
  {
    name: '观山湖公园北门便民点',
    communityName: '观山湖公园',
    address: '贵阳市观山湖区金阳北路观山湖公园北门',
    lng: 106.622,
    lat: 26.628,
    pointStatus: 'normal',
    currentLoad: 55,
    openTimeText: '每日 8:00-20:00',
  },
  {
    name: '世纪城社区服务中心',
    communityName: '世纪城',
    address: '贵阳市观山湖区世纪城社区服务中心一楼',
    lng: 106.611,
    lat: 26.593,
    pointStatus: 'full',
    currentLoad: 96,
    openTimeText: '工作日 9:00-18:00',
  },
  {
    name: '花果园购物中心B区',
    communityName: '花果园',
    address: '贵阳市南明区花果园大街购物中心B区负一层',
    lng: 106.687,
    lat: 26.568,
    pointStatus: 'normal',
    currentLoad: 40,
    openTimeText: '每日 10:00-22:00',
  },
  {
    name: '文昌阁街道旧衣回收点',
    communityName: '文昌阁',
    address: '贵阳市云岩区文昌北路文昌阁街道办旁',
    lng: 106.713,
    lat: 26.583,
    pointStatus: 'maintenance',
    currentLoad: 0,
    openTimeText: '维护中，暂停投递',
  },
  {
    name: '贵阳北站西广场服务点',
    communityName: '贵阳北站',
    address: '贵阳市观山湖区贵阳北站西广场出口处',
    lng: 106.674,
    lat: 26.618,
    pointStatus: 'normal',
    currentLoad: 20,
    openTimeText: '每日 7:00-23:00',
  },
]

module.exports = { ADMIN_OPENIDS, ENV_ID, COLLECTIONS, SEED_CONFIGS, SEED_POINTS }
