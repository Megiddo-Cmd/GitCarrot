import { useState } from "react";
import { ChevronLeft, Loader2 } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { cn } from "@/lib/utils";

const TRADE_TYPES = [
  { key: "sale" as const, label: "판매", desc: "옥토코인으로 분양" },
  { key: "exchange" as const, label: "물물교환", desc: "다른 레포와 교환" },
  { key: "free" as const, label: "무료나눔", desc: "공짜로 양도" },
];

const inputCls =
  "w-full rounded-xl border border-[#dee2e6] bg-white px-3.5 py-3 text-[15px] text-[#212529] outline-none placeholder:text-[#adb5bd] focus:border-[#ff6f0f] focus:ring-2 focus:ring-[#ff6f0f]/25";

export default function ProjectNew() {
  const { user, loading } = useAuth();
  const [title, setTitle] = useState("");
  const [repoUrl, setRepoUrl] = useState("");
  const [description, setDescription] = useState("");
  const [tradeType, setTradeType] = useState<"sale" | "exchange" | "free">("sale");
  const [price, setPrice] = useState("");
  const [exchangeCondition, setExchangeCondition] = useState("");
  const [defects, setDefects] = useState("");
  const [includesDomain, setIncludesDomain] = useState(false);
  const [includesDesign, setIncludesDesign] = useState(false);
  const [includesUsers, setIncludesUsers] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [mLang, setMLang] = useState("");
  const [mLastCommit, setMLastCommit] = useState("");
  const [mTodo, setMTodo] = useState("");
  const [mLicense, setMLicense] = useState("");
  const [mIssues, setMIssues] = useState("");

  const create = trpc.projects.create.useMutation({
    onSuccess: d => {
      toast.success(d.parsed ? "레포 건강 상태가 자동 파싱되어 등록되었습니다" : "수동 입력으로 등록되었습니다");
      window.location.href = `/projects/${d.id}`;
    },
    onError: e => toast.error(e.message),
  });

  if (!loading && !user) {
    return (
      <div className="gb-shell px-6 py-20 text-center pb-28">
        <p className="text-[15px] font-medium text-[#495057]">매물 등록을 하려면 로그인이 필요해요</p>
        <button type="button" onClick={() => startLogin()} className="mt-4 rounded-xl bg-[#ff6f0f] px-5 py-3 text-sm font-bold text-white">
          로그인하고 시작하기
        </button>
      </div>
    );
  }

  const submit = () => {
    if (!title.trim()) { toast.error("제목을 입력하세요"); return; }
    if (!repoUrl.trim()) { toast.error("GitHub 레포 URL을 입력하세요"); return; }
    create.mutate({
      title: title.trim(),
      repoUrl: repoUrl.trim(),
      description: description.trim() || undefined,
      tradeType,
      price: tradeType === "sale" ? Math.max(0, Number(price) || 0) : 0,
      exchangeCondition: exchangeCondition.trim() || undefined,
      defects: defects.trim() || undefined,
      includesDomain,
      includesDesign,
      includesUsers,
      manual: manualOpen
        ? {
            primaryLang: mLang || undefined,
            lastCommitAt: mLastCommit || undefined,
            todoCount: mTodo ? Number(mTodo) : undefined,
            licenseType: mLicense || undefined,
            issueCount: mIssues ? Number(mIssues) : undefined,
          }
        : undefined,
    });
  };

  return (
    <div className="gb-shell pb-28">
      <header className="sticky top-0 z-30 flex items-center gap-1 border-b border-[#f1f3f5] bg-white px-2 py-2">
        <Link href="/" className="rounded-full p-2 text-[#212529] hover:bg-[#f8f9fa]" aria-label="뒤로">
          <ChevronLeft className="h-6 w-6" />
        </Link>
        <span className="text-[15px] font-bold text-[#212529]">매물 등록</span>
      </header>

      <main className="space-y-6 px-4 py-5">
        <section>
          <label className="text-sm font-bold text-[#212529]" htmlFor="repoUrl">GitHub 레포 URL *</label>
          <input
            id="repoUrl"
            value={repoUrl}
            onChange={e => setRepoUrl(e.target.value)}
            placeholder="https://github.com/username/repo"
            className={cn(inputCls, "mt-2")}
            inputMode="url"
          />
          <p className="mt-1.5 text-xs leading-relaxed text-[#868e96]">
            등록 시 주 언어 비율·마지막 커밋·TODO/FIXME·라이선스·이슈 수가 자동으로 파싱됩니다. 파싱에 실패하면 아래 수동 입력을 사용하세요.
          </p>
          <button type="button" onClick={() => setManualOpen(v => !v)} className="mt-2 text-xs font-medium text-[#ff6f0f]">
            {manualOpen ? "수동 입력 접기" : "수동 입력으로 건강 상태 채우기"}
          </button>
          {manualOpen && (
            <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl bg-[#f8f9fa] p-3">
              <input value={mLang} onChange={e => setMLang(e.target.value)} placeholder="주 언어 (예: TypeScript)" className={inputCls} />
              <input value={mLicense} onChange={e => setMLicense(e.target.value)} placeholder="라이선스 (예: MIT)" className={inputCls} />
              <input type="date" value={mLastCommit} onChange={e => setMLastCommit(e.target.value)} className={inputCls} aria-label="마지막 커밋일" />
              <input value={mTodo} onChange={e => setMTodo(e.target.value)} placeholder="TODO/FIXME 개수" inputMode="numeric" className={inputCls} />
              <input value={mIssues} onChange={e => setMIssues(e.target.value)} placeholder="최근 이슈 수" inputMode="numeric" className={inputCls} />
            </div>
          )}
        </section>

        <section>
          <label className="text-sm font-bold text-[#212529]" htmlFor="title">제목 *</label>
          <input id="title" value={title} onChange={e => setTitle(e.target.value)} placeholder="예: 방치된 Next.js 대시보드, 양육해 가세요" className={cn(inputCls, "mt-2")} maxLength={200} />
        </section>

        <section>
          <span className="text-sm font-bold text-[#212529]">거래 유형</span>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {TRADE_TYPES.map(t => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTradeType(t.key)}
                className={cn(
                  "rounded-2xl border px-3 py-3 text-left",
                  tradeType === t.key ? "border-[#ff6f0f] bg-[#fff4e6]" : "border-[#dee2e6] bg-white",
                )}
              >
                <span className="block text-sm font-bold text-[#212529]">{t.label}</span>
                <span className="mt-0.5 block text-[11px] text-[#868e96]">{t.desc}</span>
              </button>
            ))}
          </div>
        </section>

        {tradeType === "sale" && (
          <section>
            <label className="text-sm font-bold text-[#212529]" htmlFor="price">가격 (옥토코인)</label>
            <div className="relative mt-2">
              <input
                id="price"
                value={price}
                onChange={e => setPrice(e.target.value.replace(/[^0-9]/g, ""))}
                placeholder="0"
                inputMode="numeric"
                className={cn(inputCls, "pr-20")}
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-[#868e96]">OCT</span>
            </div>
          </section>
        )}

        <section>
          <label className="text-sm font-bold text-[#212529]" htmlFor="condition">희망 조건</label>
          <input
            id="condition"
            value={exchangeCondition}
            onChange={e => setExchangeCondition(e.target.value)}
            placeholder="예: README 한글화 해주실 분, 크레딧 표기 부탁드려요"
            className={cn(inputCls, "mt-2")}
          />
        </section>

        <section>
          <label className="text-sm font-bold text-[#212529]" htmlFor="desc">설명</label>
          <textarea id="desc" value={description} onChange={e => setDescription(e.target.value)} rows={4} placeholder="무슨 프로젝트인지, 어디까지 됐는지 솔직하게 적어주세요" className={cn(inputCls, "mt-2 resize-none")} />
        </section>

        <section>
          <label className="text-sm font-bold text-[#212529]" htmlFor="defects">하자 사항</label>
          <textarea
            id="defects"
            value={defects}
            onChange={e => setDefects(e.target.value)}
            rows={3}
            placeholder="예: README 참고 · 빌드 에러 있음 · API 키 교체 필요"
            className={cn(inputCls, "mt-2 resize-none")}
          />
        </section>

        <section>
          <span className="text-sm font-bold text-[#212529]">포함 여부</span>
          <div className="mt-2 space-y-1">
            {[
              { label: "도메인 포함", value: includesDomain, set: setIncludesDomain },
              { label: "디자인 포함", value: includesDesign, set: setIncludesDesign },
              { label: "초기 유저 포함", value: includesUsers, set: setIncludesUsers },
            ].map(row => (
              <button
                key={row.label}
                type="button"
                onClick={() => row.set(!row.value)}
                className="flex w-full items-center justify-between rounded-xl px-2 py-2.5 text-left text-[15px] text-[#212529] hover:bg-[#f8f9fa]"
                aria-pressed={row.value}
              >
                {row.label}
                <span className={cn("relative h-6 w-11 rounded-full transition-colors", row.value ? "bg-[#ff6f0f]" : "bg-[#dee2e6]")}>
                  <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", row.value ? "left-[22px]" : "left-0.5")} />
                </span>
              </button>
            ))}
          </div>
        </section>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[430px] border-t border-[#f1f3f5] bg-white px-4 py-3">
        <button
          type="button"
          onClick={submit}
          disabled={create.isPending}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff6f0f] py-3.5 text-[15px] font-bold text-white disabled:opacity-60 active:bg-[#e85d04]"
        >
          {create.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          {create.isPending ? "레포 건강 상태 파싱 중..." : "등록하기"}
        </button>
      </div>
    </div>
  );
}
