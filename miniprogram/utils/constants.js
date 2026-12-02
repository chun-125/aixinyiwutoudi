/**
 * 全局常量：与云函数 common/enums.js 保持一致
 */

const USER_ROLE = { USER: 'user', PARTNER: 'partner', OPERATOR: 'operator', RECYCLER: 'recycler' }

const POINT_STATUS = {
  normal: { value: 'normal', label: '可投递', color: '#07C160' },
  full: { value: 'full', label: '已满箱', color: '#FF3B30' },
  maintenance: { value: 'maintenance', label: '维护中', color: '#999999' },
  closed: { value: 'closed', label: '已关闭', color: '#999999' },
}

const DELIVER_STATUS = {
  submitted: { value: 'submitted', label: '待核验' },
  verified: { value: 'verified', label: '已核验' },
  rejected: { value: 'rejected', label: '已判无效' },
}

const ORDER_STATUS = {
  pending: { value: 'pending', label: '待接单' },
  accepted: { value: 'accepted', label: '已接单' },
  completed: { value: 'completed', label: '已完成' },
  cancelled: { value: 'cancelled', label: '已取消' },
  expired: { value: 'expired', label: '已失效' },
}

const AUDIT_STATUS = {
  pending: { value: 'pending', label: '待审核' },
  approved: { value: 'approved', label: '已通过' },
  rejected: { value: 'rejected', label: '已驳回' },
}

const CLOTH_CATEGORIES = [
  { value: 'top', label: '上衣' },
  { value: 'pants', label: '裤子' },
  { value: 'coat', label: '外套' },
  { value: 'shoes', label: '鞋帽' },
  { value: 'bag', label: '包袋' },
  { value: 'bedding', label: '床品' },
  { value: 'other', label: '其他' },
]

const TIME_SLOTS = [
  { value: 'morning', label: '上午 9:00-12:00' },
  { value: 'afternoon', label: '下午 14:00-17:00' },
  { value: 'evening', label: '晚上 18:00-20:00' },
]

const POINT_STATUS_OPTIONS = Object.values(POINT_STATUS)
const CATEGORY_LABEL = CLOTH_CATEGORIES.reduce((map, c) => {
  map[c.value] = c.label
  return map
}, {})

module.exports = {
  USER_ROLE,
  POINT_STATUS,
  POINT_STATUS_OPTIONS,
  DELIVER_STATUS,
  ORDER_STATUS,
  AUDIT_STATUS,
  CLOTH_CATEGORIES,
  CATEGORY_LABEL,
  TIME_SLOTS,
}
