// 零依赖静态服务器：把 project-tidy 目录挂到 http://127.0.0.1:<port>/
// 用法: node tools/serve.mjs [port]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] || 5178);
const HOST = process.env.HOST || process.argv[3] || '127.0.0.1';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.md': 'text/markdown; charset=utf-8',
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  let target = path.join(PROJ, urlPath);
  if (urlPath === '/' || urlPath === '') target = path.join(PROJ, 'proto', 'index.html');
  if (!target.startsWith(PROJ)) { res.writeHead(403); res.end('forbidden'); return; }
  fs.stat(target, (err, st) => {
    if (err || !st.isFile()) {
      if (fs.existsSync(path.join(target, 'index.html'))) target = path.join(target, 'index.html');
      else { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('404 ' + urlPath); return; }
    }
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    fs.createReadStream(target).pipe(res);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`project-tidy served at http://127.0.0.1:${PORT}/`);
  console.log(`prototype:  http://127.0.0.1:${PORT}/proto/`);
  console.log(`teardown:   http://127.0.0.1:${PORT}/design/teardown-2026-12.md`);
});
