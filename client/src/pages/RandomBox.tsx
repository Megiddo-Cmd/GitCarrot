import { useState } from "react";
import { Gift, Loader2, Sparkles } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { AppHeader, BottomTabBar, CommitTempBar, timeAgo } from "@/components/GitBay";

type Drawn = {
  id: number;
  title: string;
  repoUrl: string;
  repoFullName: string | null;
  primaryLang: string | null;
  lastCommitAt: Date | string | null;
  todoCount: number;
  licenseType: string | null;
  commitTemp: number;
  thumbnailUrl: string | null;
  description: string | null;
  tags: string[];
};

export default function RandomBox() {
  const { user, loading } = useAuth();
  const [useTicket, setUseTicket] = useState(false);
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  const [spinning, setSpinning] = useState(false);
  const utils = trpc.useUtils();

  const wallet = trpc.wallet.me.useQuery(undefined, { enabled: Boolean(user) });
  const draw = trpc.randomBox.draw.useMutation({
    onSuccess: d => {
      setSpinning(true);
      setTimeout(() => {
        setDrawn(d.project as Drawn);
        setSpinning(false);
        utils.wallet.me.invalidate();
        toast.success("랜덤박스에서 레포가 배정되었어요!");
      }, 900);
    },
    onError: e => { setSpinning(false); toast.error(e.message); },
  });
  const claim = trpc.randomBox.claim.useMutation({
    onSuccess: () => toast.success("심폐소생 챌린지 시작! 깃당챗에서 이관을 약속해요"),
    onError: e => toast.error(e.message),
  });

  if (!loading && !user) {
    return (
      <div className="gb-shell pb-24">
        <AppHeader showSearch={false} />
        <div className="px-6 py-20 text-center">
          <p className="text-[15px] font-medium text-[#495057]">랜덤박스를 열려면 로그인이 필요해요</p>
          <button type="button" onClick={() => startLogin()} className="mt-4 rounded-xl bg-[#ff6f0f] px-5 py-3 text-sm font-bold text-white">로그인하고 시작하기</button>
        </div>
        <BottomTabBar />
      </div>
    );
  }

  return (
    <div className="gb-shell pb-24">
      <AppHeader showSearch={false} />
      <main className="px-4 py-4">
        <div className="flex items-center gap-2">
          <Gift className="h-5 w-5 text-[#ff6f0f]" />
          <h1 className="text-lg font-bold text-[#212529]">무덤 레포 랜덤박스</h1>
        </div>
        <p className="mt-1 text-sm leading-relaxed text-[#868e96]">
          일정 옥토코인 또는 입양권으로 미거래 방치 레포 1개를 무작위 배정받습니다. 심폐소생 챌린지용!
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setUseTicket(false)}
            className={`rounded-2xl border px-3 py-3 text-left ${!useTicket ? "border-[#ff6f0f] bg-[#fff4e6]" : "border-[#dee2e6] bg-white"}`}
          >
            <span className="block text-sm font-bold text-[#212529]">100 옥토코인</span>
            <span className="mt-0.5 block text-xs text-[#868e96]">보유 {wallet.data?.balance.toLocaleString() ?? 0} OCT</span>
          </button>
          <button
            type="button"
            onClick={() => setUseTicket(true)}
            className={`rounded-2xl border px-3 py-3 text-left ${useTicket ? "border-[#ff6f0f] bg-[#fff4e6]" : "border-[#dee2e6] bg-white"}`}
          >
            <span className="block text-sm font-bold text-[#212529]">입양권 1장</span>
            <span className="mt-0.5 block text-xs text-[#868e96]">보유 {wallet.data?.adoptionTickets ?? 0}장</span>
          </button>
        </div>

        <button
          type="button"
          disabled={draw.isPending || spinning}
          onClick={() => draw.mutate({ useTicket })}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#ff6f0f] py-4 text-[15px] font-bold text-white disabled:opacity-60 active:bg-[#e85d04]"
        >
          {draw.isPending || spinning ? <Loader2 className="h-5 w-5 animate-spin" /> : <Gift className="h-5 w-5" />}
          {spinning ? "무덤에서 레포를 건져오는 중..." : "랜덤박스 열기"}
        </button>

        {spinning && (
          <div className="mt-5 animate-pulse rounded-3xl bg-[#f1f3f5] p-6 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-[#ff6f0f]" />
            <p className="mt-2 text-sm font-medium text-[#868e96]">어떤 레포가 나올까요?</p>
          </div>
        )}

        {drawn && !spinning && (
          <div className="mt-5 overflow-hidden rounded-3xl border border-[#ff6f0f]/30">
            {drawn.thumbnailUrl && <img src={drawn.thumbnailUrl} alt="" className="h-40 w-full object-cover" />}
            <div className="p-4">
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-[#ff6f0f] px-2 py-0.5 text-[10px] font-bold text-white">랜덤 배정 완료</span>
                {drawn.tags.map(t => (
                  <span key={t} className="rounded-full bg-[#f1f3f5] px-2 py-0.5 text-[10px] font-medium text-[#495057]">{t}</span>
                ))}
              </div>
              <h2 className="mt-2 text-lg font-bold leading-snug text-[#212529]">{drawn.title}</h2>
              <p className="mt-0.5 truncate text-sm text-[#868e96]">{drawn.repoFullName ?? drawn.repoUrl}</p>
              {drawn.description && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#495057]">{drawn.description}</p>}
              <div className="mt-3 space-y-1.5 text-xs text-[#868e96]">
                <p>{drawn.primaryLang ?? "언어 미상"} · 마지막 커밋 {timeAgo(drawn.lastCommitAt)} · TODO {drawn.todoCount}개 · {drawn.licenseType ?? "라이선스 미표기"}</p>
                <CommitTempBar tempX10={drawn.commitTemp} label="커밋 온도" />
              </div>
              <div className="mt-4 flex gap-2">
                <Link href={`/projects/${drawn.id}`} className="flex-1 rounded-xl border border-[#dee2e6] py-3 text-center text-sm font-bold text-[#212529]">
                  상세 보기
                </Link>
                <button
                  type="button"
                  disabled={claim.isPending}
                  onClick={() => claim.mutate({ projectId: drawn.id })}
                  className="flex-1 rounded-xl bg-[#ff6f0f] py-3 text-sm font-bold text-white disabled:opacity-50"
                >
                  심폐소생 시작하기
                </button>
              </div>
            </div>
          </div>
        )}

        {!drawn && !spinning && (
          <div className="mt-5 rounded-3xl bg-[#f8f9fa] px-4 py-10 text-center">
            <Gift className="mx-auto h-10 w-10 text-[#ced4da]" />
            <p className="mt-2 text-sm text-[#868e96]">아직 열지 않은 랜덤박스예요. 용기를 내보세요!</p>
          </div>
        )}
      </main>
      <BottomTabBar />
    </div>
  );
}
