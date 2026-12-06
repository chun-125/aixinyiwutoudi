const { requireUser } = require('../common/auth')
const { badRequest, conflict, notFound } = require('../common/errors')
const { CONTENT_STATUS } = require('../common/enums')
const { checkText } = require('../common/secCheck')

async function feed(ctx, payload = {}) {
  const pageSize = Math.min(Number(payload.pageSize) || 10, 20)
  const skip = Math.max(Number(payload.page) || 0, 0) * pageSize
  const where = { status: CONTENT_STATUS.VISIBLE, deleted: false }
  if (payload.topic) where.topic = payload.topic

  const res = await ctx.db
    .collection('community_posts')
    .where(where)
    .orderBy('createdAt', 'desc')
    .skip(skip)
    .limit(pageSize)
    .get()

  // 查当前用户在这批帖子里点过赞的（用于前端渲染实心/空心）
  let likedSet = {}
  if (ctx.openid && res.data.length) {
    try {
      const ids = res.data.map((p) => p._id)
      const likes = await ctx.db
        .collection('post_likes')
        .where({ userId: ctx.openid, postId: ctx._.in(ids) })
        .limit(100)
        .get()
      likes.data.forEach((l) => {
        likedSet[l.postId] = true
      })
    } catch (e) {
      likedSet = {}
    }
  }

  return {
    list: res.data.map((p) => ({
      _id: p._id,
      content: p.content,
      images: p.images || [],
      topic: p.topic || '',
      likeCount: p.likeCount || 0,
      commentCount: p.commentCount || 0,
      liked: !!likedSet[p._id],
      author: p.authorSnapshot || { nickName: '匿名用户', avatarUrl: '' },
      createdAt: p.createdAt,
    })),
    hasMore: res.data.length === pageSize,
  }
}

async function createPost(ctx, payload = {}) {
  const user = await requireUser(ctx)
  const content = String(payload.content || '').trim()
  if (content.length < 5) throw badRequest('内容太短了，至少写 5 个字')
  if (content.length > 1000) throw badRequest('内容不能超过 1000 字')
  const images = Array.isArray(payload.images) ? payload.images.slice(0, 9) : []

  // 文本内容安全检查（UGC 必过）
  const check = await checkText(ctx, content)
  if (!check.pass) throw badRequest('内容包含敏感信息，请修改后再发布')

  const now = ctx.db.serverDate()
  const res = await ctx.db.collection('community_posts').add({
    data: {
      _openid: ctx.openid,
      authorId: ctx.openid,
      authorSnapshot: {
        nickName: user.nickName || '匿名用户',
        avatarUrl: user.avatarUrl || '',
      },
      content,
      images,
      topic: String(payload.topic || '').slice(0, 20),
      likeCount: 0,
      commentCount: 0,
      status: CONTENT_STATUS.VISIBLE,
      reportCount: 0,
      createdAt: now,
      updatedAt: now,
      deleted: false,
    },
  })

  return { postId: res._id }
}

async function postDetail(ctx, payload = {}) {
  if (!payload.postId) throw badRequest('缺少帖子 ID')
  let post = null
  try {
    const res = await ctx.db.collection('community_posts').doc(payload.postId).get()
    post = res.data
  } catch (e) {
    throw notFound('帖子不存在')
  }
  if (!post || post.deleted || post.status !== CONTENT_STATUS.VISIBLE) throw notFound('帖子不存在或已下架')

  let comments = []
  try {
    const res = await ctx.db
      .collection('post_comments')
      .where({ postId: payload.postId, status: CONTENT_STATUS.VISIBLE })
      .orderBy('createdAt', 'asc')
      .limit(20)
      .get()
    comments = res.data
  } catch (e) {
    comments = []
  }

  return {
    post: {
      _id: post._id,
      content: post.content,
      images: post.images || [],
      likeCount: post.likeCount || 0,
      commentCount: post.commentCount || 0,
      author: post.authorSnapshot || {},
      createdAt: post.createdAt,
    },
    comments,
  }
}

/**
 * 发表评论
 */
async function comment(ctx, payload = {}) {
  const user = await requireUser(ctx)
  const postId = String(payload.postId || '')
  if (!postId) throw badRequest('缺少帖子 ID')

  const content = String(payload.content || '').trim()
  if (!content) throw badRequest('评论内容不能为空')
  if (content.length > 300) throw badRequest('评论不能超过 300 字')

  const check = await checkText(ctx, content)
  if (!check.pass) throw badRequest('评论包含敏感信息，请修改后再发送')

  let post = null
  try {
    const res = await ctx.db.collection('community_posts').doc(postId).get()
    post = res.data
  } catch (e) {
    throw notFound('帖子不存在')
  }
  if (!post || post.deleted || post.status !== CONTENT_STATUS.VISIBLE) {
    throw notFound('帖子不存在或已下架')
  }

  const now = ctx.db.serverDate()
  const res = await ctx.db.collection('post_comments').add({
    data: {
      _openid: ctx.openid,
      postId,
      authorId: ctx.openid,
      authorSnapshot: {
        nickName: user.nickName || '匿名用户',
        avatarUrl: user.avatarUrl || '',
      },
      content,
      replyToId: String(payload.replyToId || ''),
      status: CONTENT_STATUS.VISIBLE,
      createdAt: now,
      deleted: false,
    },
  })

  await ctx.db
    .collection('community_posts')
    .doc(postId)
    .update({ data: { commentCount: ctx._.inc(1) } })

  return { commentId: res._id }
}

async function like(ctx, payload = {}) {
  const user = await requireUser(ctx)
  if (!payload.postId) throw badRequest('缺少帖子 ID')
  const id = `${payload.postId}_${ctx.openid}`

  let exists = null
  try {
    const res = await ctx.db.collection('post_likes').doc(id).get()
    exists = res.data
  } catch (e) {
    exists = null
  }
  if (exists) throw conflict('已经点过赞了')

  await ctx.db.collection('post_likes').add({
    data: { _id: id, postId: payload.postId, userId: ctx.openid, createdAt: ctx.db.serverDate() },
  })
  await ctx.db
    .collection('community_posts')
    .doc(payload.postId)
    .update({ data: { likeCount: ctx._.inc(1) } })

  return { liked: true }
}

async function unlike(ctx, payload = {}) {
  await requireUser(ctx)
  if (!payload.postId) throw badRequest('缺少帖子 ID')
  const id = `${payload.postId}_${ctx.openid}`
  try {
    await ctx.db.collection('post_likes').doc(id).remove()
    await ctx.db
      .collection('community_posts')
      .doc(payload.postId)
      .update({ data: { likeCount: ctx._.inc(-1) } })
  } catch (e) {
    // 不存在则忽略
  }
  return { liked: false }
}

async function report(ctx, payload = {}) {
  await requireUser(ctx)
  if (!payload.postId) throw badRequest('缺少帖子 ID')
  const reason = String(payload.reason || '').slice(0, 100)

  const now = ctx.db.serverDate()
  await ctx.db.collection('post_reports').add({
    data: {
      _openid: ctx.openid,
      postId: payload.postId,
      reason,
      createdAt: now,
    },
  })

  const res = await ctx.db.collection('community_posts').doc(payload.postId).get()
  const count = (res.data && res.data.reportCount) || 0
  const next = count + 1
  const patch = { reportCount: next, updatedAt: now }
  if (next >= 3) patch.status = CONTENT_STATUS.PENDING

  await ctx.db.collection('community_posts').doc(payload.postId).update({ data: patch })
  return { ok: true, reportCount: next }
}

module.exports = { feed, createPost, postDetail, comment, like, unlike, report }
