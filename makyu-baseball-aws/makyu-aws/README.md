# 한붓 마구 베이스볼

> 선 하나 그으면 마구가 된다.

손가락(마우스)으로 그린 궤적 그대로 공이 날아가는 3D 웹 야구 게임입니다.
혼자서 CPU와 겨루거나, 방 코드 네 글자로 다른 컴퓨터나 폰에 있는 친구와 2인 대전을 할 수 있습니다.

고려대학교 세종캠퍼스 클라우드 서비스 수업 **팀 08** 프로젝트이며, AWS **S3 + Lambda + RDS**로 배포했습니다.

| | 주소 |
|---|---|
| 🎮 게임 | http://kusj-dl-35-s3.s3-website-us-east-1.amazonaws.com/makyu/index.html |
| 📄 소개 페이지 | http://kusj-dl-35-s3.s3-website-us-east-1.amazonaws.com/makyu/funding.html |

<p align="center">
  <img src="docs/pitch-draw.jpg" width="49%" alt="투수 시점에서 휘는 궤적을 그리는 화면">
  <img src="docs/bat-timing-ring.jpg" width="49%" alt="타자 시점 타이밍 링">
</p>

---

## 주요 기능

**투구: 그린 대로 휘는 마구**
- 손에서 스트라이크존까지 공이 지나갈 길을 그리면, 그 궤적 그대로 공이 날아갑니다.
- 직선으로 그으면 빠른 강속구, 길게 휘게 그릴수록 느리지만 예측하기 어려운 마구가 됩니다.
- 그릴 수 있는 길이(잉크)는 능력치로 정해집니다.

**타격: 링이 초록일 때 친다**
- 공이 들어올 자리에 링이 줄어들고, 칠 순간이 되면 링, 공, 존이 초록으로 바뀌며 "지금!"이 뜹니다.
- PC는 클릭이나 Space, 폰은 누른 채 조준하고 손을 떼면 스윙합니다.
- 존 밖 공이라도 휘두르면 스트라이크입니다.
- 공을 맞히면 발사각, 타구 속도, 비거리가 화면 구석에 표시됩니다.

**모드**
- **피칭 정식**: 레벨별 CPU 타자 5명을 차례로 상대합니다. 타자가 공을 기억해서, 한 번 통한 공은 다시 잘 안 통합니다.
- **배팅 정식**: 봇 투수를 상대로 1이닝(3아웃) 동안 최대한 많이 득점합니다. 볼카운트, 주자 진루, 득점이 실제 야구와 같습니다.
- **연습**: 기록 없이 자유롭게 연습합니다.
- **2인 대전**: 3이닝. 초에는 방장이 치고, 말에는 방장이 던집니다. 세 번째로 들어온 사람은 관전합니다.

**그 밖에**
- **능력치 분배**: 투수는 구속과 붓 길이, 타자는 장타력과 타격 범위에 포인트 10개를 나눕니다.
- **봇 마구 16종**: 커브, 슬라이더 같은 기본 구종부터 직각 꺾임, 지그재그, 나선, 급낙하, 멈칫 마구까지 있습니다. 레벨이 오를수록 기괴한 공이 늘어납니다.
- **아웃 세레모니**: 아웃을 잡을 때마다 투수가 춤추고, 앉았다 일어나고, 빙글 돕니다.
- **채팅 말풍선**: 2인 대전에서 Enter로 채팅하면 내 캐릭터 머리 위에 말풍선이 뜹니다.

<p align="center">
  <img src="docs/home-run-hud.jpg" width="32%" alt="홈런과 타구 데이터">
  <img src="docs/online-chat.jpg" width="32%" alt="2인 대전 채팅 말풍선">
  <img src="docs/out-ceremony.jpg" width="32%" alt="아웃 세레모니">
</p>

---

## 아키텍처

```
  플레이어 A (방장)                         플레이어 B (참가자)
  ┌──────────┐                              ┌──────────┐
  │ 브라우저  │                              │ 브라우저  │
  └────┬─────┘                              └─────┬────┘
       │ ① 게임 페이지 받기                        │
       ├──────────►  Amazon S3 (정적 웹)  ◄───────┤
       │                                          │
       │ ② 0.3초마다 POST {op:'sync'}              │
       └──────────►  Lambda 함수 URL  ◄───────────┘
                          │
                          ▼
                  Amazon RDS (MySQL)
                  makyu_presence 테이블
```

