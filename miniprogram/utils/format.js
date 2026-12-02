/**
 * 展示格式化工具
 */

function formatDistance(m) {
  const n = Number(m)
  if (!isFinite(n) || n < 0) return ''
  if (n < 1000) return `${Math.round(n)} m`
  return `${(n / 1000).toFixed(1)} km`
}

function formatTime(value, withTime = true) {
  if (!value) return ''
  const d = new Date(value)
  if (isNaN(d.getTime())) return ''
  const pad = (x) => String(x).padStart(2, '0')
  const date = `${d.getMonth() + 1}月${d.getDate()}日`
  if (!withTime) return date
  return `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function maskPhone(phone) {
  if (!phone || phone.length !== 11) return phone || ''
  return `${phone.slice(0, 3)}****${phone.slice(7)}`
}

function todayStr() {
  const d = new Date()
  const pad = (x) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

module.exports = { formatDistance, formatTime, maskPhone, todayStr }
