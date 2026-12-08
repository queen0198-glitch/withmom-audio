# 위드맘 오디오북 음원 앱

여러 지점이 같은 R2 음원 저장소(`withmom-my-audio-book`, 읽기 전용)를 함께 쓰고, 회원은 지점마다 따로 관리하는 음원 청취 웹앱입니다.
ERC 도서관리 앱과는 완전히 별개의 프로그램입니다(Worker, D1, 저장소 모두 따로).

- 통합관리(지점 추가·관리): `/admin/`
- 지점 관리자: `/a/{지점코드}/` (예: `/a/uiwang-gwacheon/`)
- 회원: `/b/{지점코드}/` (예: `/b/uiwang-gwacheon/`)
- 링크마다 바탕화면/홈 화면 바로가기가 따로 설치됩니다.
- 시작 지점은 의왕과천점 1곳이며, 회원은 등록할 때 의왕/과천으로 구분합니다.

## 내 컴퓨터에서 바로 시연하기
필요한 것: [Node.js](https://nodejs.org) 20 이상(LTS), Git. (선택) ffmpeg 가 있으면 샘플 음원도 만들어집니다.

```bash
git clone https://github.com/queen0198-glitch/withmom-audio.git
cd withmom-audio
npm install
npm run demo
```
화면에 나오는 주소를 브라우저로 열고, 함께 나오는 시연용 아이디·비밀번호·PIN 으로 로그인합니다.
끝내려면 Ctrl + C, 처음 상태로 다시 시작하려면 `npm run demo -- --reset`.
시연은 내 컴퓨터 안의 가상 데이터베이스·저장소만 쓰며 실제 Cloudflare 계정과 R2 에는 접근하지 않습니다.

## 로컬 개발
```bash
npm install
cp .dev.vars.example .dev.vars   # 값 채우기 (커밋 금지)
npm run seed:audio               # 샘플 음원을 로컬 R2 시뮬레이터에만 저장
npm run db:migrate:local         # 로컬 D1 에 스키마 적용
npm run seed:dev                 # 로컬 D1 에 테스트 계정 (아래 참고)
npm run dev                      # http://localhost:8787
npm test
node scripts/smoke-step1.mjs     # dev 서버가 켜진 상태에서 통합 점검(로그인·권한)
node scripts/smoke-step2.mjs     # 지점·관리자 관리
node scripts/smoke-step3.mjs     # 회원 관리
node scripts/smoke-step4.mjs     # 음원 목록·검색 (샘플 음원 필요)
node scripts/smoke-step5.mjs     # 보호 스트리밍
```

로컬 테스트 계정(로컬 전용): 통합관리자 `choi0198` / 지점 관리자 `uwgc-admin` (비밀번호는 `.dev.vars` 의 SUPER_ADMIN_INITIAL_PASSWORD, 시드 스크립트 참고), 회원 PIN `HGD1234`(의왕), `KGC5678`(과천).

통합관리자 최초 계정은 DB 에 통합관리자가 없을 때 `SUPER_ADMIN_ID` 와 `SUPER_ADMIN_INITIAL_PASSWORD` 로 처음 로그인하면 만들어집니다.
로컬 개발은 원격 Cloudflare R2/D1 에 접근하지 않습니다.