| 서비스 | 하는 일 |
|---|---|
| **Amazon S3** | 게임(`index.html`)과 소개 페이지를 정적 웹사이트로 제공 |
| **AWS Lambda** | 함수 URL 하나로 방 만들기, 참가, 상태 주고받기, 나가기 처리 (Node.js, `mysql2`) |
| **Amazon RDS** | MySQL에 방마다 누가 들어와 있는지, 방장의 게임 상태와 참가자의 마지막 투구·스윙을 저장 |

**동작 방식**
- 방장이 방을 만들면 4글자 코드가 생기고, 참가자가 그 코드로 들어옵니다.
- 방장은 게임 상태(볼카운트, 점수, 주자, 마지막 투구)를, 참가자는 자기 투구 궤적이나 스윙(타이밍, 위치)을 Lambda로 보냅니다.
- 양쪽 다 0.3초마다 Lambda에 물어서 같은 방 사람들의 최신 상태를 받아옵니다 (폴링).
- **판정은 양쪽 브라우저가 같은 시드값으로 똑같이 계산합니다.** 서버는 우편함 역할만 해서, 통신이 0.3초 늦어도 타격 감각이 변하지 않습니다.
- 10초 넘게 소식이 없는 사람은 나간 것으로 봅니다.
- Lambda는 요청이 올 때만 돌기 때문에, 아무도 플레이하지 않으면 서버 비용이 거의 들지 않습니다.

---

## 폴더 구조

```
frontend/
  index.html              게임 전체 (HTML 파일 하나, Three.js 3D, WebAudio 효과음)
  funding.html            게임 소개 페이지
backend/
  lambda/index.mjs        Lambda 함수 코드
  lambda/package.json     의존성 (mysql2)
  lambda/test-event.json  Lambda 콘솔 테스트용 이벤트
  lambda.zip              Lambda에 바로 업로드하는 패키지 (node_modules 포함)
  schema.sql              DB 테이블 (Lambda가 처음 실행될 때 자동 생성)
s3/bucket-policy.json     S3 공개 읽기 정책 예시
local/dev-server.mjs      AWS 없이 내 컴퓨터에서 2인 대전 테스트하는 서버
docs/                     README 스크린샷
```

- 게임 밸런스 숫자(능력치 공식, 구속 공식, 수비수 반응 속도, 봇 스트라이크 비율 등)는 전부 `frontend/index.html` 위쪽의 `const BAL={...}` 블록에 모여 있습니다.
- 대전 서버 주소는 `frontend/index.html` 맨 위의 `const API_URL='...'` 한 줄입니다. 비워두면 1인 모드만 동작합니다.

---

## 배포 방법

실제 배포는 수업용 AWS 계정(`us-east-1`, 버지니아 북부)에서 했습니다.

### 1. RDS
수업에서 제공된 RDS(MySQL)와 **학생별 DB 계정**(`user_XX` / `db_XX`)을 그대로 사용합니다.
Lambda가 처음 실행될 때 `db_XX` 안에 `makyu_presence` 테이블 하나만 만들기 때문에, 같은 DB의 다른 테이블은 건드리지 않습니다.

> RDS를 새로 만든다면 `schema.sql`을 참고하세요. Lambda가 DB와 테이블을 자동으로 만들어 줍니다.

### 2. Lambda
1. **함수 생성** → 런타임 **Node.js 20.x 이상**
   - 수업 계정에서는 함수 이름을 **IAM 사용자 이름으로 시작**하게 짓고(예: `kusj-dl-35-makyu`), 실행 역할은 기존 역할(`Nxt-Lambda-Basic-Role`)을 고릅니다.
   - 만든 직후 1~2분 동안 "권한 없음"이 뜰 수 있습니다. 소유자 태그가 자동으로 붙을 때까지 기다리면 됩니다.
2. **코드** → 업로드 → `.zip` 파일 → `backend/lambda.zip`
3. **구성 → 일반 구성**: 제한 시간 10초, 메모리 256MB
4. **구성 → 환경 변수**

   | 키 | 값 |
   |---|---|
   | `DB_HOST` | RDS 엔드포인트 |
   | `DB_USER` | 학생 DB 계정 (예: `user_35`) |
   | `DB_PASSWORD` | 학생 DB 비밀번호 |
   | `DB_NAME` | 학생 DB 이름 (예: `db_35`) |

