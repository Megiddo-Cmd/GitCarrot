import { MessageCircle } from "lucide-react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { AppHeader, BottomTabBar, timeAgo } from "@/components/GitBay";

export default function ChatList() {
  const { user, loading } = useAuth();
  const list = trpc.chat.list.useQuery(undefined, { enabled: Boolean(user) });

  if (!loading && !user) {
    return (
      <div className="gb-shell pb-24">
        <AppHeader showSearch={false} />
        <div className="px-6 py-20 text-center">
          <p className="text-[15px] font-medium text-[#495057]">깃당챗을 보려면 로그인이 필요해요</p>
          <button type="button" onClick={() => startLogin()} className="mt-4 rounded-xl bg-[#ff6f0f] px-5 py-3 text-sm font-bold text-white">
            로그인하고 시작하기
          </button>
        </div>
        <BottomTabBar />
      </div>
    );
  }

  return (
    <div className="gb-shell pb-24">
      <AppHeader showSearch={false} />
      <main className="px-4 py-3">
        <h1 className="text-lg font-bold text-[#212529]">깃당챗</h1>
        {list.isLoading ? (
          <div className="mt-4 space-y-3">
            {[0, 1, 2].map(i => (
              <div key={i} className="flex gap-3">
                <div className="h-12 w-12 animate-pulse rounded-full bg-[#f1f3f5]" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-4 w-1/2 animate-pulse rounded bg-[#f1f3f5]" />
                  <div className="h-3 w-3/4 animate-pulse rounded bg-[#f1f3f5]" />
                </div>
              </div>
            ))}
          </div>
        ) : (list.data ?? []).length === 0 ? (
          <div className="py-16 text-center">
            <MessageCircle className="mx-auto h-10 w-10 text-[#ced4da]" />
            <p className="mt-3 text-[15px] font-medium text-[#495057]">아직 깃당챗이 없어요</p>
            <p className="mt-1 text-sm text-[#868e96]">마음에 드는 레포에서 “깃당챗하기”를 눌러보세요.</p>
            <Link href="/" className="mt-5 inline-block rounded-xl bg-[#ff6f0f] px-5 py-3 text-sm font-bold text-white">매물 보러 가기</Link>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-[#f1f3f5]">
            {(list.data ?? []).map(room => (
              <li key={room.id}>
                <Link href={`/chat/${room.id}`} className="flex items-center gap-3 py-3.5 active:bg-[#f8f9fa]">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#fff4e6] text-xl">🥕</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[15px] font-bold text-[#212529]">{room.projectTitle}</span>
                      <span className="shrink-0 rounded bg-[#f1f3f5] px-1.5 py-0.5 text-[10px] font-medium text-[#495057]">
                        {room.status === "completed" ? "이관 완료" : room.status === "reserved" ? "예약 중" : "협상 중"}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-sm text-[#868e96]">{room.lastMessage || "깃당이세요?"}</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-[#adb5bd]">{timeAgo(room.updatedAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
      <BottomTabBar />
    </div>
  );
}
