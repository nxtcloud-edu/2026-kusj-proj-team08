// 한붓 마구 베이스볼 — 2인 대전 서버 (AWS Lambda + RDS MySQL)
//
// 게임 화면(S3)이 0.3초마다 이 함수 URL에 POST 한 번씩 보낸다.
//   { op:'sync',  room, peer, data? }  → 내 상태(data)를 저장하고, 같은 방에 살아있는 사람들 상태를 돌려줌
//   { op:'leave', room, peer }         → 방에서 나가기
//   { op:'health' }                    → DB 연결 확인용
// 방장(host)은 data에 게임 전체 상태를, 참가자(guest)는 자기 투구/스윙을 넣는다.
// 판정은 양쪽 브라우저가 같은 시드로 똑같이 계산하므로 서버는 "우편함" 역할만 한다.
//
// 환경 변수: DB_HOST, DB_USER, DB_PASSWORD, DB_NAME(기본 makyu), DB_PORT(기본 3306)
// (RDS 주소면 자동으로 SSL 연결. 끄려면 DB_SSL=off)

import mysql from 'mysql2/promise';

const DB_NAME = process.env.DB_NAME || 'makyu';
const ALIVE_SEC = 10;          // 이 시간 동안 소식이 없으면 나간 사람으로 본다
const MAX_DATA = 16000;        // 한 사람 상태 최대 크기(바이트)
const ROOM_RE = /^[a-z0-9-]{1,32}$/;
const PEER_RE = /^[A-Za-z0-9-]{8,40}$/;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Max-Age': '86400',
};

let pool = null;
let ready = null;

// 콜드스타트 때 한 번만: DB/테이블이 없으면 만든다 (schema.sql과 같은 내용)
async function init() {
  if (!/^\w+$/.test(DB_NAME)) throw new Error('bad DB_NAME');
  const base = {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: +(process.env.DB_PORT || 3306),
    connectTimeout: 8000,
  };
  // RDS 주소면 AWS 인증서로 암호화 연결 (로컬 MySQL이면 그냥 연결)
  if (/\.rds\.amazonaws\.com$/.test(base.host || '') && process.env.DB_SSL !== 'off') base.ssl = 'Amazon RDS';
  // DB가 없으면 만들어 본다. 학생 계정처럼 자기 DB 권한만 있으면 실패하는데, 그땐 이미 있는 DB를 그대로 쓴다
  try {
    const c = await mysql.createConnection(base);
    try { await c.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4`); }
    catch (e) { console.log('CREATE DATABASE skipped:', e.code); }
    await c.end();
  } catch (e) { console.log('pre-connect skipped:', e.code); }
  pool = mysql.createPool({ ...base, database: DB_NAME, connectionLimit: 2, waitForConnections: true, enableKeepAlive: true });
  await pool.query(`CREATE TABLE IF NOT EXISTS makyu_presence (
    room  VARCHAR(32)  NOT NULL,
    peer  VARCHAR(40)  NOT NULL,
    data  MEDIUMTEXT   NULL,
    seen  DATETIME(3)  NOT NULL,
    PRIMARY KEY (room, peer),
    KEY idx_seen (seen)
  ) CHARACTER SET utf8mb4`);
}

const reply = (code, obj) => ({
  statusCode: code,
  headers: { ...CORS, 'Content-Type': 'application/json' },
  body: JSON.stringify(obj),
});

export const handler = async (event) => {
  const method = event?.requestContext?.http?.method || event?.httpMethod || 'POST';
  if (method === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (method !== 'POST') return reply(405, { ok: false, error: 'method' });

  let req;
  try {
    let body = event.body || '';
    if (event.isBase64Encoded) body = Buffer.from(body, 'base64').toString('utf8');
    req = JSON.parse(body);
  } catch {
    return reply(400, { ok: false, error: 'json' });
  }

  try {
    if (!ready) ready = init().catch((e) => { ready = null; throw e; });
    await ready;
  } catch (e) {
    console.error('DB init failed', e);
    return reply(500, { ok: false, error: 'db' });
  }

  try {
    const { op, room, peer } = req || {};

    if (op === 'health') {
      const [[r]] = await pool.query('SELECT COUNT(*) AS n FROM makyu_presence WHERE seen > NOW(3) - INTERVAL ? SECOND', [ALIVE_SEC]);
      return reply(200, { ok: true, online: r.n });
    }

    if (!ROOM_RE.test(room || '') || !PEER_RE.test(peer || '')) return reply(400, { ok: false, error: 'bad_id' });

    if (op === 'leave') {
      await pool.query('DELETE FROM makyu_presence WHERE room = ? AND peer = ?', [room, peer]);
      return reply(200, { ok: true });
    }

    if (op === 'sync') {
      if (req.data !== undefined) {
        const s = JSON.stringify(req.data);
        if (Buffer.byteLength(s) > MAX_DATA) return reply(413, { ok: false, error: 'too_big' });
        await pool.query(
          'INSERT INTO makyu_presence (room, peer, data, seen) VALUES (?, ?, ?, NOW(3)) ON DUPLICATE KEY UPDATE data = ?, seen = NOW(3)',
          [room, peer, s, s]);
      } else {
        // 상태는 그대로, "아직 있음"만 갱신
        await pool.query(
          'INSERT INTO makyu_presence (room, peer, data, seen) VALUES (?, ?, NULL, NOW(3)) ON DUPLICATE KEY UPDATE seen = NOW(3)',
          [room, peer]);
      }
      const [rows] = await pool.query(
        'SELECT peer, data FROM makyu_presence WHERE room = ? AND seen > NOW(3) - INTERVAL ? SECOND ORDER BY peer',
        [room, ALIVE_SEC]);
      // 가끔 오래된 기록 청소 (1시간 넘게 소식 없는 것)
      if (Math.random() < 0.02) pool.query('DELETE FROM makyu_presence WHERE seen < NOW(3) - INTERVAL 1 HOUR').catch(() => {});
      return reply(200, {
        ok: true,
        peers: rows.map((r) => ({ peer: r.peer, data: r.data == null ? null : JSON.parse(r.data) })),
      });
    }

    return reply(400, { ok: false, error: 'op' });
  } catch (e) {
    console.error('request failed', e);
    return reply(500, { ok: false, error: 'server' });
  }
};
