/**
 * project-tidy · 云托管最小服务（零依赖，Node 原生 http）
 * ---------------------------------------------------------------------------
 * 提供三个接口，对应我们真正需要的后端能力：
 *   GET  /health              探活
 *   GET  /daily-seed?date=    每日一堆的种子（同一天所有人相同）
 *   POST /score               上报成绩（读 X-WX-OPENID 识别用户）
 *   GET  /rank?limit=10       排行榜
 *
 * 注意：成绩存在进程内存里，重启即清空，仅用于打通链路。
 * 生产必须换 MySQL / Redis（云托管模板会自动注入 MYSQL_* 环境变量）。
 */
const http = require('node:http');

const PORT = process.env.PORT || 80;
const scores = [];           // { openid, level, score, at }
const MAX_KEEP = 5000;

function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function todaySeed(dateStr) {
  const date = dateStr || new Date().toISOString().slice(0, 10);
  return { date, seed: fnv1a('tidy:' + date) };
}

function json(res, code, body) {
  const buf = Buffer.from(JSON.stringify(body));
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'content-length': buf.length });
  res.end(buf);
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const openid = req.headers['x-wx-openid'] || null;

  if (url.pathname === '/health') {
    return json(res, 200, { ok: true, env: process.env.CBR_ENV_ID || null, ts: Date.now() });
  }

  if (url.pathname === '/daily-seed') {
    return json(res, 200, todaySeed(url.searchParams.get('date')));
  }

  if (url.pathname === '/score' && req.method === 'POST') {
    if (!openid) return json(res, 401, { ok: false, err: 'missing X-WX-OPENID' });
    try {
      const body = JSON.parse(await readBody(req) || '{}');
      const level = Number(body.level) || 0;
      const score = Number(body.score) || 0;
      scores.push({ openid, level, score, at: Date.now() });
      if (scores.length > MAX_KEEP) scores.splice(0, scores.length - MAX_KEEP);
      const better = scores.filter(s => s.score > score).length;
      return json(res, 200, { ok: true, rank: better + 1, total: scores.length });
    } catch (e) {
      return json(res, 400, { ok: false, err: e.message });
    }
  }

  if (url.pathname === '/rank') {
    const limit = Math.min(50, Number(url.searchParams.get('limit')) || 10);
    const top = [...scores].sort((a, b) => b.score - a.score).slice(0, limit);
    return json(res, 200, { ok: true, top, me: openid ? (scores.filter(s => s.openid === openid).length) : 0 });
  }

  json(res, 404, { ok: false, err: 'not found' });
});

server.listen(PORT, () => console.log('tidy server listening on', PORT));
