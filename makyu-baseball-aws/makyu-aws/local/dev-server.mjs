// 로컬 테스트용 서버: AWS 없이 내 컴퓨터에서 2인 대전 확인하기
//   1) 내 컴퓨터에 MySQL 설치 후 실행
//   2) cd backend/lambda && npm install
//   3) DB_HOST=127.0.0.1 DB_USER=root DB_PASSWORD=비번 node local/dev-server.mjs
//   4) 브라우저 두 개로 http://localhost:8080/?api=http://localhost:8080/api 열기
// Lambda 함수 URL이 보내는 것과 같은 모양의 event를 만들어 handler를 그대로 호출한다.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const { handler } = await import(path.join(here, '../backend/lambda/index.mjs'));
const FRONT = path.resolve(process.env.FRONT_DIR || path.join(here, '../frontend'));
const PORT = +(process.env.PORT || 8080);

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const out = await handler({
      requestContext: { http: { method: req.method } },
      body: Buffer.concat(chunks).toString('utf8'),
      isBase64Encoded: false,
    });
    res.writeHead(out.statusCode, out.headers);
    return res.end(out.body);
  }
  const file = path.join(FRONT, url.pathname === '/' ? 'index.html' : path.normalize(url.pathname));
  if (!file.startsWith(FRONT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); return res.end('not found');
  }
  res.writeHead(200, { 'Content-Type': file.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => {
  console.log(`http://localhost:${PORT}/?api=http://localhost:${PORT}/api`);
});
