Page({
  data: {
    //latitude: 22.3193,      // 默认香港坐标（如果你在香港）
     latitude: 26.65,     // 如果你在贵阳附近，请把上面一行注释掉，取消下面这一行的注释
    //longitude: 114.1694,    // 默认香港坐标
     longitude: 106.63,   // 贵阳坐标
    markers: [],
    points: [],
    searchText: ''
  },

  onLoad() {
    console.log('地图页面加载')
    this.getUserLocation()
  },

  // 获取用户当前位置
  getUserLocation() {
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        console.log('✅ 定位成功', res.latitude, res.longitude)
        this.setData({
          latitude: res.latitude,
          longitude: res.longitude
        })
        this.loadPointsFromCloud(res.latitude, res.longitude)
      },
      fail: (err) => {
        console.warn('⚠️ 定位失败，使用默认坐标', err)
        wx.showToast({
          title: '定位失败，使用默认位置',
          icon: 'none',
          duration: 2000
        })
        // 使用默认香港坐标加载（可改为贵阳）
        this.loadPointsFromCloud(26.65, 106.63)
      }
    })
  },

  // 从云数据库加载点位
  async loadPointsFromCloud(lat, lng) {
    wx.showLoading({ title: '加载附近点位...' })

    try {
      const db = wx.cloud.database()
      const res = await db.collection('delivery_points')
        .where({ auditStatus: '通过' })
        .get()

      console.log('查询到点位数量：', res.data.length)

      const points = res.data.map(point => {
        const distance = this.getDistance(lat, lng, point.latitude, point.longitude)
        return { 
          ...point, 
          distance: distance.toFixed(1)
        }
      }).sort((a, b) => a.distance - b.distance)

      const markers = points.map((p, index) => ({
        id: index,
        latitude: p.latitude,
        longitude: p.longitude,
        width: 40,          
        height: 40,
        label: {
          content: p.status === '满箱' ? '🔴' : '🟢',
          fontSize: 24,
          anchorX: -10,
          anchorY: -28
        }
      }))

      this.setData({ 
        points: points,
        markers: markers 
      })

    } catch (err) {
      console.error('加载点位失败', err)
      wx.showToast({ title: '加载点位失败', icon: 'none' })
    } finally {
      wx.hideLoading()
    }
  },

  // 距离计算
  getDistance(lat1, lng1, lat2, lng2) {
    const rad = x => x * Math.PI / 180
    const R = 6371
    const dLat = rad(lat2 - lat1)
    const dLng = rad(lng2 - lng1)
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(rad(lat1)) * Math.cos(rad(lat2)) *
              Math.sin(dLng/2) * Math.sin(dLng/2)
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  },

  onMarkerTap(e) {
    const index = e.detail.markerId
    const point = this.data.points[index]
    if (!point) return

    wx.navigateTo({
      url: '/pages/community/detail/detail',
      success: (res) => {
        res.eventChannel.emit('acceptDataFromOpenerPage', { point: point })
      }
    })
  }
})