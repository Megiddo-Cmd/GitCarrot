import { useEffect, useState } from "react";
import {
  Archive,
  Gift,
  Home,
  MessageCircle,
  Search,
  User,
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { SealedTeaserModal } from "./SealedModal";
import { cn } from "@/lib/utils";

export type FeatureInfo = {
  key: string;
  displayName: string;
  unlockThreshold: number;
  manualOverride: string;
  teaserCopy: string | null;
  allowed: boolean;
  current: number;
  isTester: boolean;
};

export function useFeatures() {
  const q = trpc.features.list.useQuery(undefined, { staleTime: 30_000 });
  const features = (q.data ?? []) as FeatureInfo[];
  const byKey = (key: string) => features.find(f => f.key === key);
  return { features, byKey, isLoading: q.isLoading };
}

export function SealedSticker({
  feature,
  className,
  compact = false,
}: {
  feature?: FeatureInfo;
  className?: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (!feature || feature.allowed) return null;
  const pct = feature.unlockThreshold > 0 ? Math.min(100, Math.round((feature.current / feature.unlockThreshold) * 100)) : 100;
  return (
    <>
      <button
        type="button"
        onClick={e => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        className={cn(
          "gb-sealed-tape pointer-events-auto z-20 flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-bold shadow-sm",
          className,
        )}
        aria-label="SEALED 봉인됨"
      >
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#ff6f0f]" />
        SEALED {compact ? "" : `${feature.current} / ${feature.unlockThreshold}명`}
        {!compact && <span className="h-1 w-10 overflow-hidden rounded-full bg-white/25"><span className="block h-full bg-[#ff6f0f]" style={{ width: `${pct}%` }} /></span>}
      </button>
      <SealedTeaserModal feature={feature} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function CommitTempBar({ tempX10, label }: { tempX10: number; label?: string }) {
  const temp = tempX10 / 10;
  const pct = Math.max(4, Math.min(100, ((temp - 30) / (60 - 30)) * 100));
  const color = temp >= 45 ? "#ff6f0f" : temp >= 38 ? "#ff8a3d" : temp >= 36.5 ? "#4dabf7" : "#868e96";
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm font-bold" style={{ color }}>{temp.toFixed(1)}°C</span>
      <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-[#f1f3f5]">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
      </div>
      {label && <span className="text-[11px] text-[#868e96]">{label}</span>}
    </div>
  );
}

const TABS = [
  { key: "home", label: "홈", href: "/", icon: Home, featureKey: null as string | null },
  { key: "drop", label: "수거함", href: "/drop", icon: Archive, featureKey: "repo_drop" },
  { key: "random", label: "랜덤", href: "/random", icon: Gift, featureKey: "random_box" },
  { key: "chat", label: "깃당챗", href: "/chat", icon: MessageCircle, featureKey: "gitdang_chat" },
  { key: "me", label: "나의 깃당", href: "/me", icon: User, featureKey: null as string | null },
];

export function BottomTabBar() {
  const [loc] = useLocation();
  const { byKey } = useFeatures();
  const active = (href: string) => (href === "/" ? loc === "/" : loc.startsWith(href));
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[430px] border-t border-[#f1f3f5] bg-white/95 backdrop-blur">
      <div className="grid grid-cols-5">
        {TABS.map(tab => {
          const Icon = tab.icon;
          const feat = tab.featureKey ? byKey(tab.featureKey) : undefined;
          const sealed = feat && !feat.allowed;
          return (
            <Link
              key={tab.key}
              href={tab.href}
              className={cn(
                "relative flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium",
                active(tab.href) ? "text-[#212529]" : "text-[#868e96]",
              )}
            >
              <span className="relative">
                <Icon className={cn("h-5 w-5", active(tab.href) && "text-[#ff6f0f]")} strokeWidth={active(tab.href) ? 2.4 : 1.8} />
                {sealed && (
                  <span className="gb-sealed-tape absolute -right-3 -top-1 rounded-sm px-1 py-px text-[7px] font-bold leading-none">
                    SEALED
                  </span>
                )}
              </span>
              {tab.label}
            </Link>
          );
        })}
      </div>
      <div className="h-[env(safe-area-inset-bottom)]" />
    </nav>
  );
}

export function AppHeader({
  stack,
  onStackChange,
  showSearch = true,
}: {
  stack?: string;
  onStackChange?: (s: string) => void;
  showSearch?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const stacks = ["전체", "Next.js", "Python", "Rust", "TypeScript", "Go", "Java"];
  return (
    <header className="sticky top-0 z-30 border-b border-[#f1f3f5] bg-white">
      <div className="flex items-center gap-2 px-4 py-3">
        {onStackChange ? (
          <select
            value={stack ?? "전체"}
            onChange={e => onStackChange(e.target.value)}
            className="max-w-[150px] truncate rounded-lg bg-transparent text-[17px] font-bold text-[#212529] outline-none"
            aria-label="주 스택 선택"
          >
            {stacks.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        ) : (
          <span className="text-[17px] font-bold text-[#212529]">깃당근</span>
        )}
        <div className="ml-auto flex items-center gap-1">
          {showSearch && (
            <button type="button" onClick={() => setSearchOpen(v => !v)} className="rounded-full p-2 text-[#212529] hover:bg-[#f8f9fa]" aria-label="검색">
              <Search className="h-5 w-5" />
            </button>
          )}
          <button type="button" className="rounded-full p-2 text-[#212529] hover:bg-[#f8f9fa]" aria-label="알림">
            <span className="relative block">
              <span className="text-lg leading-none">🔔</span>
              <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#ff6f0f]" />
            </span>
          </button>
        </div>
      </div>
      {searchOpen && (
        <div className="px-4 pb-3">
          <input
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="레포명, 스택, 키워드로 검색"
            className="w-full rounded-xl bg-[#f1f3f5] px-3 py-2.5 text-sm outline-none placeholder:text-[#adb5bd] focus:ring-2 focus:ring-[#ff6f0f]/40"
          />
          {query && <p className="mt-2 text-xs text-[#868e96]">“{query}” 검색은 상단 스택 필터와 함께 적용됩니다</p>}
        </div>
      )}
    </header>
  );
}

export function timeAgo(date: Date | string | null): string {
  if (!date) return "커밋 정보 없음";
  const d = typeof date === "string" ? new Date(date) : date;
  const diff = Date.now() - +d;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "방금 전";
  if (mins < 60) return `${mins}분 전`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}일 전`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}개월 전`;
  return `${Math.floor(months / 12)}년 전`;
}

export function useSealedGuardToast() {
  useEffect(() => {
    const onErr = (e: PromiseRejectionEvent) => {
      const msg = (e.reason as { message?: string })?.message ?? "";
      if (msg.includes("FEATURE_SEALED")) {
        const [, key, current, threshold] = msg.split(":");
        const evt = new CustomEvent("gitbay:sealed", { detail: { key, current, threshold } });
        window.dispatchEvent(evt);
      }
    };
    window.addEventListener("unhandledrejection", onErr);
    return () => window.removeEventListener("unhandledrejection", onErr);
  }, []);
}
