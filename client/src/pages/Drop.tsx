import { Archive, GitBranch, Ticket } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { AppHeader, BottomTabBar, timeAgo } from "@/components/GitBay";

export default function Drop() {
  const { user, loading } = useAuth();
  const list = trpc.drop.list.useQuery(undefined, { enabled: Boolean(user) });
  const utils = trpc.useUtils();
  const donate = trpc.drop.donate.useMutation({
    onSuccess: d => { toast.success(`기부 완료! 입양권 ${d.tickets}장이 생겼어요`); utils.drop.list.invalidate(); utils.wallet.me.invalidate(); },
    onError: e => toast.error(e.message),
  });
  const claim = trpc.drop.claim.useMutation({
    onSuccess: d => { toast.success(d.message); utils.drop.list.invalidate(); utils.wallet.me.invalidate(); },
    onError: e => toast.error(e.message),
  });
  const wallet = trpc.wallet.me.useQuery(undefined, { enabled: Boolean(user) });

  if (!loading && !user) {
    return (
      <div className="gb-shell pb-24">
        <AppHeader showSearch={false} />
        <div className="px-6 py-20 text-center">
          <p className="text-[15px] font-medium text-[#495057]">레포 헌옷수거함을 이용하려면 로그인이 필요해요</p>
          <button type="button" onClick={() => startLogin()} className="mt-4 rounded-xl bg-[#ff6f0f] px-5 py-3 text-sm font-bold text-white">로그인하고 시작하기</button>
        </div>
        <BottomTabBar />
      </div>
    );
  }

  const mine = list.data?.mine ?? [];
  const donated = list.data?.donated ?? [];

  return (
    <div className="gb-shell pb-24">
      <AppHeader showSearch={false} />
      <main className="px-4 py-4">
        <div className="flex items-center gap-2">
          <Archive className="h-5 w-5 text-[#ff6f0f]" />
          <h1 className="text-lg font-bold text-[#212529]">레포 헌옷수거함</h1>
        </div>
        <p className="mt-1 text-sm leading-relaxed text-[#868e96]">
          실행 가능 + README가 갖춰진 방치 레포 1개를 기부하면 <b className="text-[#ff6f0f]">입양권 1장</b> 발급! 입양권으로 다른 방치 레포 1개를 수령할 수 있어요.
        </p>
        <div className="mt-3 flex items-center gap-2 rounded-2xl bg-[#fff4e6] px-4 py-3">
          <Ticket className="h-5 w-5 text-[#ff6f0f]" />
          <span className="text-sm font-bold text-[#212529]">내 입양권</span>
          <span className="ml-auto text-lg font-bold text-[#ff6f0f]">{wallet.data?.adoptionTickets ?? 0}장</span>
        </div>

        <h2 className="mt-6 text-[15px] font-bold text-[#212529]">기부할 내 레포</h2>
        {list.isLoading ? (
          <div className="mt-3 h-20 animate-pulse rounded-2xl bg-[#f1f3f5]" />
        ) : mine.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-dashed border-[#dee2e6] px-4 py-6 text-center">
            <p className="text-sm text-[#868e96]">기부할 수 있는 내 매물이 없어요</p>
            <Link href="/projects/new" className="mt-2 inline-block text-sm font-bold text-[#ff6f0f]">+ 매물 등록하기</Link>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-[#f1f3f5]">
            {mine.map(p => (
              <li key={p.id} className="flex items-center gap-3 py-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#f1f3f5]">
                  <GitBranch className="h-5 w-5 text-[#868e96]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[#212529]">{p.title}</p>
                  <p className="truncate text-xs text-[#868e96]">{p.primaryLang ?? "언어 미상"} · 마지막 커밋 {timeAgo(p.lastCommitAt)}</p>
                </div>
                <button
                  type="button"
                  disabled={donate.isPending}
                  onClick={() => donate.mutate({ projectId: p.id })}
                  className="shrink-0 rounded-xl bg-[#212529] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  기부하기
                </button>
              </li>
            ))}
          </ul>
        )}

        <h2 className="mt-7 text-[15px] font-bold text-[#212529]">입양 대기 중인 레포</h2>
        {donated.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-[#f8f9fa] px-4 py-6 text-center text-sm text-[#868e96]">아직 수거함에 들어온 레포가 없어요. 첫 기부자가 되어보세요!</p>
        ) : (
          <ul className="mt-2 space-y-2.5">
            {donated.map(p => (
              <li key={p.id} className="rounded-2xl border border-[#f1f3f5] p-3.5">
                <div className="flex items-center gap-2.5">
                  {p.thumbnailUrl ? (
                    <img src={p.thumbnailUrl} alt="" className="h-11 w-11 rounded-lg object-cover" />
                  ) : (
                    <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#f1f3f5]"><GitBranch className="h-5 w-5 text-[#868e96]" /></div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[#212529]">{p.title}</p>
                    <p className="truncate text-xs text-[#868e96]">{p.repoFullName ?? p.repoUrl}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#7048e8] px-2 py-0.5 text-[10px] font-bold text-white">수거됨</span>
                </div>
                <button
                  type="button"
                  disabled={claim.isPending}
                  onClick={() => claim.mutate({ projectId: p.id, useTicket: true })}
                  className="mt-2.5 w-full rounded-xl bg-[#ff6f0f] py-2.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  입양권 1장으로 입양하기
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>
      <BottomTabBar />
    </div>
  );
}
