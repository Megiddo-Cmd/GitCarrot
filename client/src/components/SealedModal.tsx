import { useState } from "react";
import { Check, Copy, Lock, X } from "lucide-react";
import { toast } from "sonner";
import type { FeatureInfo } from "./GitBay";

export function SealedTeaserModal({
  feature,
  open,
  onClose,
}: {
  feature: FeatureInfo;
  open: boolean;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  if (!open) return null;
  const pct = feature.unlockThreshold > 0 ? Math.min(100, Math.round((feature.current / feature.unlockThreshold) * 100)) : 100;
  const inviteLink = `${window.location.origin}/?invite=gitbay`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      toast.success("초대 링크가 복사되었습니다");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("링크 복사에 실패했습니다");
    }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50" onClick={onClose}>
      <div
        className="w-full max-w-[430px] rounded-t-3xl bg-white p-6 pb-8"
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`${feature.displayName} SEALED 안내`}
      >
        <div className="mb-1 flex items-start justify-between">
          <div className="gb-sealed-tape flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-bold">
            <Lock className="h-3 w-3" /> SEALED
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-[#868e96] hover:bg-[#f8f9fa]" aria-label="닫기">
            <X className="h-5 w-5" />
          </button>
        </div>
        <h2 className="mt-3 text-xl font-bold text-[#212529]">{feature.displayName}</h2>
        <p className="mt-2 text-sm leading-relaxed text-[#495057]">{feature.teaserCopy ?? "아직 오픈 전인 기능입니다."}</p>
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#868e96]">
            <span>오픈 진행률</span>
            <span>
              <b className="text-[#ff6f0f]">{feature.current}</b> / {feature.unlockThreshold}명 · {pct}%
            </span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[#f1f3f5]">
            <div className="h-full rounded-full bg-[#ff6f0f] transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-xs text-[#adb5bd]">가입자가 {feature.unlockThreshold}명에 도달하면 자동으로 오픈됩니다.</p>
        </div>
        <button
          type="button"
          onClick={copy}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff6f0f] py-3.5 text-[15px] font-bold text-white active:bg-[#e85d04]"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? "복사 완료!" : "초대 링크 복사하고 친구 초대하기"}
        </button>
        <p className="mt-3 text-center text-[11px] text-[#adb5bd]">내부 테스터·관리자는 TEST MODE로 미리 이용할 수 있습니다.</p>
      </div>
    </div>
  );
}
