import { useState } from "react";
import { ChevronLeft, Coins, Globe, MessageCircle, Share2, Star, UserPlus, Palette } from "lucide-react";
import { Link, useParams } from "wouter";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { CommitTempBar, SealedSticker, timeAgo, useFeatures } from "@/components/GitBay";
import { cn } from "@/lib/utils";

function statusLabel(s: string) {
  if (s === "reserved") return "예약중";
  if (s === "transferred") return "이관완료";
  if (s === "donated") return "수거함";
  return "분양 중";
}

export default function ProjectDetail() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const { user } = useAuth();
  const { byKey } = useFeatures();
  const chatFeature = byKey("gitdang_chat");
  const [opening, setOpening] = useState(false);

  const detail = trpc.projects.get.useQuery({ id }, { enabled: Number.isFinite(id) });
  const toggleStar = trpc.projects.toggleStar.useMutation({
    onSuccess: () => detail.refetch(),
    onError: e => toast.error(e.message),
  });
  const openRoom = trpc.chat.openRoom.useMutation({
    onSuccess: d => {
      window.location.href = `/chat/${d.roomId}`;
    },
    onError: e => {
      if (e.message.includes("FEATURE_SEALED")) {
        toast.error("깃당챗이 아직 SEALED 상태예요. 스티커를 눌러 진행률을 확인하세요");
      } else toast.error(e.message);
    },
  });

  if (detail.isLoading) {
    return (
      <div className="gb-shell px-4 py-6 pb-28">
        <div className="h-64 animate-pulse rounded-2xl bg-[#f1f3f5]" />
        <div className="mt-4 h-5 w-3/4 animate-pulse rounded bg-[#f1f3f5]" />
        <div className="mt-2 h-4 w-1/2 animate-pulse rounded bg-[#f1f3f5]" />
      </div>
    );
  }
  if (detail.error || !detail.data) {
    return (
      <div className="gb-shell px-6 py-20 text-center pb-28">
        <p className="text-[15px] font-medium text-[#495057]">매물을 찾을 수 없어요</p>
        <Link href="/" className="mt-4 inline-block rounded-xl bg-[#ff6f0f] px-5 py-3 text-sm font-bold text-white">홈으로 돌아가기</Link>
      </div>
    );
  }
  const p = detail.data;
  const langEntries = Object.entries(p.langRatio ?? {}).sort((a, b) => b[1] - a[1]);
  const isMine = user && user.id === p.ownerId;

  const onChat = () => {
    if (!user) { toast.error("로그인 후 깃당챗을 이용할 수 있어요"); return; }
    if (chatFeature && !chatFeature.allowed) {
      toast.error(`깃당챗 SEALED · ${chatFeature.current} / ${chatFeature.unlockThreshold}명`);
      return;
    }
    setOpening(true);
    openRoom.mutate({ projectId: p.id });
  };

  return (
    <div className="gb-shell pb-32">
      {/* Header */}
      <header className="sticky top-0 z-30 flex items-center gap-1 border-b border-[#f1f3f5] bg-white px-2 py-2">
        <Link href="/" className="rounded-full p-2 text-[#212529] hover:bg-[#f8f9fa]" aria-label="뒤로">
          <ChevronLeft className="h-6 w-6" />
        </Link>
        <span className="text-[15px] font-bold text-[#212529]">매물 상세</span>
        <button
          type="button"
          className="ml-auto rounded-full p-2 text-[#212529] hover:bg-[#f8f9fa]"
          aria-label="공유"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(window.location.href);
              toast.success("링크가 복사되었습니다");
            } catch {
              toast.error("복사에 실패했습니다");
            }
          }}
        >
          <Share2 className="h-5 w-5" />
        </button>
      </header>

      {/* Thumbnail */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#f1f3f5]">
        {p.thumbnailUrl ? (
          <img src={p.thumbnailUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-5xl">🥕</div>
        )}
        <span className="absolute left-4 top-4 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold text-white">{statusLabel(p.status)}</span>
        {p.isTest && <span className="absolute right-4 top-4 rounded bg-[#212529] px-2 py-1 text-[10px] font-bold text-white">TEST MODE</span>}
      </div>

      <main className="px-4">
        {/* Seller row */}
        <div className="flex items-center gap-3 border-b border-[#f1f3f5] py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#fff4e6] text-lg">🥕</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold text-[#212529]">{p.ownerName ?? "개발자"}</p>
            <p className="text-xs text-[#868e96]">{p.repoFullName ?? p.repoUrl}</p>
          </div>
          <div className="w-36 shrink-0">
            <CommitTempBar tempX10={p.ownerCommitTemp ?? p.commitTemp} label="커밋 온도" />
          </div>
        </div>

        <h1 className="mt-4 text-xl font-bold leading-snug text-[#212529]">{p.title}</h1>
        <p className="mt-1 text-sm text-[#868e96]">
          {p.primaryLang ?? "언어 미상"} · 마지막 커밋 {timeAgo(p.lastCommitAt)}
        </p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {p.tags.map(t => (
            <span key={t} className="rounded-full bg-[#fff4e6] px-2.5 py-1 text-xs font-medium text-[#ff6f0f]">{t}</span>
          ))}
          {p.includesDomain && (
            <span className="flex items-center gap-1 rounded-full bg-[#f1f3f5] px-2.5 py-1 text-xs text-[#495057]"><Globe className="h-3 w-3" /> 도메인 포함</span>
          )}
          {p.includesDesign && (
            <span className="flex items-center gap-1 rounded-full bg-[#f1f3f5] px-2.5 py-1 text-xs text-[#495057]"><Palette className="h-3 w-3" /> 디자인 포함</span>
          )}
          {p.includesUsers && (
            <span className="flex items-center gap-1 rounded-full bg-[#f1f3f5] px-2.5 py-1 text-xs text-[#495057]"><UserPlus className="h-3 w-3" /> 초기 유저 포함</span>
          )}
        </div>

        {p.description && <p className="mt-4 whitespace-pre-wrap text-[15px] leading-relaxed text-[#343a40]">{p.description}</p>}

        {/* Repo health table */}
        <section className="mt-6 rounded-2xl border border-[#f1f3f5] p-4">
          <h2 className="text-[15px] font-bold text-[#212529]">레포 건강 상태표</h2>
          <p className="mt-0.5 text-xs text-[#868e96]">GitHub API로 자동 파싱된 상태입니다</p>
          <dl className="mt-3 space-y-2.5 text-sm">
            <div className="flex justify-between"><dt className="text-[#868e96]">주 언어</dt><dd className="font-medium text-[#212529]">{p.primaryLang ?? "—"}</dd></div>
            {langEntries.length > 0 && (
              <div>
                <dt className="text-[#868e96]">언어 비율</dt>
                <dd className="mt-1.5 space-y-1">
                  {langEntries.slice(0, 4).map(([lang, ratio]) => (
                    <div key={lang} className="flex items-center gap-2 text-xs">
                      <span className="w-20 shrink-0 truncate text-[#495057]">{lang}</span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#f1f3f5]">
                        <span className="block h-full bg-[#ff6f0f]" style={{ width: `${Math.min(100, ratio)}%` }} />
                      </span>
                      <span className="w-10 shrink-0 text-right text-[#868e96]">{ratio}%</span>
                    </div>
                  ))}
                </dd>
              </div>
            )}
            <div className="flex justify-between"><dt className="text-[#868e96]">마지막 커밋</dt><dd className="font-medium text-[#212529]">{timeAgo(p.lastCommitAt)}</dd></div>
            <div className="flex justify-between"><dt className="text-[#868e96]">TODO / FIXME</dt><dd className="font-medium text-[#212529]">{p.todoCount}개</dd></div>
            <div className="flex justify-between"><dt className="text-[#868e96]">라이선스</dt><dd className="font-medium text-[#212529]">{p.licenseType ?? "미표기"}</dd></div>
            <div className="flex justify-between"><dt className="text-[#868e96]">최근 이슈</dt><dd className="font-medium text-[#212529]">{p.issueCount}개</dd></div>
          </dl>
          <div className="mt-3 border-t border-[#f1f3f5] pt-3">
            <CommitTempBar tempX10={p.commitTemp} label="이 레포 커밋 온도" />
          </div>
        </section>

        {/* Defects */}
        {p.defects && (
          <section className="mt-4 rounded-2xl bg-[#fff9db] p-4">
            <h2 className="text-sm font-bold text-[#212529]">하자 사항</h2>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-[#495057]">{p.defects}</p>
          </section>
        )}

        {/* Trade info */}
        <section className="mt-4 rounded-2xl border border-[#f1f3f5] p-4">
          <h2 className="flex items-center gap-1.5 text-[15px] font-bold text-[#212529]"><Coins className="h-4 w-4 text-[#ff6f0f]" /> 거래 정보</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-[#868e96]">거래 유형</dt><dd className="font-medium text-[#212529]">{p.tradeType === "free" ? "무료나눔" : p.tradeType === "exchange" ? "물물교환" : "판매"}</dd></div>
            <div className="flex justify-between"><dt className="text-[#868e96]">가격</dt><dd className="font-bold text-[#212529]">{p.price === 0 ? "무료나눔" : `${p.price.toLocaleString()} 옥토코인`}</dd></div>
            {p.exchangeCondition && (
              <div className="flex justify-between gap-4"><dt className="shrink-0 text-[#868e96]">교환 조건</dt><dd className="text-right font-medium text-[#212529]">{p.exchangeCondition}</dd></div>
            )}
            <div className="flex justify-between"><dt className="text-[#868e96]">결제 수단</dt><dd className="font-medium text-[#212529]">옥토코인 에스크로</dd></div>
          </dl>
        </section>

        <p className="mt-4 text-center text-[11px] leading-relaxed text-[#adb5bd]">
          GitHub Ownership Transfer로 소유권이 이전됩니다.<br />거래 전 이관 체크리스트를 꼭 확인하세요.
        </p>
      </main>

      {/* Fixed bottom bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[430px] border-t border-[#f1f3f5] bg-white px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (!user) { toast.error("로그인 후 Star를 누를 수 있어요"); return; }
              toggleStar.mutate({ projectId: p.id });
            }}
            className={cn(
              "flex flex-col items-center rounded-xl border px-3 py-1.5",
              p.starred ? "border-[#ff6f0f] bg-[#fff4e6]" : "border-[#dee2e6]",
            )}
            aria-label="Star 토글"
          >
            <Star className={cn("h-5 w-5", p.starred ? "fill-[#ff6f0f] text-[#ff6f0f]" : "text-[#495057]")} />
            <span className="text-[10px] font-medium text-[#868e96]">{p.starCount}</span>
          </button>
          <span className="h-9 w-px bg-[#f1f3f5]" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] font-bold leading-tight text-[#212529]">
              {p.price === 0 ? "무료나눔" : `${p.price.toLocaleString()} 옥토코인`}
            </p>
            <p className="truncate text-[11px] text-[#868e96]">{p.exchangeCondition ?? (p.tradeType === "exchange" ? "물물교환 조건은 깃당챗으로 협의" : "옥토코인 에스크로 결제")}</p>
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={onChat}
              disabled={opening || openRoom.isPending}
              className="flex items-center gap-1.5 rounded-xl bg-[#ff6f0f] px-4 py-3 text-sm font-bold text-white disabled:opacity-60 active:bg-[#e85d04]"
            >
              <MessageCircle className="h-4 w-4" />
              {isMine ? "내 매물이에요" : "깃당챗하기"}
            </button>
            {chatFeature && !chatFeature.allowed && !isMine && (
              <SealedSticker feature={chatFeature} className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap" compact />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
