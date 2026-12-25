import { useEffect, useRef, useState } from "react";
import { ChevronLeft, Coins, Send, ShieldAlert } from "lucide-react";
import { Link, useParams } from "wouter";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { timeAgo } from "@/components/GitBay";
import { cn } from "@/lib/utils";

const QUICK_PHRASES = [
  "아직 분양 중인가요?",
  "혹시 .env.example 주시나요?",
  "로컬 실행 시 에러 있나요?",
  "깃당이세요?",
];

export default function ChatRoom() {
  const params = useParams<{ roomId: string }>();
  const roomId = Number(params.roomId);
  const { user } = useAuth();
  const [draft, setDraft] = useState("");
  const [negoOpen, setNegoOpen] = useState(false);
  const [prTask, setPrTask] = useState("");
  const [prDiscount, setPrDiscount] = useState("");
  const [prLink, setPrLink] = useState("");
  const [payOpen, setPayOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const roomQ = trpc.chat.getRoom.useQuery({ roomId }, { enabled: Number.isFinite(roomId), refetchInterval: 5000 });
  const utils = trpc.useUtils();
  const refresh = () => {
    utils.chat.getRoom.invalidate({ roomId });
    utils.chat.list.invalidate();
  };

  const send = trpc.chat.send.useMutation({
    onSuccess: d => {
      setDraft("");
      refresh();
      if (d.redacted) {
        toast.warning("시크릿 키로 의심되는 내용이 ***REDACTED***로 마스킹되었습니다");
      }
    },
    onError: e => toast.error(e.message),
  });
  const sendNego = trpc.chat.sendPrNego.useMutation({
    onSuccess: () => { setNegoOpen(false); setPrTask(""); setPrDiscount(""); setPrLink(""); refresh(); toast.success("PR 네고 카드를 보냈어요"); },
    onError: e => toast.error(e.message),
  });
  const respondNego = trpc.chat.respondPrNego.useMutation({
    onSuccess: () => { refresh(); toast.success("처리되었습니다"); },
    onError: e => toast.error(e.message),
  });
  const pay = trpc.chat.pay.useMutation({
    onSuccess: () => { setPayOpen(false); refresh(); toast.success("옥토코인 결제가 에스크로에 예치되었습니다"); },
    onError: e => toast.error(e.message),
  });
  const confirmReceipt = trpc.chat.confirmReceipt.useMutation({
    onSuccess: () => { refresh(); toast.success("수령 확인 완료! 판매자에게 정산 + 즉시 자동 현금화가 시작됩니다"); },
    onError: e => toast.error(e.message),
  });

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [roomQ.data?.messages.length]);

  if (roomQ.isLoading) {
    return (
      <div className="gb-shell px-4 py-6">
        <div className="h-6 w-1/2 animate-pulse rounded bg-[#f1f3f5]" />
        <div className="mt-6 space-y-3">
          {[0, 1, 2].map(i => <div key={i} className={cn("h-10 w-2/3 animate-pulse rounded-2xl bg-[#f1f3f5]", i % 2 ? "ml-auto" : "")} />)}
        </div>
      </div>
    );
  }
  if (roomQ.error || !roomQ.data) {
    return (
      <div className="gb-shell px-6 py-20 text-center">
        <p className="text-[15px] font-medium text-[#495057]">대화방을 찾을 수 없어요</p>
        <Link href="/chat" className="mt-4 inline-block rounded-xl bg-[#ff6f0f] px-5 py-3 text-sm font-bold text-white">목록으로</Link>
      </div>
    );
  }

  const { room, project, messages } = roomQ.data;
  const isBuyer = user && room.buyerId === user.id;
  const isSeller = user && room.sellerId === user.id;

  const doSend = (text: string) => {
    const t = text.trim();
    if (!t) return;
    send.mutate({ roomId, body: t });
  };

  return (
    <div className="gb-shell flex h-[100dvh] flex-col pb-0">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#f1f3f5] bg-white px-2 py-2">
        <div className="flex items-center gap-1">
          <Link href="/chat" className="rounded-full p-2 text-[#212529] hover:bg-[#f8f9fa]" aria-label="뒤로">
            <ChevronLeft className="h-6 w-6" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold text-[#212529]">{project?.title ?? "레포"}</p>
            <p className="text-[11px] text-[#868e96]">
              {project?.status === "transferred" ? "이관 완료" : room.status === "reserved" ? "예약 중" : "분양 중"} · {isBuyer ? "판매자" : "구매자"}와 대화 중
            </p>
          </div>
          {room.status !== "completed" && (
            <span className="rounded-full bg-[#fff4e6] px-2.5 py-1 text-[11px] font-bold text-[#ff6f0f]">
              {room.status === "reserved" ? "예약 확정" : "협상 중"}
            </span>
          )}
        </div>
        {/* Fixed project card */}
        {project && (
          <Link href={`/projects/${project.id}`} className="mt-2 flex items-center gap-2.5 rounded-xl bg-[#f8f9fa] p-2.5 active:bg-[#f1f3f5]">
            {project.thumbnailUrl ? (
              <img src={project.thumbnailUrl} alt="" className="h-10 w-10 rounded-lg object-cover" />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-lg">🥕</div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#212529]">{project.title}</p>
              <p className="truncate text-[11px] text-[#868e96]">
                {project.primaryLang ?? "언어 미상"} · 커밋 {(project.commitTemp / 10).toFixed(1)}°C · TODO {project.todoCount}개 · {project.licenseType ?? "라이선스 미표기"}
              </p>
            </div>
            <span className="shrink-0 text-sm font-bold text-[#ff6f0f]">{project.price === 0 ? "무료나눔" : `${project.price.toLocaleString()} OCT`}</span>
          </Link>
        )}
      </header>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <div className="py-8 text-center">
            <p className="text-sm font-medium text-[#495057]">깃당이세요? 🥕</p>
            <p className="mt-1 text-xs text-[#868e96]">아래 상용구로 첫 인사를 건네보세요.</p>
          </div>
        )}
        {messages.map(m => {
          if (m.type === "system") {
            return (
              <div key={m.id} className="mx-auto max-w-[92%] whitespace-pre-wrap rounded-2xl bg-[#f1f3f5] px-4 py-3 text-center text-xs leading-relaxed text-[#495057]">
                {m.body}
              </div>
            );
          }
          if (m.type === "payment") {
            return (
              <div key={m.id} className="mx-auto max-w-[92%] rounded-2xl bg-[#fff4e6] px-4 py-3 text-center text-xs leading-relaxed text-[#7a4a00]">
                <Coins className="mx-auto mb-1 h-4 w-4 text-[#ff6f0f]" />
                {m.body}
              </div>
            );
          }
          if (m.type === "pr_nego") {
            const mine = m.senderId === user?.id;
            return (
              <div key={m.id} className={cn("max-w-[85%] rounded-2xl border p-3.5", mine ? "ml-auto border-[#ff6f0f]/40 bg-[#fff4e6]" : "border-[#dee2e6] bg-white")}>
                <p className="text-[11px] font-bold text-[#ff6f0f]">PR 네고 제안</p>
                <p className="mt-1 text-sm font-medium text-[#212529]">{m.prTask}</p>
                <p className="mt-0.5 text-xs text-[#868e96]">요청 할인: {m.prDiscount?.toLocaleString()} 옥토코인</p>
                {m.prLink && (
                  <a href={m.prLink} target="_blank" rel="noreferrer" className="mt-1 block truncate text-xs font-medium text-[#ff6f0f] underline">
                    {m.prLink}
                  </a>
                )}
                <div className="mt-2 flex items-center gap-2">
                  <span className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-bold",
                    m.prStatus === "accepted" ? "bg-[#ff6f0f] text-white" : m.prStatus === "rejected" ? "bg-[#e9ecef] text-[#868e96]" : "bg-[#fff9db] text-[#977200]",
                  )}>
                    {m.prStatus === "accepted" ? "수락됨 · 예약 확정" : m.prStatus === "rejected" ? "거절됨" : "검토 대기 중"}
                  </span>
                  {isSeller && m.prStatus === "pending" && (
                    <>
                      <button
                        type="button"
                        onClick={() => respondNego.mutate({ roomId, messageId: m.id, accept: true })}
                        className="rounded-lg bg-[#ff6f0f] px-3 py-1.5 text-xs font-bold text-white"
                      >
                        수락
                      </button>
                      <button
                        type="button"
                        onClick={() => respondNego.mutate({ roomId, messageId: m.id, accept: false })}
                        className="rounded-lg bg-[#f1f3f5] px-3 py-1.5 text-xs font-bold text-[#495057]"
                      >
                        거절
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          }
          const mine = m.senderId === user?.id;
          return (
            <div key={m.id} className={cn("max-w-[80%]", mine ? "ml-auto" : "")}>
              <div className={cn(
                "rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed",
                mine ? "rounded-br-md bg-[#ff6f0f] text-white" : "rounded-bl-md bg-[#f1f3f5] text-[#212529]",
              )}>
                {m.body}
              </div>
              <p className={cn("mt-1 text-[10px] text-[#adb5bd]", mine && "text-right")}>{timeAgo(m.createdAt)}</p>
            </div>
          );
        })}
      </div>

      {/* Quick phrases + actions */}
      <div className="border-t border-[#f1f3f5] bg-white px-3 pb-2 pt-2">
        <div className="flex gap-1.5 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {QUICK_PHRASES.map(q => (
            <button
              key={q}
              type="button"
              onClick={() => doSend(q)}
              className="shrink-0 rounded-full border border-[#dee2e6] bg-white px-3 py-1.5 text-xs font-medium text-[#495057] active:bg-[#fff4e6]"
            >
              {q}
            </button>
          ))}
          {isBuyer && (
            <>
              <button type="button" onClick={() => setNegoOpen(v => !v)} className="shrink-0 rounded-full bg-[#212529] px-3 py-1.5 text-xs font-bold text-white">
                PR 네고 보내기
              </button>
              <button type="button" onClick={() => setPayOpen(v => !v)} className="shrink-0 rounded-full bg-[#ff6f0f] px-3 py-1.5 text-xs font-bold text-white">
                옥토코인 결제
              </button>
              {room.status === "reserved" && (
                <button
                  type="button"
                  onClick={() => confirmReceipt.mutate({ roomId })}
                  disabled={confirmReceipt.isPending}
                  className="shrink-0 rounded-full bg-[#7048e8] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60"
                >
                  수령 확인 · 정산
                </button>
              )}
            </>
          )}
        </div>

        {negoOpen && isBuyer && (
          <div className="mb-2 space-y-2 rounded-2xl border border-[#f1f3f5] p-3">
            <p className="text-sm font-bold text-[#212529]">PR 네고 카드</p>
            <input value={prTask} onChange={e => setPrTask(e.target.value)} placeholder="제안 작업 (예: README 한글화, 버그 수정)" className="w-full rounded-xl bg-[#f8f9fa] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#ff6f0f]/40" />
            <div className="flex gap-2">
              <input value={prDiscount} onChange={e => setPrDiscount(e.target.value.replace(/[^0-9]/g, ""))} placeholder="요청 할인액 (OCT)" inputMode="numeric" className="w-1/2 rounded-xl bg-[#f8f9fa] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#ff6f0f]/40" />
              <input value={prLink} onChange={e => setPrLink(e.target.value)} placeholder="PR 링크" inputMode="url" className="w-1/2 rounded-xl bg-[#f8f9fa] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#ff6f0f]/40" />
            </div>
            <button
              type="button"
              disabled={sendNego.isPending || !prTask.trim() || !prLink.trim()}
              onClick={() => sendNego.mutate({ roomId, task: prTask.trim(), discount: Number(prDiscount) || 0, prLink: prLink.trim() })}
              className="w-full rounded-xl bg-[#212529] py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              네고 카드 전송
            </button>
          </div>
        )}

        {payOpen && isBuyer && project && (
          <div className="mb-2 rounded-2xl border border-[#ff6f0f]/30 bg-[#fff9f2] p-3">
            <p className="flex items-center gap-1.5 text-sm font-bold text-[#212529]"><Coins className="h-4 w-4 text-[#ff6f0f]" /> 옥토코인 결제 (에스크로)</p>
            <p className="mt-1 text-xs leading-relaxed text-[#868e96]">
              {project.price.toLocaleString()} OCT가 HOLD로 예치됩니다. 이관 체크리스트 완료 후 수령 확인 시 판매자에게 지급되고 즉시 자동 현금화됩니다.
            </p>
            <button
              type="button"
              disabled={pay.isPending || project.price <= 0}
              onClick={() => pay.mutate({ roomId, amount: project.price })}
              className="mt-2 w-full rounded-xl bg-[#ff6f0f] py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              {project.price === 0 ? "무료나눔은 결제가 필요 없어요" : `${project.price.toLocaleString()} OCT 결제하기`}
            </button>
          </div>
        )}

        <p className="flex items-center gap-1 pb-1 text-[10px] text-[#adb5bd]">
          <ShieldAlert className="h-3 w-3" /> API 키·토큰은 자동으로 ***REDACTED***로 마스킹됩니다.
        </p>

        {/* Input */}
        <div className="flex items-center gap-2 pb-[env(safe-area-inset-bottom)]">
          <input
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") doSend(draft); }}
            placeholder="깃당챗 메시지 입력..."
            className="min-w-0 flex-1 rounded-full bg-[#f1f3f5] px-4 py-2.5 text-[15px] outline-none placeholder:text-[#adb5bd] focus:ring-2 focus:ring-[#ff6f0f]/40"
            maxLength={2000}
          />
          <button
            type="button"
            onClick={() => doSend(draft)}
            disabled={!draft.trim() || send.isPending}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#ff6f0f] text-white disabled:opacity-40"
            aria-label="전송"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
