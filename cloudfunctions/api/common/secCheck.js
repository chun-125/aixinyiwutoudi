/**
 * 文本内容安全检查
 * 走云调用 security.msgSecCheck；失败时降级放行（避免开发期/额度问题阻断发布）
 */

async function checkText(ctx, content) {
  const text = String(content || '').trim()
  if (!text) return { pass: true }

  try {
    const res = await ctx.cloud.openapi.security.msgSecCheck({
      content: text,
      version: 2,
      scene: 2, // 评论
      openid: ctx.openid,
    })
    const result = (res && res.result) || {}
    if (result.suggest === 'risky') return { pass: false, label: result.label }
    return { pass: true }
  } catch (e) {
    console.warn('[secCheck] 内容安全接口不可用，降级放行：', (e && e.errMsg) || (e && e.message))
    return { pass: true, degraded: true }
  }
}

module.exports = { checkText }
