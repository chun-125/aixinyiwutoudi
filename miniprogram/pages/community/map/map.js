const api = require('../../../utils/api')
const { formatDistance } = require('../../../utils/format')
const { POINT_STATUS } = require('../../../utils/constants')

// 默认坐标：贵阳（定位失败时兜底）
const DEFAULT_LAT = 26.65
const DEFAULT_LNG = 106.63

const GROUPS = [
  { max: 500, title: '步行 5 分钟内' },
  { max: 1000, title: '1 公里内' },
  { max: 3000, title: '3 公里内' },
  { max: Infinity, title: '更远的点位' },
]

Page({
  data: {
    latitude: DEFAULT_LAT,
    longitude: DEFAULT_LNG,
    located: false,
    loading: true,
    keyword: '',
    markers: [],
    points: [],
    groups: [],
    total: 0,
  },

  onLoad() {
    this.locateAndLoad()
  },

  onPullDownRefresh() {
    this.locateAndLoad().then(() => wx.stopPullDownRefresh())
  },

  // 定位 → 加载附近点位
  locateAndLoad() {
    return new Promise((resolve) => {
      wx.getLocation({
        type: 'gcj02',
        // 真机上开启高精度定位，模拟器会忽略这两个参数
        isHighAccuracy: true,
        highAccuracyExpireTime: 4000,
        success: (res) => {
          this.setData({ latitude: res.latitude, longitude: res.longitude, located: true })
          this.loadPoints(res.latitude, res.longitude).then(resolve)
        },
        fail: () => {
          this.setData({ located: false })
          wx.showToast({ title: '定位失败，已显示默认区域', icon: 'none' })
          this.loadPoints(DEFAULT_LAT, DEFAULT_LNG).then(resolve)
        },
      })
    })
  },

  async loadPoints(lat, lng) {
    this.setData({ loading: true })
    try {
      const data = await api.call('point', 'nearby', {
        lat,
        lng,
        radius: 5000,
        pageSize: 20,
        keyword: this.data.keyword.trim(),
      })

      const points = (data.list || []).map((p) => {
        const status = POINT_STATUS[p.pointStatus] || {}
        return {
          ...p,
          distanceText: formatDistance(p.distanceM),
          statusLabel: status.label || p.pointStatus,
          statusColor: status.color || '#999999',
          canDeliver: p.pointStatus === 'normal',
        }
      })

      const markers = points.map((p, index) => ({
        id: index,
        latitude: p.latitude,
        longitude: p.longitude,
        width: 26,
        height: 26,
        callout: {
          content: `${p.name}\n${p.statusLabel}`,
          color: '#333333',
          fontSize: 12,
          borderRadius: 6,
          padding: 6,
          display: 'BYCLICK',
          textAlign: 'center',
        },
      }))

      this.setData({
        points,
        markers,
        groups: this.buildGroups(points),
        total: data.total || points.length,
      })

      if (points.length > 1) {
        wx.createMapContext('map', this).includePoints({
          points: points.map((p) => ({ latitude: p.latitude, longitude: p.longitude })),
          padding: [60, 40, 60, 40],
        })
      }
    } catch (e) {
      console.error('加载附近点位失败', e)
      this.setData({ points: [], markers: [], groups: [], total: 0 })
    } finally {
      this.setData({ loading: false })
    }
  },

  // 按距离分组
  buildGroups(points) {
    const buckets = GROUPS.map((g) => ({ title: g.title, points: [] }))
    for (const p of points) {
      const idx = GROUPS.findIndex((g) => p.distanceM < g.max)
      buckets[idx === -1 ? buckets.length - 1 : idx].points.push(p)
    }
    return buckets.filter((b) => b.points.length > 0)
  },

  onSearchInput(e) {
    this.setData({ keyword: e.detail.value })
    if (this._timer) clearTimeout(this._timer)
    this._timer = setTimeout(() => this.searchPoints(), 400)
  },

  searchPoints() {
    this.loadPoints(this.data.latitude, this.data.longitude)
  },

  clearSearch() {
    this.setData({ keyword: '' })
    this.searchPoints()
  },

  // 点击列表卡片
  goToDetail(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    wx.navigateTo({ url: `/pages/community/detail/detail?id=${id}` })
  },

  // 点击地图标记
  onMarkerTap(e) {
    const index = e.detail.markerId
    const point = this.data.points[index]
    if (!point) return
    wx.navigateTo({ url: `/pages/community/detail/detail?id=${point._id}` })
  },

  // 回到我的位置
  recenter() {
    this.setData({ latitude: DEFAULT_LAT, longitude: DEFAULT_LNG })
    this.locateAndLoad()
  },

  // 手动选择位置：模拟器定位不准、或用户在服务城市以外时使用
  chooseSelfLocation() {
    wx.chooseLocation({
      success: (res) => {
        this.setData({ latitude: res.latitude, longitude: res.longitude, located: true })
        this.loadPoints(res.latitude, res.longitude)
      },
      fail: (e) => {
        // 用户取消时也会走 fail，不提示
        if (e && e.errMsg && e.errMsg.indexOf('cancel') === -1) {
          wx.showToast({ title: '选择位置失败', icon: 'none' })
        }
      },
    })
  },

  // 上传投递点
  goToUpload() {
    wx.navigateTo({ url: '/pages/community/discover/discover' })
  },
})
