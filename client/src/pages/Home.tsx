import { useMemo, useState } from "react";
import { GitBranch, MessageCircle, Plus, Star } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { AppHeader, BottomTabBar, SealedSticker, timeAgo, useFeatures } from "@/components/GitBay";
import { cn } from "@/lib/utils";

const STACKS = ["전체", "Next.js", "Python", "Rust", "TypeScript", "Go", "Java"];
const TRADE_FILTERS = [
  { key: "all", label: "전체" },
  { key: "sale", label: "판매" },
  { key: "exchange", label: "교환" },
  { key: "free", label: "무료나눔" },
];
const TAG_FILTERS = ["완주 가능", "심폐소생 필요"];

function tradeLabel(type: string) {
  if (type === "free") return "무료나눔";
  if (type === "exchange") return "물물교환";
  return "판매";
}

function statusBadge(status: string) {
  if (status === "reserved") return <span className="rounded bg-[#ff6f0f] px-1.5 py-0.5 text-[10px] font-bold text-white">예약중</span>;
  if (status === "transferred") return <span className="rounded bg-[#495057] px-1.5 py-0.5 text-[10px] font-bold text-white">이관완료</span>;
  if (status === "donated") return <span className="rounded bg-[#7048e8] px-1.5 py-0.5 text-[10px] font-bold text-white">수거함</span>;
  return null;
}

