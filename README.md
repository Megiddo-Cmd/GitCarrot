# 깃당근 (GitBay / GitCarrot)

방치되거나 미완성된 사이드 프로젝트(Git 레포지토리)를 당근마켓처럼 사고팔거나 물물교환·무료나눔하는 개발자 중고거래 플랫폼입니다.

- 결제: 플랫폼 전용 재화 **옥토코인(Octocoin)** 에스크로 → 수령 → 즉시 자동 현금화
- 핵심 기능: 매물 피드·상세·등록(GitHub 메타데이터 자동 파싱), 깃당챗(상용구·PR 네고·시크릿 키 마스킹·이관 체크리스트), 레포 헌옷수거함(입양권), 무덤 레포 랜덤박스, 나의 깃당(커밋 온도·지갑·정산 계좌)
- **SEALED 봉인 시스템**: 가입자 임계치(깃당챗·옥토코인 50명, 수거함 150명, 랜덤박스 300명) 도달 전까지 UI·API를 동시에 봉인하고, 내부 테스터/관리자는 우회 접근 가능. 관리자 페이지 `/admin/flags`에서 즉시 제어

## 기술 스택

React 19 + Vite + Tailwind CSS / Express + tRPC / Drizzle ORM (MySQL) / Manus OAuth

## 실행 방법

```bash
pnpm install
pnpm db:migrate   # 마이그레이션 적용 (DATABASE_URL 필요)
pnpm dev          # 개발 서버 (PORT 기본 3000)
pnpm build        # 프로덕션 빌드 → dist/index.js + dist/public/
pnpm start        # 프로덕션 서버
pnpm check        # 타입 체크
```

데모 매물 시드: `pnpm tsx scripts/seed-demo.ts` (로그인한 사용자가 1명 이상 있어야 동작)

## 라우트

| 경로 | 화면 |
|---|---|
| `/` | 매물 피드 |
| `/projects/new` | GitHub 연동 매물 등록 |
| `/projects/[id]` | 매물 상세 + 레포 건강 상태표 |
| `/chat`, `/chat/[roomId]` | 깃당챗 목록·대화방 |
| `/drop` | 레포 헌옷수거함 |
| `/random` | 무덤 레포 랜덤박스 |
| `/me` | 나의 깃당 (지갑·원장·정산 계좌) |
| `/admin/flags` | 관리자 전용 SEALED 플래그 제어 |

## 환경 변수

| 변수 | 설명 |
|---|---|
| `DATABASE_URL` | MySQL 접속 문자열 (필수) |
| `PORT` | 서버 포트 (기본 3000) |
| `GITHUB_TOKEN` | GitHub API 레이트 리밋 완화용 (선택) |
| `GITBAY_TESTER_OPENIDS` | SEALED 우회 테스터 openId 목록, 쉼표 구분 (선택) |

## Vercel 배포

이 저장소는 Express 서버 + 정적 프론트엔드를 함께 서빙하는 풀스택 구조입니다. Vercel에서는 아래처럼 설정하세요.

- Framework: Other (또는 Vite)
- Build Command: `pnpm build`
- Output Directory: `dist/public`
- 서버(`dist/index.js`)는 Node 런타임으로 실행해야 하며, Vercel Functions 어댑터(`api/index.ts` 등)로 래핑하거나 별도 호스팅이 필요합니다. 자세한 내용은 아래 "배포 참고" 참조

### 배포 참고

`server/_core/index.ts`는 Express 앱을 자체 HTTP 서버로 띄우는 구조라, Vercel에 그대로 올리면 정적 파일만 배포되고 API(`/api/trpc`)는 동작하지 않습니다. Vercel 배포 시에는 다음 중 하나를 선택하세요.

1. **API를 Vercel Function으로 래핑**: `api/index.ts`에서 Express 앱을 export 하고 `vercel.json`의 rewrites로 `/api/*`를 함수로 보냅니다.
2. **분리 배포**: 프론트엔드는 Vercel, 서버는 별도 Node 호스팅(Railway/Render 등)에 배포하고 `DATABASE_URL`과 OAuth 콜백 도메인을 맞춥니다.

또한 Manus OAuth(`server/_core/oauth.ts`, `sdk.ts`)는 Manus 플랫폼 콜백 URL에 의존하므로, Vercel 도메인으로 전환 시 OAuth 클라이언트 설정(콜백 URL 허용 목록) 변경이 필요합니다.
