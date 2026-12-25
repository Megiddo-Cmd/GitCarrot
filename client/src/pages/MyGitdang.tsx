import { useState } from "react";
import { Coins, GitBranch, Landmark, LogOut, Settings2, Star, Ticket } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { AppHeader, BottomTabBar, CommitTempBar, timeAgo } from "@/components/GitBay";
import { cn } from "@/lib/utils";

const LEDGER_LABEL: Record<string, string> = {
  CHARGE: "충전",
  HOLD: "결제 보류 (에스크로)",
  RELEASE: "에스크로 해제",
  RECEIVE: "정산 수령",
  AUTO_CASHOUT: "즉시 자동 현금화",
  REFUND: "환불",
  SPEND: "차감",
};

export default function MyGitdang() {
  const { user, loading, logout } = useAuth();
  const [tab, setTab] = useState<"mine" | "starred">("mine");
  const [chargeOpen, setChargeOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [bank, setBank] = useState("");
  const [account, setAccount] = useState("");
  const [holder, setHolder] = useState("");
  const [ghName, setGhName] = useState("");
  const utils = trpc.useUtils();

  const wallet = trpc.wallet.me.useQuery(undefined, { enabled: Boolean(user) });
  const mine = trpc.projects.mine.useQuery(undefined, { enabled: Boolean(user) });
  const starred = trpc.projects.starred.useQuery(undefined, { enabled: Boolean(user) });
  const charge = trpc.wallet.charge.useMutation({
    onSuccess: d => { toast.success(`옥토코인 ${Number(amount).toLocaleString()}개 충전 완료 · 잔액 ${d.balance.toLocaleString()} OCT`); setChargeOpen(false); setAmount(""); utils.wallet.me.invalidate(); },
    onError: e => toast.error(e.message),
  });
  const setPayout = trpc.wallet.setPayoutAccount.useMutation({
    onSuccess: () => { toast.success("정산 계좌가 저장되었습니다"); utils.wallet.me.invalidate(); },
    onError: e => toast.error(e.message),
  });
  const setGithub = trpc.wallet.setGithubUsername.useMutation({
    onSuccess: () => { toast.success("GitHub 사용자명이 저장되었습니다"); utils.wallet.me.invalidate(); },
    onError: e => toast.error(e.message),
  });

  if (!loading && !user) {
    return (
      <div className="gb-shell pb-24">
        <AppHeader showSearch={false} />
        <div className="px-6 py-20 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#fff4e6] text-4xl">🥕</div>
          <p className="mt-4 text-[15px] font-medium text-[#495057]">나의 깃당을 보려면 로그인이 필요해요</p>
          <button type="button" onClick={() => startLogin()} className="mt-4 rounded-xl bg-[#ff6f0f] px-5 py-3 text-sm font-bold text-white">로그인하고 시작하기</button>
        </div>
        <BottomTabBar />
      </div>
    );
  }

  const w = wallet.data;
  const list = tab === "mine" ? (mine.data ?? []) : (starred.data ?? []);
  const isTester = (user as { appRole?: string } | null)?.appRole === "tester" || (user as { appRole?: string } | null)?.appRole === "admin";

  return (
    <div className="gb-shell pb-24">
      <AppHeader showSearch={false} />
      <main className="px-4 py-4">
        {/* Profile */}
        <div className="flex items-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#fff4e6] text-2xl">🥕</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold text-[#212529]">{user?.name ?? "개발자"}</p>
            <p className="truncate text-xs text-[#868e96]">{w?.githubUsername ? `@${w.githubUsername}` : "GitHub 사용자명 미등록"}</p>
          </div>
          {isTester && <span className="rounded bg-[#212529] px-2 py-1 text-[10px] font-bold text-white">TEST MODE</span>}
          <button
            type="button"
            onClick={async () => { await logout(); }}
            className="rounded-full p-2 text-[#868e96] hover:bg-[#f8f9fa]"
            aria-label="로그아웃"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-2xl border border-[#f1f3f5] p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-[#212529]">커밋 온도</span>
            <span className="text-xs text-[#868e96]">README 충실도 · 최근 빌드 · 거래 후기</span>
          </div>
          <div className="mt-2">
            <CommitTempBar tempX10={w?.commitTemp ?? 365} />
          </div>
        </div>

        {/* Wallet */}
        <div className="mt-3 rounded-2xl bg-[#212529] p-4 text-white">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-sm font-medium text-white/80"><Coins className="h-4 w-4 text-[#ff6f0f]" /> 옥토코인 지갑</span>
            <button type="button" onClick={() => setChargeOpen(v => !v)} className="rounded-lg bg-[#ff6f0f] px-3 py-1.5 text-xs font-bold text-white">
              충전하기
            </button>
          </div>
          <p className="mt-2 text-2xl font-bold">{(w?.balance ?? 0).toLocaleString()} <span className="text-sm font-medium text-white/70">OCT</span></p>
          <p className="mt-1 text-xs leading-relaxed text-white/60">판매 정산 시 즉시 자동 현금화로 등록 계좌에 원화가 송금됩니다.</p>
          {chargeOpen && (
            <div className="mt-3 flex gap-2">
              <input
                value={amount}
                onChange={e => setAmount(e.target.value.replace(/[^0-9]/g, ""))}
                placeholder="충전 금액 (OCT)"
                inputMode="numeric"
                className="min-w-0 flex-1 rounded-xl bg-white/10 px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:ring-2 focus:ring-[#ff6f0f]"
              />
              <button
                type="button"
                disabled={charge.isPending || !amount || Number(amount) <= 0}
                onClick={() => charge.mutate({ amount: Number(amount) })}
                className="shrink-0 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-[#212529] disabled:opacity-50"
              >
                충전
              </button>
            </div>
          )}
          <div className="mt-3 flex items-center gap-1.5 border-t border-white/10 pt-3 text-xs text-white/70">
            <Ticket className="h-4 w-4 text-[#ff6f0f]" /> 입양권 {w?.adoptionTickets ?? 0}장 보유
          </div>
        </div>

        {/* Payout account */}
        <section className="mt-3 rounded-2xl border border-[#f1f3f5] p-4">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#212529]"><Landmark className="h-4 w-4 text-[#ff6f0f]" /> 정산 계좌 관리</h2>
          <p className="mt-1 text-xs text-[#868e96]">옥토코인 수령 즉시 자동 현금화가 이 계좌로 송금됩니다. (실명 확인 필요)</p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <input value={bank} onChange={e => setBank(e.target.value)} placeholder={w?.payoutBank ?? "은행 (예: 카카오뱅크)"} className="rounded-xl bg-[#f8f9fa] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#ff6f0f]/40" />
            <input value={account} onChange={e => setAccount(e.target.value)} placeholder={w?.payoutAccount ?? "계좌번호"} inputMode="numeric" className="rounded-xl bg-[#f8f9fa] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#ff6f0f]/40" />
            <input value={holder} onChange={e => setHolder(e.target.value)} placeholder={w?.payoutHolder ?? "예금주"} className="rounded-xl bg-[#f8f9fa] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#ff6f0f]/40" />
          </div>
          <button
            type="button"
            disabled={setPayout.isPending || !bank.trim() || !account.trim() || !holder.trim()}
            onClick={() => setPayout.mutate({ bank: bank.trim(), account: account.trim(), holder: holder.trim() })}
            className="mt-2 w-full rounded-xl bg-[#212529] py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            정산 계좌 저장
          </button>
          <div className="mt-3 flex gap-2">
            <input value={ghName} onChange={e => setGhName(e.target.value)} placeholder={w?.githubUsername ? `@${w.githubUsername}` : "GitHub 사용자명"} className="min-w-0 flex-1 rounded-xl bg-[#f8f9fa] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#ff6f0f]/40" />
            <button
              type="button"
              disabled={setGithub.isPending || !ghName.trim()}
              onClick={() => setGithub.mutate({ username: ghName.trim() })}
              className="shrink-0 rounded-xl bg-[#f1f3f5] px-4 py-2.5 text-sm font-bold text-[#212529] disabled:opacity-50"
            >
              저장
            </button>
          </div>
        </section>

        {/* Ledger */}
        <section className="mt-3 rounded-2xl border border-[#f1f3f5] p-4">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#212529]"><Settings2 className="h-4 w-4 text-[#ff6f0f]" /> 옥토코인 원장</h2>
          {(w?.ledger ?? []).length === 0 ? (
            <p className="mt-2 text-sm text-[#868e96]">아직 거래 내역이 없어요. 충전하면 여기에 기록됩니다.</p>
          ) : (
            <ul className="mt-2 divide-y divide-[#f1f3f5]">
              {(w?.ledger ?? []).map(row => (
                <li key={row.id} className="flex items-center gap-2 py-2.5 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-[#212529]">{LEDGER_LABEL[row.type] ?? row.type}</span>
                    <span className="block text-[11px] text-[#adb5bd]">{timeAgo(row.createdAt)}{row.payoutStatus ? ` · 정산 ${row.payoutStatus}` : ""}</span>
                  </span>
                  <span className={cn("shrink-0 font-bold", row.amount > 0 ? "text-[#ff6f0f]" : "text-[#495057]")}>
                    {row.amount > 0 ? "+" : ""}{row.amount.toLocaleString()} OCT
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Tabs: mine / starred */}
        <div className="mt-6 flex gap-1.5">
          <button
            type="button"
            onClick={() => setTab("mine")}
            className={cn("flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-bold", tab === "mine" ? "bg-[#212529] text-white" : "bg-[#f1f3f5] text-[#495057]")}
          >
            <GitBranch className="h-4 w-4" /> 내 매물
          </button>
          <button
            type="button"
            onClick={() => setTab("starred")}
            className={cn("flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-bold", tab === "starred" ? "bg-[#212529] text-white" : "bg-[#f1f3f5] text-[#495057]")}
          >
            <Star className="h-4 w-4" /> Star 목록
          </button>
        </div>
        <ul className="mt-2 divide-y divide-[#f1f3f5]">
          {list.length === 0 ? (
            <li className="py-8 text-center text-sm text-[#868e96]">
              {tab === "mine" ? "아직 등록한 매물이 없어요" : "Star한 매물이 없어요"}
            </li>
          ) : (
            list.map(p => (
              <li key={p.id}>
                <Link href={`/projects/${p.id}`} className="flex items-center gap-3 py-3 active:bg-[#f8f9fa]">
                  {p.thumbnailUrl ? (
                    <img src={p.thumbnailUrl} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#f1f3f5]"><GitBranch className="h-5 w-5 text-[#868e96]" /></div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[#212529]">{p.title}</p>
                    <p className="truncate text-xs text-[#868e96]">{p.primaryLang ?? "언어 미상"} · {timeAgo(p.lastCommitAt)}</p>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-[#212529]">{p.price === 0 ? "무료나눔" : `${p.price.toLocaleString()} OCT`}</span>
                </Link>
              </li>
            ))
          )}
        </ul>
      </main>
      <BottomTabBar />
    </div>
  );
}