5. **테스트** 탭에서 `backend/lambda/test-event.json`을 실행해 `{"ok":true,...}`가 나오면 DB 연결 성공입니다.
6. **구성 → 함수 URL → 생성**: 인증 유형 **NONE**, CORS는 체크하지 않습니다 (코드에서 처리).

> RDS가 퍼블릭 주소로 열려 있으면 Lambda를 VPC에 넣지 않아도 됩니다. RDS가 비공개라면 **구성 → RDS 데이터베이스 → RDS 데이터베이스에 연결**로 VPC를 연결하세요.

### 3. S3
1. `frontend/index.html` 맨 위 `API_URL`에 함수 URL을 넣습니다.
2. 정적 웹사이트 호스팅이 켜진 버킷에 `index.html`과 `funding.html`을 올립니다.
3. `http://버킷이름.s3-website-리전.amazonaws.com/폴더/index.html`로 접속합니다.

### 4. 2인 대전 해보기
- 두 기기에서 게임 주소를 엽니다.
- 한쪽: **2인 대전 → 방 만들기** → 코드 4글자 확인
- 다른 쪽: **2인 대전 → 코드 입력 → 참가**

---

## 문제 해결

| 화면 메시지 / 로그 | 원인과 해결 |
|---|---|
| "2인 대전 서버가 설정 안 됐어" | `index.html`의 `API_URL`이 비어 있음 |
| "대전 서버에 연결을 못 했어" | 함수 URL 오타, 또는 함수 URL이 없음 |
| "방을 못 만들었어 (db)" | Lambda가 DB에 접속 못 함. CloudWatch 로그를 확인 |
| 로그: `Access denied ... (using password: NO)` | `DB_PASSWORD`가 비어 있음. 입력 후 **저장**까지 눌러야 적용됨 |
| 로그: `Access denied ... (using password: YES)` | 사용자 이름이나 비밀번호가 틀림. 학생 계정(`user_XX`)인지 확인 |
| 첫 연결만 5~10초 걸림 | Lambda 콜드스타트. 정상 |
| `/makyu/`로 접속하면 안 열림 | 주소 끝에 `index.html`까지 붙여서 접속 |

로그는 Lambda → **모니터링 → CloudWatch 로그 보기**에서 볼 수 있습니다.

---

## 로컬에서 테스트

AWS 없이 내 컴퓨터의 MySQL로 똑같이 돌려볼 수 있습니다. Lambda 코드를 그대로 씁니다.

```bash
cd backend/lambda && npm install && cd ../..
DB_HOST=127.0.0.1 DB_USER=root DB_PASSWORD=비밀번호 DB_NAME=makyu node local/dev-server.mjs
```

브라우저 두 창에서 `http://localhost:8080/?api=http://localhost:8080/api`를 열고 방 만들기와 참가를 해보면 됩니다.

---

## 서버 API

모든 요청은 함수 URL로 `POST`하며, body는 JSON입니다.

| `op` | 보내는 값 | 응답 |
|---|---|---|
| `sync` | `room`, `peer`, `data`(선택) | `{ok, peers:[{peer, data}]}`: 같은 방에서 10초 안에 소식이 있었던 사람들 |
| `leave` | `room`, `peer` | `{ok}` |
| `health` | 없음 | `{ok, online}`: DB 연결 확인, 지금 접속자 수 |

- `room`: `mk-` + 방 코드 (소문자)
- `peer`: 브라우저 탭마다 만드는 랜덤 ID
- `data`: 방장은 `{r:'host', st:게임상태, ch:채팅}`, 참가자는 `{r:'guest', act:투구 또는 스윙, ch:채팅}` (최대 16KB)

---

## 기술 스택

- **프론트엔드**: HTML, CSS, JavaScript (프레임워크 없음), [Three.js](https://threejs.org/) r149, WebAudio
- **백엔드**: AWS Lambda (Node.js, `mysql2`), Lambda 함수 URL
- **데이터베이스**: Amazon RDS for MySQL
- **호스팅**: Amazon S3 정적 웹사이트 호스팅

## 팀

고려대학교 세종캠퍼스 클라우드 서비스 수업 팀 08

<!-- 팀원 이름과 역할을 여기에 적어주세요 -->
