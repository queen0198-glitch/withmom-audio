# 위드맘 오디오북 음원 앱

여러 지점이 같은 R2 음원 저장소(`withmom-my-audio-book`, 읽기 전용)를 함께 쓰고, 회원은 지점마다 따로 관리하는 음원 청취 웹앱입니다.
ERC 도서관리 앱과는 완전히 별개의 프로그램입니다(Worker, D1, 저장소 모두 따로).

- 관리자: `/admin`
- 회원: `/b/{지점코드}` (예: `/b/uiwang`, `/b/gwacheon`)

## 로컬 개발
```bash
npm install
cp .dev.vars.example .dev.vars   # 값 채우기 (커밋 금지)
npm run seed:audio               # 샘플 음원을 로컬 R2 시뮬레이터에만 저장
npm run dev                      # http://localhost:8787
npm test
```
로컬 개발은 원격 Cloudflare R2/D1 에 접근하지 않습니다.
