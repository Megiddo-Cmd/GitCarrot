import { getDb, createProject, getUserById } from "../server/db";
import { users } from "../drizzle/schema";
import { parseGitHubRepo } from "../server/github";

const DEMOS = [
  {
    title: "Node로 만든 게시판 API 서버, 졸업하고 방치 중이에요",
    repoUrl: "https://github.com/expressjs/express",
    description: "회원가입/게시글 CRUD까지 된 Express API 서버입니다. DB 연동만 하면 바로 서비스 가능해요. 개인 프로젝트로 시작해서 졸업 후 방치 중이라 분양합니다.",
    tradeType: "sale" as const,
    price: 500,
    exchangeCondition: "README 보완 PR 주시면 할인 협의 가능",
    defects: "API 키 교체 필요 · 테스트 코드 없음",
    includesDomain: false, includesDesign: false, includesUsers: false,
    manual: { primaryLang: "JavaScript", todoCount: 12, licenseType: "MIT", issueCount: 34 },
    commitTemp: 412, tags: ["완주 가능"],
  },
  {
    title: "Vue2 관리자 대시보드 (레거시, 양육 조건 협의)",
    repoUrl: "https://github.com/vuejs/vue",
    description: "차트/테이블 중심의 관리자 대시보드 프로토타입입니다. Vue3 마이그레이션부터 시작하시면 좋은 챌린지예요.",
    tradeType: "exchange" as const,
    price: 0,
    exchangeCondition: "React/Next 프로젝트와 교환 원해요",
    defects: "빌드 에러 있음 (노드 버전 문제) · README 참고",
    includesDomain: false, includesDesign: true, includesUsers: false,
    manual: { primaryLang: "JavaScript", todoCount: 28, licenseType: "MIT", issueCount: 120 },
    commitTemp: 365, tags: ["심폐소생 필요"],
  },
  {
    title: "파이썬 웹 크롤러 도구 모음 무료나눔",
    repoUrl: "https://github.com/psf/requests",
    description: "뉴스/쇼핑 크롤러 스크립트 모음입니다. requests 기반으로 가볍게 만들었어요. 필요한 분 가져가세요.",
    tradeType: "free" as const,
    price: 0,
    exchangeCondition: "크레딧 표기만 부탁드려요",
    defects: "일부 사이트 셀렉터 만료",
    includesDomain: false, includesDesign: false, includesUsers: false,
    manual: { primaryLang: "Python", todoCount: 6, licenseType: "Apache-2.0", issueCount: 18 },
    commitTemp: 389, tags: ["완주 가능", "무료나눔"],
  },
  {
    title: "Rust 비동기 채팅 서버 프로토타입",
    repoUrl: "https://github.com/tokio-rs/tokio",
    description: "Tokio 기반 WebSocket 채팅 서버 프로토타입입니다. 룸/닉네임 기능까지 구현했고, 성능 측정은 아직이에요.",
    tradeType: "sale" as const,
    price: 1200,
    exchangeCondition: "양육 조건: 월 1회 커밋 약속",
    defects: "README 참고 · 인증 로직 미완성",
    includesDomain: true, includesDesign: false, includesUsers: false,
    manual: { primaryLang: "Rust", todoCount: 19, licenseType: "MIT", issueCount: 9 },
    commitTemp: 401, tags: ["완주 가능"],
  },
  {
    title: "Next.js 개인 블로그 템플릿, 디자인 포함 분양",
    repoUrl: "https://github.com/vercel/next.js",
    description: "MDX 블로그 템플릿입니다. 다크모드/검색/태그 기능 포함, 디자인 시스템까지 갖춰져 있어요.",
    tradeType: "sale" as const,
    price: 800,
    exchangeCondition: "",
    defects: "댓글 기능은 스텁 상태",
    includesDomain: true, includesDesign: true, includesUsers: true,
    manual: { primaryLang: "TypeScript", todoCount: 4, licenseType: "MIT", issueCount: 15 },
    commitTemp: 438, tags: ["완주 가능"],
  },
];

async function main() {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const allUsers = await db.select().from(users).limit(1);
  const owner = allUsers[0];
  if (!owner) {
    console.log("No users yet — skipping seed (owner appears on first login)");
    process.exit(0);
  }
  const fresh = await getUserById(owner.id);
  let created = 0;
  for (const d of DEMOS) {
    const parsed = await parseGitHubRepo(d.repoUrl).catch(() => null);
    const health = parsed ?? {
      fullName: d.repoUrl.replace("https://github.com/", ""),
      primaryLang: d.manual.primaryLang,
      langRatio: { [d.manual.primaryLang]: 100 },
      lastCommitAt: new Date(Date.now() - 200 * 86400000),
      todoCount: d.manual.todoCount,
      licenseType: d.manual.licenseType,
      issueCount: d.manual.issueCount,
      ogImage: `https://opengraph.githubassets.com/1/${d.repoUrl.replace("https://github.com/", "")}`,
    };
    await createProject({
      ownerId: owner.id,
      ownerName: fresh?.name ?? owner.name ?? null,
      title: d.title,
      repoUrl: d.repoUrl,
      repoFullName: health.fullName,
      description: d.description,
      tradeType: d.tradeType,
      price: d.price,
      exchangeCondition: d.exchangeCondition || null,
      defects: d.defects,
      includesDomain: d.includesDomain,
      includesDesign: d.includesDesign,
      includesUsers: d.includesUsers,
      primaryLang: health.primaryLang,
      langRatio: JSON.stringify(health.langRatio ?? {}),
      lastCommitAt: health.lastCommitAt,
      todoCount: health.todoCount,
      licenseType: health.licenseType,
      issueCount: health.issueCount,
      commitTemp: d.commitTemp,
      tags: d.tags,
      thumbnailUrl: health.ogImage,
      isTest: false,
    });
    created++;
    console.log(`seeded: ${d.title} (parsed=${parsed !== null})`);
  }
  console.log(`Done. ${created} demo listings created.`);
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
