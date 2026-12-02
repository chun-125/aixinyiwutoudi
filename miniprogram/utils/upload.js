/**
 * 图片上传：先压缩再上云，返回 fileID 数组
 */

function compress(src) {
  return new Promise((resolve) => {
    if (!wx.compressImage) return resolve(src)
    wx.compressImage({
      src,
      quality: 70,
      success: (res) => resolve(res.tempFilePath || src),
      fail: () => resolve(src),
    })
  })
}

async function uploadImages(paths, dir = 'deliver') {
  const fileIDs = []
  for (let i = 0; i < paths.length; i++) {
    const src = await compress(paths[i])
    const matched = String(src).match(/\.(jpg|jpeg|png|webp)$/i)
    const ext = matched ? matched[0].toLowerCase() : '.jpg'
    const cloudPath = `${dir}/${Date.now()}_${i}_${Math.floor(Math.random() * 10000)}${ext}`
    const res = await wx.cloud.uploadFile({ cloudPath, filePath: src })
    if (res && res.fileID) fileIDs.push(res.fileID)
  }
  return fileIDs
}

module.exports = { uploadImages }
