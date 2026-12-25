import { useState } from "react";
import { ChevronLeft, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { cn } from "@/lib/utils";

const OVERRIDES = [
  { key: "auto", label: "자동 (임계치)" },
  { key: "open", label: "강제 오픈" },
  { key: "sealed", label: "강제 봉인" },
] as const;

export default function AdminFlags() {
  const { user, loading } = useAuth();
  const [draftThresholds, setDraftThresholds] = useState<Record<string, string>>({});
  const utils = trpc.useUtils();
  const flagsQ = trpc.admin.flags.useQuery(undefined, { enabled: Boolean(user) });
  const setOverride = trpc.features.setOverride.useMutation({
    onSuccess: () => { toast.success("플래그가 업데이트되었습니다"); utils.admin.flags.invalidate(); utils.features.list.invalidate(); },
    onError: e => toast.error(e.message),
  });
  const setThreshold = trpc.features.setThreshold.useMutation({
    onSuccess: () => { toast.success("오픈 기준이 업데이트되었습니다"); utils.admin.flags.invalidate(); utils.features.list.invalidate(); },
    onError: e => toast.error(e.message),
  });

  if (!loading && !user) {
    return (
      <div className="gb-shell px-6 py-20 text-center">
        <p className="text-[15px] font-medium text-[#495057]">관리자 로그인이 필요해요</p>
        <button type="button" onClick={() => startLogin()} className="mt-4 rounded-xl bg-[#ff6f0f] px-5 py-3 text-sm font-bold text-white">로그인하기</button>
      </div>
    );
  }

  return (
    <div className="gb-shell pb-10">
      <header className="sticky top-0 z-30 flex items-center gap-1 border-b border-[#f1f3f5] bg-white px-2 py-2">
        <Link href="/" className="rounded-full p-2 text-[#212529] hover:bg-[#f8f9fa]" aria-label="뒤로">
          <ChevronLeft className="h-6 w-6" />
        </Link>
        <span className="flex items-center gap-1.5 text-[15px] font-bold text-[#212529]"><ShieldCheck className="h-4 w-4 text-[#ff6f0f]" /> 관리자 · SEALED 플래그</span>
      </header>

      <main className="px-4 py-4">
        {flagsQ.isLoading ? (
          <div className="space-y-3">
            {[0, 1, 2].map(i => <div key={i} className="h-28 animate-pulse rounded-2xl bg-[#f1f3f5]" />)}
          </div>
        ) : flagsQ.error ? (
          <div className="rounded-2xl bg-[#fff1f2] p-4 text-center">
            <p className="text-sm font-medium text-[#e03131]">{flagsQ.error.message}</p>
            <p className="mt-1 text-xs text-[#868e96]">관리자 권한이 있는 계정으로 로그인해야 접근할 수 있습니다.</p>
          </div>
        ) : (
          <>
            <div className="rounded-2xl bg-[#212529] p-4 text-white">
              <p className="text-xs text-white/70">현재 가입자 수 (캐시 1~5분)</p>
              <p className="mt-1 text-2xl font-bold">{flagsQ.data?.current ?? 0}명</p>
            </div>
            <div className="mt-4 space-y-3">
              {(flagsQ.data?.flags ?? []).map(f => {
                const current = flagsQ.data?.current ?? 0;
                const pct = f.unlockThreshold > 0 ? Math.min(100, Math.round((current / f.unlockThreshold) * 100)) : 100;
                const draft = draftThresholds[f.key] ?? String(f.unlockThreshold);
                return (
                  <section key={f.key} className="rounded-2xl border border-[#f1f3f5] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-bold text-[#212529]">{f.displayName}</p>
                        <p className="text-[11px] text-[#868e96]">key: {f.key}</p>
                      </div>
                      <span className={cn(
                        "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold",
                        f.manualOverride === "open" ? "bg-[#ff6f0f] text-white" : f.manualOverride === "sealed" ? "bg-[#212529] text-white" : "bg-[#f1f3f5] text-[#495057]",
                      )}>
                        {f.manualOverride === "open" ? "OPEN" : f.manualOverride === "sealed" ? "SEALED" : `자동 ${pct}%`}
                      </span>
                    </div>
                    <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#f1f3f5]">
                      <div className="h-full bg-[#ff6f0f]" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="mt-1 text-[11px] text-[#868e96]">{current} / {f.unlockThreshold}명</p>

                    <div className="mt-3 grid grid-cols-3 gap-1.5">
                      {OVERRIDES.map(o => (
                        <button
                          key={o.key}
                          type="button"
                          disabled={setOverride.isPending}
                          onClick={() => setOverride.mutate({ key: f.key, manualOverride: o.key })}
                          className={cn(
                            "rounded-xl border py-2 text-xs font-bold",
                            f.manualOverride === o.key ? "border-[#ff6f0f] bg-[#fff4e6] text-[#ff6f0f]" : "border-[#dee2e6] bg-white text-[#495057]",
                          )}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <input
                        value={draft}
                        onChange={e => setDraftThresholds(s => ({ ...s, [f.key]: e.target.value.replace(/[^0-9]/g, "") }))}
                        inputMode="numeric"
                        aria-label="오픈 기준 가입자 수"
                        className="min-w-0 flex-1 rounded-xl bg-[#f8f9fa] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#ff6f0f]/40"
                      />
                      <button
                        type="button"
                        disabled={setThreshold.isPending || !draft}
                        onClick={() => setThreshold.mutate({ key: f.key, unlockThreshold: Number(draft) })}
                        className="shrink-0 rounded-xl bg-[#212529] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                      >
                        기준 저장
                      </button>
                    </div>
                  </section>
                );
              })}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
