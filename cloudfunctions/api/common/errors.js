// 统一返回结构与错误码
const CODES = {
  BAD_REQUEST: 40001,
  UNAUTHENTICATED: 40101,
  FORBIDDEN: 40301,
  NOT_FOUND: 40401,
  CONFLICT: 40901,
  TOO_MANY: 42901,
  SERVER_ERROR: 50001,
  THIRD_PARTY: 50002,
}

class AppError extends Error {
  constructor(code, message, detail) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.detail = detail
  }
}

const badRequest = (m) => new AppError(CODES.BAD_REQUEST, m || '参数错误')
const unauthenticated = (m) => new AppError(CODES.UNAUTHENTICATED, m || '请先登录')
const forbidden = (m) => new AppError(CODES.FORBIDDEN, m || '无权限')
const notFound = (m) => new AppError(CODES.NOT_FOUND, m || '数据不存在')
const conflict = (m) => new AppError(CODES.CONFLICT, m || '操作冲突，请刷新后重试')
const tooMany = (m) => new AppError(CODES.TOO_MANY, m || '操作太频繁，请稍后再试')
const thirdParty = (m) => new AppError(CODES.THIRD_PARTY, m || '第三方服务异常')

module.exports = {
  CODES,
  AppError,
  badRequest,
  unauthenticated,
  forbidden,
  notFound,
  conflict,
  tooMany,
  thirdParty,
}
