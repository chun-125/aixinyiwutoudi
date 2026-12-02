// 与小程序端 utils/constants.js 保持完全一致
const USER_ROLE = { USER: 'user', PARTNER: 'partner', OPERATOR: 'operator', RECYCLER: 'recycler' }
const USER_STATUS = { ACTIVE: 'active', DISABLED: 'disabled' }
const AUDIT_STATUS = { PENDING: 'pending', APPROVED: 'approved', REJECTED: 'rejected' }
const POINT_STATUS = { NORMAL: 'normal', FULL: 'full', MAINTENANCE: 'maintenance', CLOSED: 'closed' }
const APPLY_TYPE = { NEW: 'new', CORRECTION: 'correction', STATUS_REPORT: 'status_report' }
const DELIVER_STATUS = { SUBMITTED: 'submitted', VERIFIED: 'verified', REJECTED: 'rejected' }
const ORDER_STATUS = {
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired',
}
const CLOTH_CATEGORIES = ['top', 'pants', 'coat', 'shoes', 'bag', 'bedding', 'other']
const TIME_SLOTS = ['morning', 'afternoon', 'evening']
const CONTENT_STATUS = { VISIBLE: 'visible', HIDDEN: 'hidden', PENDING: 'pending' }

const ADMIN_ROLES = [USER_ROLE.OPERATOR, USER_ROLE.RECYCLER]

module.exports = {
  USER_ROLE,
  USER_STATUS,
  AUDIT_STATUS,
  POINT_STATUS,
  APPLY_TYPE,
  DELIVER_STATUS,
  ORDER_STATUS,
  CLOTH_CATEGORIES,
  TIME_SLOTS,
  CONTENT_STATUS,
  ADMIN_ROLES,
}
