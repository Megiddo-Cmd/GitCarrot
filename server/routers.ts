import { COOKIE_NAME } from "@shared/const";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import * as db from "./db";
import { parseGitHubRepo, SECRET_PATTERNS } from "./github";

type Role = db.AppRole;

function roleOf(user: { role?: string | null; openId?: string | null } | null | undefined): Role {
  return db.effectiveRole(user);
}

function isPrivileged(role: Role) {
  return role === "admin" || role === "tester";
}

/** Server-side SEALED gate. Throws 403 FEATURE_SEALED with { current, threshold, key }. */
async function assertFeature(key: string, role: Role) {
  const access = await db.canAccessFeature(key, role);
  if (!access.allowed) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `FEATURE_SEALED:${key}:${access.current}:${access.threshold}`,
    });
  }
  return access;
}

const TRANSFER_CHECKLIST = [
  "① 시크릿 키 제거",
  "② .env.example 포함",
  "③ 라이선스 확인",
  "④ GitHub Ownership Transfer 실행",
].join("\n");

const QUICK_PHRASES = [
  "아직 분양 중인가요?",
  "혹시 .env.example 주시나요?",
  "로컬 실행 시 에러 있나요?",
  "깃당이세요?",
];

function projectView(p: NonNullable<Awaited<ReturnType<typeof db.getProject>>>) {
  let langRatio: Record<string, number> = {};
  let tags: string[] = [];
  try {
    langRatio = JSON.parse(p.langRatio ?? "{}");
  } catch {
    langRatio = {};
  }
  try {
    tags = JSON.parse(p.tags ?? "[]");
  } catch {
    tags = [];
  }
  return {
    id: p.id,
    ownerId: p.ownerId,
    ownerName: p.ownerName,
    title: p.title,
    repoUrl: p.repoUrl,
    repoFullName: p.repoFullName,
    description: p.description,
    tradeType: p.tradeType,
    price: p.price,
    exchangeCondition: p.exchangeCondition,
    defects: p.defects,
    includesDomain: p.includesDomain,
    includesDesign: p.includesDesign,
    includesUsers: p.includesUsers,
    primaryLang: p.primaryLang,
    langRatio,
    lastCommitAt: p.lastCommitAt,
    todoCount: p.todoCount,
    licenseType: p.licenseType,
    issueCount: p.issueCount,
    commitTemp: p.commitTemp,
    tags,
    thumbnailUrl: p.thumbnailUrl,
    status: p.status,
    isTest: p.isTest,
    createdAt: p.createdAt,
  };
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => {
      if (!opts.ctx.user) return null;
      return { ...opts.ctx.user, appRole: roleOf(opts.ctx.user) };
    }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  features: router({
    list: publicProcedure.query(async ({ ctx }) => {
      await db.seedFeatureFlags();
      const role = roleOf(ctx.user);
      const flags = await db.listFeatureFlags();
      const current = await db.getCachedUserCount();
      return flags.map(f => {
        const privileged = isPrivileged(role);
        const allowed =
          privileged ||
          f.manualOverride === "open" ||
          (f.manualOverride !== "sealed" && current >= f.unlockThreshold);
        return {
          key: f.key,
          displayName: f.displayName,
          unlockThreshold: f.unlockThreshold,
          manualOverride: f.manualOverride,
          teaserCopy: f.teaserCopy,
          allowed,
          current,
          isTester: privileged,
        };
      });
    }),
    setOverride: protectedProcedure
      .input(
        z.object({
          key: z.string(),
          manualOverride: z.enum(["auto", "open", "sealed"]),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        if (roleOf(ctx.user) !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "관리자만 제어할 수 있습니다" });
        await db.updateFeatureFlag(input.key, { manualOverride: input.manualOverride });
        return { success: true };
      }),
    setThreshold: protectedProcedure
      .input(z.object({ key: z.string(), unlockThreshold: z.number().int().min(0) }))
      .mutation(async ({ ctx, input }) => {
        if (roleOf(ctx.user) !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "관리자만 제어할 수 있습니다" });
        await db.updateFeatureFlag(input.key, { unlockThreshold: input.unlockThreshold });
        return { success: true };
      }),
  }),

  projects: router({
    list: publicProcedure
      .input(
        z.object({
          stack: z.string().optional(),
          tradeType: z.string().optional(),
          tag: z.string().optional(),
        }),
      )
      .query(async ({ ctx, input }) => {
        const role = roleOf(ctx.user);
        const isTest = isPrivileged(role);
        const rows = await db.listProjects({ isTest, stack: input.stack, tradeType: input.tradeType, tag: input.tag });
        const starred = ctx.user ? await db.listStarredProjectIds(ctx.user.id) : [];
        return await Promise.all(
          rows.map(async p => ({
            ...projectView(p),
            starCount: await db.countStars(p.id),
            starred: starred.includes(p.id),
          })),
        );
      }),
    get: publicProcedure.input(z.object({ id: z.number() })).query(async ({ ctx, input }) => {
      const p = await db.getProject(input.id);
      if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "매물을 찾을 수 없습니다" });
      const role = roleOf(ctx.user);
      // Test listings are visible only to privileged users.
      if (p.isTest && !isPrivileged(role)) throw new TRPCError({ code: "NOT_FOUND", message: "매물을 찾을 수 없습니다" });
      const starredIds = ctx.user ? await db.listStarredProjectIds(ctx.user.id) : [];
      const owner = await db.getUserById(p.ownerId);
      return {
        ...projectView(p),
        starCount: await db.countStars(p.id),
        starred: starredIds.includes(p.id),
        ownerCommitTemp: owner?.commitTemp ?? p.commitTemp,
      };
    }),
    create: protectedProcedure
      .input(
        z.object({
          title: z.string().min(1),
          repoUrl: z.string().url(),
          description: z.string().optional(),
          tradeType: z.enum(["sale", "exchange", "free"]),
          price: z.number().int().min(0).default(0),
          exchangeCondition: z.string().optional(),
          defects: z.string().optional(),
          includesDomain: z.boolean().default(false),
          includesDesign: z.boolean().default(false),
          includesUsers: z.boolean().default(false),
          manual: z
            .object({
              primaryLang: z.string().optional(),
              lastCommitAt: z.string().optional(),
              todoCount: z.number().int().optional(),
              licenseType: z.string().optional(),
              issueCount: z.number().int().optional(),
            })
            .optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        await assertFeature("marketplace", roleOf(ctx.user));
        const parsed = await parseGitHubRepo(input.repoUrl);
        const manual = input.manual;
        const health = parsed ?? {
          fullName: null,
          primaryLang: manual?.primaryLang ?? null,
          langRatio: {},
          lastCommitAt: manual?.lastCommitAt ? new Date(manual.lastCommitAt) : null,
          todoCount: manual?.todoCount ?? 0,
          licenseType: manual?.licenseType ?? null,
          issueCount: manual?.issueCount ?? 0,
          readmeSnippet: null,
          ogImage: null,
        };
        const langRatioJson = JSON.stringify(health.langRatio ?? {});
        // Commit temperature: README completeness + recent build + last commit recency.
        let temp = 36.5;
        if (health.readmeSnippet && health.readmeSnippet.length > 200) temp += 1.2;
        if (health.lastCommitAt) {
          const days = (Date.now() - +new Date(health.lastCommitAt)) / 86400000;
          if (days <= 30) temp += 1.5;
          else if (days <= 365) temp += 0.5;
          else temp -= 1.0;
        }
        if (health.todoCount > 20) temp -= 0.8;
        temp = Math.max(30, Math.min(60, temp));
        const tags: string[] = [];
        if (health.lastCommitAt && Date.now() - +new Date(health.lastCommitAt) > 365 * 86400000) tags.push("심폐소생 필요");
        else tags.push("완주 가능");
        if (input.tradeType === "free") tags.push("무료나눔");
        const role = roleOf(ctx.user);
        const id = await db.createProject({
          ownerId: ctx.user.id,
          ownerName: ctx.user.name ?? null,
          title: input.title,
          repoUrl: input.repoUrl,
          repoFullName: health.fullName,
          description: input.description ?? null,
          tradeType: input.tradeType,
          price: input.price,
          exchangeCondition: input.exchangeCondition ?? null,
          defects: input.defects ?? null,
          includesDomain: input.includesDomain,
          includesDesign: input.includesDesign,
          includesUsers: input.includesUsers,
          primaryLang: health.primaryLang,
          langRatio: langRatioJson,
          lastCommitAt: health.lastCommitAt,
          todoCount: health.todoCount,
          licenseType: health.licenseType,
          issueCount: health.issueCount,
          commitTemp: Math.round(temp * 10),
          tags,
          thumbnailUrl: health.ogImage,
          isTest: isPrivileged(role),
        });
        return { id, parsed: parsed !== null };
      }),
    toggleStar: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await assertFeature("marketplace", roleOf(ctx.user));
        const starred = await db.toggleStar(ctx.user.id, input.projectId);
        return { starred, starCount: await db.countStars(input.projectId) };
      }),
    mine: protectedProcedure.query(async ({ ctx }) => {
      const role = roleOf(ctx.user);
      const all = await db.listProjects({ isTest: isPrivileged(role) });
      return all.filter(p => p.ownerId === ctx.user.id).map(projectView);
    }),
    starred: protectedProcedure.query(async ({ ctx }) => {
      const role = roleOf(ctx.user);
      const ids = await db.listStarredProjectIds(ctx.user.id);
      const all = await db.listProjects({ isTest: isPrivileged(role) });
      return all.filter(p => ids.includes(p.id)).map(projectView);
    }),
  }),

  chat: router({
    quickPhrases: publicProcedure.query(() => QUICK_PHRASES),
    openRoom: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const role = roleOf(ctx.user);
        await assertFeature("gitdang_chat", role);
        const project = await db.getProject(input.projectId);
        if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "매물을 찾을 수 없습니다" });
        if (project.ownerId === ctx.user.id) throw new TRPCError({ code: "BAD_REQUEST", message: "본인 매물에는 깃당챗을 열 수 없습니다" });
        const room = await db.createOrGetRoom({
          projectId: input.projectId,
          buyerId: ctx.user.id,
          sellerId: project.ownerId,
          isTest: isPrivileged(role),
        });
        return { roomId: room.id };
      }),
    list: protectedProcedure.query(async ({ ctx }) => {
      const role = roleOf(ctx.user);
      await assertFeature("gitdang_chat", role);
      const rooms = await db.listRoomsForUser(ctx.user.id, isPrivileged(role));
      return await Promise.all(
        rooms.map(async r => {
          const project = await db.getProject(r.projectId);
          const msgs = await db.listMessages(r.id);
          const last = msgs[msgs.length - 1];
          return {
            id: r.id,
            projectId: r.projectId,
            projectTitle: project?.title ?? "레포",
            projectStatus: project?.status ?? "available",
            status: r.status,
            otherId: r.buyerId === ctx.user.id ? r.sellerId : r.buyerId,
            lastMessage: last ? (last.type === "system" ? "시스템 메시지" : (last.body ?? "")) : "",
            updatedAt: r.updatedAt,
          };
        }),
      );
    }),
    getRoom: protectedProcedure.input(z.object({ roomId: z.number() })).query(async ({ ctx, input }) => {
      const role = roleOf(ctx.user);
      await assertFeature("gitdang_chat", role);
      const room = await db.getRoom(input.roomId);
      if (!room) throw new TRPCError({ code: "NOT_FOUND", message: "대화방을 찾을 수 없습니다" });
      if (room.buyerId !== ctx.user.id && room.sellerId !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "참여하지 않은 대화방입니다" });
      }
      const project = await db.getProject(room.projectId);
      const msgs = await db.listMessages(room.id);
      return {
        room: { id: room.id, projectId: room.projectId, buyerId: room.buyerId, sellerId: room.sellerId, status: room.status },
        project: project ? projectView(project) : null,
        messages: msgs.map(m => ({
          id: m.id,
          senderId: m.senderId,
          type: m.type,
          body: m.body,
          prTask: m.prTask,
          prDiscount: m.prDiscount,
          prLink: m.prLink,
          prStatus: m.prStatus,
          amount: m.amount,
          createdAt: m.createdAt,
        })),
      };
    }),
    send: protectedProcedure
      .input(z.object({ roomId: z.number(), body: z.string().min(1).max(2000) }))
      .mutation(async ({ ctx, input }) => {
        const role = roleOf(ctx.user);
        await assertFeature("gitdang_chat", role);
        const room = await db.getRoom(input.roomId);
        if (!room) throw new TRPCError({ code: "NOT_FOUND", message: "대화방을 찾을 수 없습니다" });
        if (room.buyerId !== ctx.user.id && room.sellerId !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "참여하지 않은 대화방입니다" });
        }
        let body = input.body;
        let redacted = false;
        for (const re of SECRET_PATTERNS) {
          if (re.test(body)) {
            re.lastIndex = 0;
            body = body.replace(re, "***REDACTED***");
            redacted = true;
          }
        }
        const id = await db.addMessage({ roomId: room.id, senderId: ctx.user.id, type: "text", body });
        return { id, redacted, body };
      }),
    sendPrNego: protectedProcedure
      .input(
        z.object({
          roomId: z.number(),
          task: z.string().min(1),
          discount: z.number().int().min(0),
          prLink: z.string().url(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const role = roleOf(ctx.user);
        await assertFeature("gitdang_chat", role);
        const room = await db.getRoom(input.roomId);
        if (!room) throw new TRPCError({ code: "NOT_FOUND", message: "대화방을 찾을 수 없습니다" });
        if (room.buyerId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "구매자만 PR 네고를 제안할 수 있습니다" });
        const id = await db.addMessage({
          roomId: room.id,
          senderId: ctx.user.id,
          type: "pr_nego",
          body: input.task,
          prTask: input.task,
          prDiscount: input.discount,
          prLink: input.prLink,
        });
        return { id };
      }),
    respondPrNego: protectedProcedure
      .input(z.object({ roomId: z.number(), messageId: z.number(), accept: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        const role = roleOf(ctx.user);
        await assertFeature("gitdang_chat", role);
        const room = await db.getRoom(input.roomId);
        if (!room) throw new TRPCError({ code: "NOT_FOUND", message: "대화방을 찾을 수 없습니다" });
        if (room.sellerId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "판매자만 응답할 수 있습니다" });
        await db.updatePrStatus(input.messageId, input.accept ? "accepted" : "rejected");
        if (input.accept) {
          await db.updateProjectStatus(room.projectId, "reserved");
          await db.updateRoomStatus(room.id, "reserved");
          await db.addMessage({
            roomId: room.id,
            senderId: null,
            type: "system",
            body: `이관(Transfer) 약속이 확정되었습니다.\n${TRANSFER_CHECKLIST}`,
          });
        }
        return { success: true };
      }),
    pay: protectedProcedure
      .input(z.object({ roomId: z.number(), amount: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const role = roleOf(ctx.user);
        await assertFeature("octocoin_trade", role);
        await assertFeature("gitdang_chat", role);
        const room = await db.getRoom(input.roomId);
        if (!room) throw new TRPCError({ code: "NOT_FOUND", message: "대화방을 찾을 수 없습니다" });
        if (room.buyerId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "구매자만 결제할 수 있습니다" });
        const me = await db.getUserById(ctx.user.id);
        if (!me || me.octocoinBalance < input.amount) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "옥토코인 잔액이 부족합니다. 먼저 충전하세요" });
        }
        const isTest = isPrivileged(role);
        const tradeId = await db.createTrade({
          projectId: room.projectId,
          roomId: room.id,
          buyerId: room.buyerId,
          sellerId: room.sellerId,
          amount: input.amount,
          isTest,
        });
        const held = await db.payWithHold({ tradeId, buyerId: room.buyerId, amount: input.amount, isTest });
        if (!held) throw new TRPCError({ code: "CONFLICT", message: "이미 처리된 결제입니다" });
        await db.updateProjectStatus(room.projectId, "reserved");
        await db.updateRoomStatus(room.id, "reserved");
        await db.addMessage({
          roomId: room.id,
          senderId: null,
          type: "payment",
          body: `옥토코인 ${input.amount}개 결제가 에스크로(HOLD)로 예치되었습니다. 이관 완료 시 판매자에게 정산됩니다.`,
          amount: input.amount,
        });
        await db.addMessage({
          roomId: room.id,
          senderId: null,
          type: "system",
          body: `이관 체크리스트\n${TRANSFER_CHECKLIST}`,
        });
        return { tradeId };
      }),
    confirmReceipt: protectedProcedure
      .input(z.object({ roomId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const role = roleOf(ctx.user);
        await assertFeature("octocoin_trade", role);
        const room = await db.getRoom(input.roomId);
        if (!room) throw new TRPCError({ code: "NOT_FOUND", message: "대화방을 찾을 수 없습니다" });
        if (room.buyerId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "구매자만 수령 확인할 수 있습니다" });
        const isTest = isPrivileged(role);
        const seller = await db.getUserById(room.sellerId);
        // The HOLD trade created by chat.pay carries the real amount and idempotency keys.
        const hold = await db.findHoldTrade(room.id, room.buyerId);
        if (!hold) throw new TRPCError({ code: "BAD_REQUEST", message: "보류 중인 옥토코인 결제가 없습니다. 먼저 결제하세요" });
        const done = await db.settleTrade({
          tradeId: hold.id,
          sellerId: room.sellerId,
          buyerId: room.buyerId,
          amount: hold.amount,
          isTest,
          hasPayoutAccount: Boolean(seller?.payoutAccount),
        });
        if (!done) throw new TRPCError({ code: "CONFLICT", message: "이미 정산된 거래입니다" });
        const amount = hold.amount;
        await db.updateProjectStatus(room.projectId, "transferred");
        await db.updateRoomStatus(room.id, "completed");
        await db.addMessage({
          roomId: room.id,
          senderId: null,
          type: "payment",
          body: `수령이 확인되어 옥토코인 ${amount}개가 판매자에게 지급(SETTLED)되고 즉시 자동 현금화가 시작되었습니다.`,
          amount,
        });
        return { success: true, amount };
      }),
  }),

  wallet: router({
    me: protectedProcedure.query(async ({ ctx }) => {
      const role = roleOf(ctx.user);
      const fresh = await db.getUserById(ctx.user.id);
      const ledger = await db.listLedger(ctx.user.id, isPrivileged(role));
      return {
        balance: fresh?.octocoinBalance ?? 0,
        adoptionTickets: fresh?.adoptionTickets ?? 0,
        commitTemp: fresh?.commitTemp ?? 365,
        payoutBank: fresh?.payoutBank ?? null,
        payoutAccount: fresh?.payoutAccount ?? null,
        payoutHolder: fresh?.payoutHolder ?? null,
        githubUsername: fresh?.githubUsername ?? null,
        ledger,
      };
    }),
    charge: protectedProcedure
      .input(z.object({ amount: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const role = roleOf(ctx.user);
        await assertFeature("octocoin_trade", role);
        await db.chargeOctocoin(ctx.user.id, input.amount, isPrivileged(role));
        const fresh = await db.getUserById(ctx.user.id);
        return { balance: fresh?.octocoinBalance ?? 0 };
      }),
    setPayoutAccount: protectedProcedure
      .input(
        z.object({
          bank: z.string().min(1),
          account: z.string().min(1),
          holder: z.string().min(1),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        await db.updateUserWallet(ctx.user.id, {
          payoutBank: input.bank,
          payoutAccount: input.account,
          payoutHolder: input.holder,
        });
        return { success: true };
      }),
    setGithubUsername: protectedProcedure
      .input(z.object({ username: z.string().min(1) }))
      .mutation(async ({ ctx, input }) => {
        await db.updateUserWallet(ctx.user.id, { githubUsername: input.username });
        return { success: true };
      }),
  }),

  drop: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const role = roleOf(ctx.user);
      await assertFeature("repo_drop", role);
      const isTest = isPrivileged(role);
      const mine = (await db.listProjects({ isTest })).filter(p => p.ownerId === ctx.user.id && p.status !== "donated");
      const donated = await db.listDonatedProjects(isTest);
      return { mine: mine.map(projectView), donated: donated.map(projectView) };
    }),
    donate: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const role = roleOf(ctx.user);
        await assertFeature("repo_drop", role);
        const ok = await db.donateProject({ userId: ctx.user.id, projectId: input.projectId, isTest: isPrivileged(role) });
        if (!ok) throw new TRPCError({ code: "BAD_REQUEST", message: "기부할 수 없는 레포입니다 (본인 레포만 가능)" });
        const fresh = await db.getUserById(ctx.user.id);
        return { success: true, tickets: fresh?.adoptionTickets ?? 0 };
      }),
    claim: protectedProcedure
      .input(z.object({ projectId: z.number(), useTicket: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        const role = roleOf(ctx.user);
        await assertFeature("repo_drop", role);
        const result = await db.claimDonatedProject({
          userId: ctx.user.id,
          projectId: input.projectId,
          useTicket: input.useTicket,
          isTest: isPrivileged(role),
        });
        if (!result.ok) throw new TRPCError({ code: "BAD_REQUEST", message: result.message });
        return result;
      }),
  }),

  randomBox: router({
    draw: protectedProcedure
      .input(z.object({ useTicket: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        const role = roleOf(ctx.user);
        await assertFeature("random_box", role);
        const isTest = isPrivileged(role);
        const me = await db.getUserById(ctx.user.id);
        if (!me) throw new TRPCError({ code: "UNAUTHORIZED", message: "로그인이 필요합니다" });
        const COST = 100;
        if (input.useTicket) {
          if (me.adoptionTickets < 1) throw new TRPCError({ code: "BAD_REQUEST", message: "입양권이 부족합니다" });
          await db.updateUserWallet(ctx.user.id, { adoptionTickets: me.adoptionTickets - 1 });
        } else {
          if (me.octocoinBalance < COST) throw new TRPCError({ code: "BAD_REQUEST", message: `옥토코인 ${COST}개가 필요합니다` });
          await db.chargeOctocoin(ctx.user.id, -COST, isTest).catch(() => undefined);
          await db.updateUserWallet(ctx.user.id, { octocoinBalance: me.octocoinBalance - COST });
        }
        const picked = await db.randomAvailableProject(isTest);
        if (!picked) throw new TRPCError({ code: "NOT_FOUND", message: "랜덤박스에 넣을 레포가 없습니다" });
        const dbInst = await db.getDb();
        void dbInst;
        return { project: projectView(picked), cost: input.useTicket ? "입양권 1장" : `${COST} 옥토코인` };
      }),
    claim: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const role = roleOf(ctx.user);
        await assertFeature("random_box", role);
        const p = await db.getProject(input.projectId);
        if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "레포를 찾을 수 없습니다" });
        await db.updateProjectStatus(input.projectId, "reserved");
        return { success: true };
      }),
  }),

  admin: router({
    flags: protectedProcedure.query(async ({ ctx }) => {
      if (roleOf(ctx.user) !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "관리자만 접근할 수 있습니다" });
      await db.seedFeatureFlags();
      const current = await db.getCachedUserCount();
      const flags = await db.listFeatureFlags();
      return { current, flags };
    }),
    stats: protectedProcedure.query(async ({ ctx }) => {
      if (roleOf(ctx.user) !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "관리자만 접근할 수 있습니다" });
      const role = roleOf(ctx.user);
      return {
        users: await db.getCachedUserCount(),
        projects: await db.countProjects(isPrivileged(role)),
      };
    }),
  }),
});

export type AppRouter = typeof appRouter;
