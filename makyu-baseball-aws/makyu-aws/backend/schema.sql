-- 한붓 마구 베이스볼 — RDS(MySQL) 스키마
-- Lambda가 처음 실행될 때 아래 내용을 자동으로 만들어 주므로 직접 실행하지 않아도 된다.
-- (발표 자료/보고서용, 또는 직접 만들고 싶을 때 참고)

-- 학생별 DB 계정(예: user_35 / db_35)이면 그 DB를 그대로 쓴다
CREATE DATABASE IF NOT EXISTS makyu CHARACTER SET utf8mb4;
USE makyu;

-- 방에 들어와 있는 사람 1명 = 1행
--   방장(host): data = {"r":"host","st":{게임 전체 상태}}
--   참가자(guest): data = {"r":"guest","act":{"k":"p"|"s", ...투구 궤적 또는 스윙}}
--   seen: 마지막으로 소식이 온 시각. 10초 넘게 없으면 나간 것으로 본다.
CREATE TABLE IF NOT EXISTS makyu_presence (
  room  VARCHAR(32)  NOT NULL,   -- 'mk-' + 방 코드 4글자 (예: mk-abcd)
  peer  VARCHAR(40)  NOT NULL,   -- 브라우저 탭마다 랜덤 ID
  data  MEDIUMTEXT   NULL,       -- JSON
  seen  DATETIME(3)  NOT NULL,
  PRIMARY KEY (room, peer),
  KEY idx_seen (seen)
) CHARACTER SET utf8mb4;

-- 자주 쓰는 확인용 쿼리
-- 지금 열려 있는 방:   SELECT room, COUNT(*) AS 사람수 FROM makyu_presence WHERE seen > NOW(3) - INTERVAL 10 SECOND GROUP BY room;
-- 오래된 기록 청소:     DELETE FROM makyu_presence WHERE seen < NOW(3) - INTERVAL 1 HOUR;
