// 本地 HTTPS 预览：手机浏览器只允许安全上下文（HTTPS/localhost）调用摄像头，
// 因此实时扫码测试需用本脚本启动。正式部署到 HTTPS 域名后无需本脚本。
import https from 'node:https'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const root = resolve(here, '../dist')
const certDir = resolve(here, '../../tools/local-https')
const keyPath = process.env.HTTPS_KEY || join(certDir, 'key.pem')
const certPath = process.env.HTTPS_CERT || join(certDir, 'cert.pem')
const port = Number(process.env.PORT || 4174)
const host = process.env.HOST || '0.0.0.0'

if (!existsSync(keyPath) || !existsSync(certPath)) {
  console.error('缺少本地 HTTPS 证书：', keyPath, certPath)
  console.error('请先生成自签名证书（仅局域网测试用），或设置 HTTPS_KEY / HTTPS_CERT。')
  process.exit(1)
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8',
}

const server = https.createServer(
  { key: readFileSync(keyPath), cert: readFileSync(certPath) },
  (req, res) => {
    try {
      const url = new URL(req.url || '/', 'https://local')
      let rel = decodeURIComponent(url.pathname)
      if (rel === '/') rel = '/index.html'
      let file = resolve(root, '.' + rel)
      if (!file.startsWith(root + sep) && file !== root) {
        res.writeHead(403); res.end('Forbidden'); return
      }
      if (!existsSync(file) || !statSync(file).isFile()) file = join(root, 'index.html')
      const data = readFileSync(file)
      res.writeHead(200, {
        'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        'Service-Worker-Allowed': '/',
      })
      res.end(data)
    } catch (e) {
      res.writeHead(500); res.end('Server error: ' + String(e))
    }
  },
)
server.listen(port, host, () => console.log(`HTTPS preview: https://<本机局域网IP>:${port}/`))