export default function Home() {
  const { user, loading } = useAuth();
  const [stack, setStack] = useState("전체");
  const [trade, setTrade] = useState("all");
  const [tag, setTag] = useState<string | null>(null);
  const { byKey } = useFeatures();
  const chatFeature = byKey("gitdang_chat");

  const list = trpc.projects.list.useQuery({
    stack: stack === "전체" ? undefined : stack,
    tradeType: trade === "all" ? undefined : trade,
    tag: tag ?? undefined,
  });
  const toggleStar = trpc.projects.toggleStar.useMutation({
    onSuccess: () => list.refetch(),
    onError: e => toast.error(e.message),
  });

  const projects = useMemo(() => list.data ?? [], [list.data]);

  return (
    <div className="gb-shell pb-24">
      <AppHeader stack={stack} onStackChange={setStack} />

      {/* Filter chips */}
      <div className="sticky top-[57px] z-20 border-b border-[#f1f3f5] bg-white px-4 py-2.5">
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TRADE_FILTERS.map(f => (
            <button
              key={f.key}
              type="button"
              onClick={() => setTrade(f.key)}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-[13px] font-medium",
                trade === f.key ? "border-[#212529] bg-[#212529] text-white" : "border-[#dee2e6] bg-white text-[#495057]",
              )}
            >
              {f.label}
            </button>
          ))}
          <span className="mx-1 my-1 w-px shrink-0 bg-[#f1f3f5]" />
          {TAG_FILTERS.map(t => (
            <button
              key={t}
              type="button"
              onClick={() => setTag(tag === t ? null : t)}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-[13px] font-medium",
                tag === t ? "border-[#ff6f0f] bg-[#fff4e6] text-[#ff6f0f]" : "border-[#dee2e6] bg-white text-[#495057]",
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      <main>
        {list.isLoading ? (
          <div className="space-y-4 px-4 py-6">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="flex gap-3">
                <div className="h-[104px] w-[104px] shrink-0 animate-pulse rounded-xl bg-[#f1f3f5]" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-4 w-4/5 animate-pulse rounded bg-[#f1f3f5]" />
                  <div className="h-3 w-2/3 animate-pulse rounded bg-[#f1f3f5]" />
                  <div className="h-3 w-1/3 animate-pulse rounded bg-[#f1f3f5]" />
                </div>
              </div>
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <GitBranch className="mx-auto h-10 w-10 text-[#ced4da]" />
            <p className="mt-3 text-[15px] font-medium text-[#495057]">아직 등록된 매물이 없어요</p>
            <p className="mt-1 text-sm text-[#868e96]">방치 중인 사이드 프로젝트 레포를 첫 분양으로 올려보세요.</p>
            <Link href="/projects/new" className="mt-5 inline-block rounded-xl bg-[#ff6f0f] px-5 py-3 text-sm font-bold text-white">
              + 첫 매물 등록하기
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-[#f1f3f5]">
            {projects.map(p => (
              <li key={p.id}>
                <Link href={`/projects/${p.id}`} className="relative flex gap-3 px-4 py-4 active:bg-[#f8f9fa]">
                  <div className="relative h-[104px] w-[104px] shrink-0 overflow-hidden rounded-xl bg-[#f1f3f5]">
                    {p.thumbnailUrl ? (
                      <img src={p.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <GitBranch className="h-8 w-8 text-[#adb5bd]" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-1.5">
                      <h3 className="line-clamp-2 flex-1 text-[15px] font-medium leading-snug text-[#212529]">{p.title}</h3>
                      {statusBadge(p.status)}
                    </div>
                    <p className="mt-1 truncate text-xs text-[#868e96]">
                      {p.primaryLang ?? "언어 미상"} · 마지막 커밋 {timeAgo(p.lastCommitAt)}
                    </p>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span className="text-xs font-medium text-[#ff6f0f]">{(p.commitTemp / 10).toFixed(1)}°C</span>
                      {p.tags?.map(t => (
                        <span key={t} className="rounded bg-[#f1f3f5] px-1.5 py-0.5 text-[10px] text-[#495057]">{t}</span>
                      ))}
                      {p.isTest && <span className="rounded bg-[#212529] px-1.5 py-0.5 text-[10px] font-bold text-white">TEST</span>}
                    </div>
                    <div className="mt-1.5 flex items-end justify-between">
                      <span className={cn("text-[15px] font-bold", p.price === 0 ? "text-[#ff6f0f]" : "text-[#212529]")}>
                        {p.tradeType === "free" || p.price === 0 ? "무료나눔" : `${p.price.toLocaleString()} 옥토코인`}
                        {p.tradeType === "exchange" && <span className="ml-1 text-xs font-medium text-[#868e96]">교환</span>}
                      </span>
                      <span className="flex items-center gap-2 text-xs text-[#868e96]">
                        <button
                          type="button"
                          onClick={e => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (!user) { toast.error("로그인 후 Star를 누를 수 있어요"); return; }
                            toggleStar.mutate({ projectId: p.id });
                          }}
                          className="flex items-center gap-0.5"
                          aria-label="Star"
                        >
                          <Star className={cn("h-3.5 w-3.5", p.starred && "fill-[#ff6f0f] text-[#ff6f0f]")} />
                          {p.starCount}
                        </button>
                        <span className="flex items-center gap-0.5">
                          <MessageCircle className="h-3.5 w-3.5" />
                          깃당챗
                          {chatFeature && !chatFeature.allowed && (
                            <span className="gb-sealed-tape ml-0.5 rounded-sm px-1 py-px text-[8px] font-bold leading-none">SEALED</span>
                          )}
                        </span>
                      </span>
                    </div>
                  </div>
                  {p.isTest && <SealedSticker feature={undefined} className="absolute right-3 top-3" compact />}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {!loading && user && (
          <p className="px-4 py-3 text-center text-[11px] text-[#adb5bd]">깃당이세요? · {user.name ?? "개발자"}님, 오늘도 방치 레포를 구출해요 🥕</p>
        )}
      </main>

      {/* Floating write button */}
      <Link
        href="/projects/new"
        className="fixed bottom-24 right-4 z-40 flex items-center gap-1 rounded-full bg-[#ff6f0f] px-4 py-3 text-sm font-bold text-white shadow-lg shadow-[#ff6f0f]/30 active:bg-[#e85d04]"
        style={{ marginRight: "max(0px, calc((100vw - 430px) / 2))" }}
      >
        <Plus className="h-4 w-4" /> 글쓰기
      </Link>

      <BottomTabBar />
    </div>
  );
}
