// 店铺收款码（方案一：只显示收款码，人工确认到账后记账）
// 图片只存本机浏览器 localStorage，不上传、不进 git、不进账本数据。

export const WECHAT_QR_KEY = 'qingqi-wechat-qr-v1'

export function loadWechatQr(): string {
  try {
    return localStorage.getItem(WECHAT_QR_KEY) ?? ''
  } catch {
    return ''
  }
}

/** 保存成功返回 true；空间不足等失败返回 false */
export function saveWechatQr(dataUrl: string): boolean {
  try {
    localStorage.setItem(WECHAT_QR_KEY, dataUrl)
    return true
  } catch {
    return false
  }
}

export function clearWechatQr(): void {
  try {
    localStorage.removeItem(WECHAT_QR_KEY)
  } catch {
    /* ignore */
  }
}

/** 把上传的图片缩到最长边 720px 并转成 dataURL，便于存进 localStorage */
export function fileToQrDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('read-failed'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('decode-failed'))
      img.onload = () => {
        const max = 720
        const scale = Math.min(1, max / Math.max(img.width, img.height))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('no-canvas'))
          return
        }
        // 白底，避免透明图在深色背景上看不清
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, w, h)
        ctx.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/png'))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}
