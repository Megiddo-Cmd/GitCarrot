import { and, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import {
  chatMessages,
  chatRooms,
  donations,
  featureFlags,
  octocoinLedger,
  projects,
  stars,
  trades,
  type InsertUser,
  type User,
  users,
} from "../drizzle/schema";
import { ENV } from './_core/env';

// The managed database closes a connection after about 340 seconds without
// traffic, and TCP keep-alive does not prevent it. Keep this pool when changing
// the file: it closes idle connections first, so a request after a quiet period
// does not pick up a connection the server already dropped.
const IDLE_TIMEOUT_MS = 240_000;
const CONNECTION_LOST_CODES = new Set(["PROTOCOL_CONNECTION_LOST", "ECONNRESET", "EPIPE"]);

function isConnectionLost(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && CONNECTION_LOST_CODES.has(code);
}

function isReadStatement(query: unknown): boolean {
  const sql = typeof query === "string" ? query : (query as { sql?: unknown } | null)?.sql;
  return typeof sql === "string" && /^\s*(select|show)\b/i.test(sql);
}

function createDb(uri: string) {
  const pool = mysql.createPool({
    uri,
    connectionLimit: 10,
    // mysql2 closes idle connections only when maxIdle is below connectionLimit.
    maxIdle: 5,
    idleTimeout: IDLE_TIMEOUT_MS,
  });

  // Retry a read once on another connection when its connection was lost.
  // Writes are not retried: a lost connection cannot tell whether they applied.
  for (const method of ["query", "execute"] as const) {
    const run = pool[method].bind(pool) as (...args: unknown[]) => Promise<unknown>;
    const runWithRetry = async (...args: unknown[]) => {
      try {
        return await run(...args);
      } catch (error) {
        if (!isReadStatement(args[0]) || !isConnectionLost(error)) throw error;
        return run(...args);
      }
    };
    Object.assign(pool, { [method]: runWithRetry });
  }

  return drizzle(pool);
}

let _db: ReturnType<typeof createDb> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = createDb(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

function getAffectedRows(result: unknown): number {
  const header = Array.isArray(result) ? result[0] : result;
  const affectedRows = (header as { affectedRows?: unknown } | null)?.affectedRows;
  return typeof affectedRows === "number" ? affectedRows : 0;
}

function isDuplicateEntryError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const candidate = current as { code?: unknown; errno?: unknown; cause?: unknown };
    if (candidate.code === "ER_DUP_ENTRY" || candidate.errno === 1062) return true;
    current = candidate.cause;
  }
  return false;
}

function safeDbErrorCode(error: unknown): string {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const candidate = current as { code?: unknown; errno?: unknown; cause?: unknown };
    if (typeof candidate.code === "string" && /^[A-Z0-9_]{1,40}$/.test(candidate.code)) {
      return candidate.code;
    }
    if (typeof candidate.errno === "number" && Number.isInteger(candidate.errno)) {
      return `ERRNO_${candidate.errno}`;
    }
    current = candidate.cause;
  }
  return "UNKNOWN";
}

function buildUserWrite(user: InsertUser): {
  values: InsertUser;
  updateSet: Record<string, unknown>;
} {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const values: InsertUser = {
    openId: user.openId,
  };
  const updateSet: Record<string, unknown> = {};

  const textFields = ["name", "email", "loginMethod", "teamRole"] as const;
  type TextField = (typeof textFields)[number];

  const assignNullable = (field: TextField) => {
    const value = user[field];
    if (value === undefined) return;
    const normalized = value ?? null;
    values[field] = normalized;
    updateSet[field] = normalized;
  };

  textFields.forEach(assignNullable);

  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = 'admin';
    updateSet.role = 'admin';
  }

  if (!values.lastSignedIn) {
    values.lastSignedIn = new Date();
  }

  if (Object.keys(updateSet).length === 0) {
    updateSet.lastSignedIn = new Date();
  }

  return { values, updateSet };
}

export async function upsertUser(user: InsertUser): Promise<void> {
  const { values, updateSet } = buildUserWrite(user);
  const db = await getDb();
  if (!db) {
    throw new Error("Database is not available");
  }

  try {
    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error(`[Database] Failed to upsert user (${safeDbErrorCode(error)})`);
    throw error;
  }
}

// First-time JWT/Preview sync: insert only when absent so a concurrent OAuth or
// first sync on another instance is never overwritten.
export async function createUserIfAbsent(
  user: InsertUser,
): Promise<{ inserted: boolean }> {
  const { values } = buildUserWrite(user);
  const db = await getDb();
  if (!db) {
    throw new Error("Database is not available");
  }
  try {
    await db.insert(users).values(values);
    return { inserted: true };
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return { inserted: false };
    }
    console.error(`[Database] Failed to create user (${safeDbErrorCode(error)})`);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// Conditional role update: called only when teamRole changes or 401 clears it,
// so unchanged refreshes never write DB or invalidate other instances' TTL.
// The existing unique openId bounds this update to at most one row.
export async function updateUserTeamRole(
  openId: string,
  expectedRole: string | null,
  teamRole: string | null,
  lastSignedIn: Date,
): Promise<{ updated: boolean }> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.update(users).set({ teamRole, lastSignedIn }).where(and(
    eq(users.openId, openId),
    expectedRole === null ? isNull(users.teamRole) : eq(users.teamRole, expectedRole),
  ));
  return { updated: getAffectedRows(result) === 1 };
}

// TODO: add feature queries here as your schema grows.

// ---------------------------------------------------------------------------
// GitBay data layer
// ---------------------------------------------------------------------------

export type AppRole = "user" | "tester" | "admin";

const TESTER_OPEN_IDS = new Set(
  (process.env.GITBAY_TESTER_OPENIDS ?? "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean),
);

export function effectiveRole(user: { role?: string | null; openId?: string | null } | null | undefined): AppRole {
  if (!user) return "user";
  if (user.role === "admin" || user.role === "tester") return user.role;
  if (user.openId && TESTER_OPEN_IDS.has(user.openId)) return "tester";
  if (user.openId && user.openId === ENV.ownerOpenId) return "admin";
  return "user";
}

// cachedUserCount: cached 1~5 minutes per spec.
const USER_COUNT_TTL_MS = 3 * 60 * 1000;
let cachedUserCount: { value: number; at: number } | null = null;

export async function getCachedUserCount(): Promise<number> {
  if (cachedUserCount && Date.now() - cachedUserCount.at < USER_COUNT_TTL_MS) {
    return cachedUserCount.value;
  }
  const db = await getDb();
  if (!db) return 0;
  const rows = await db.select({ id: users.id }).from(users);
  cachedUserCount = { value: rows.length, at: Date.now() };
  return rows.length;
}

export const FEATURE_SEEDS = [
  { key: "marketplace", displayName: "매물 등록·탐색·상태표·Star", unlockThreshold: 0, teaserCopy: "방치된 레포를 분양하는 마켓플레이스" },
  { key: "gitdang_chat", displayName: "깃당챗 (1:1 채팅 + PR 네고 + 마스킹)", unlockThreshold: 50, teaserCopy: "깃당이세요? 거래 상대와 안전하게 대화하고 PR로 네고하세요" },
  { key: "octocoin_trade", displayName: "옥토코인 구매·결제·즉시 자동 현금화", unlockThreshold: 50, teaserCopy: "에스크로 결제부터 즉시 자동 현금화까지, 플랫폼 전용 재화 옥토코인" },
  { key: "repo_drop", displayName: "레포 헌옷수거함 (비대칭 교환)", unlockThreshold: 150, teaserCopy: "방치 레포 1개를 기부하면 입양권 1장 발급!" },
  { key: "random_box", displayName: "무덤 레포 랜덤박스", unlockThreshold: 300, teaserCopy: "심폐소생 챌린지용 랜덤 레포 가챠" },
] as const;

export async function seedFeatureFlags(): Promise<void> {
  const db = await getDb();
  if (!db) return;
  for (const seed of FEATURE_SEEDS) {
    await db
      .insert(featureFlags)
      .values({
        key: seed.key,
        displayName: seed.displayName,
        unlockThreshold: seed.unlockThreshold,
        manualOverride: "auto",
        teaserCopy: seed.teaserCopy,
      })
      .onDuplicateKeyUpdate({ set: { displayName: seed.displayName } });
  }
}

export type FeatureAccess = {
  allowed: boolean;
  current: number;
  threshold: number;
  manualOverride: string;
  isTester: boolean;
};

export async function canAccessFeature(
  key: string,
  role: AppRole,
): Promise<FeatureAccess> {
  const db = await getDb();
  const current = await getCachedUserCount();
  const isTester = role === "admin" || role === "tester";
  if (!db) return { allowed: true, current, threshold: 0, manualOverride: "auto", isTester };
  const rows = await db.select().from(featureFlags).where(eq(featureFlags.key, key)).limit(1);
  const flag = rows[0];
  if (!flag) return { allowed: true, current, threshold: 0, manualOverride: "auto", isTester };
  let allowed = false;
  if (isTester) allowed = true;
  else if (flag.manualOverride === "open") allowed = true;
  else if (flag.manualOverride === "sealed") allowed = false;
  else allowed = current >= flag.unlockThreshold;
  return { allowed, current, threshold: flag.unlockThreshold, manualOverride: flag.manualOverride, isTester };
}

export async function listFeatureFlags() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(featureFlags);
}

export async function updateFeatureFlag(
  key: string,
  patch: { manualOverride?: string; unlockThreshold?: number },
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const set: Record<string, unknown> = { updatedAt: new Date() };
  if (patch.manualOverride !== undefined) set.manualOverride = patch.manualOverride;
  if (patch.unlockThreshold !== undefined) set.unlockThreshold = patch.unlockThreshold;
  await db.update(featureFlags).set(set).where(eq(featureFlags.key, key));
}

export async function getUserById(id: number): Promise<User | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return rows[0];
}

export async function updateUserWallet(
  userId: number,
  patch: Partial<Pick<User, "octocoinBalance" | "adoptionTickets" | "commitTemp" | "payoutBank" | "payoutAccount" | "payoutHolder" | "githubUsername">>,
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(users).set(patch).where(eq(users.id, userId));
}

// ---- Projects ----

export async function listProjects(opts: { isTest: boolean; stack?: string; tradeType?: string; tag?: string }) {
  const db = await getDb();
  if (!db) return [];
  let rows = await db.select().from(projects).where(eq(projects.isTest, opts.isTest));
  rows = rows.filter(p => p.status !== "donated");
  if (opts.tradeType && opts.tradeType !== "all") rows = rows.filter(p => p.tradeType === opts.tradeType);
  if (opts.stack && opts.stack !== "전체") rows = rows.filter(p => p.primaryLang === opts.stack);
  if (opts.tag) {
    rows = rows.filter(p => {
      try {
        const tags: string[] = JSON.parse(p.tags ?? "[]");
        return tags.includes(opts.tag!);
      } catch {
        return false;
      }
    });
  }
  return rows.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
}

export async function getProject(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  return rows[0];
}

export async function createProject(input: {
  ownerId: number;
  ownerName?: string | null;
  title: string;
  repoUrl: string;
  repoFullName?: string | null;
  description?: string | null;
  tradeType: "sale" | "exchange" | "free";
  price: number;
  exchangeCondition?: string | null;
  defects?: string | null;
  includesDomain: boolean;
  includesDesign: boolean;
  includesUsers: boolean;
  primaryLang?: string | null;
  langRatio?: string | null;
  lastCommitAt?: Date | null;
  todoCount: number;
  licenseType?: string | null;
  issueCount: number;
  commitTemp: number;
  tags: string[];
  thumbnailUrl?: string | null;
  isTest: boolean;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [res] = await db.insert(projects).values({
    ...input,
    tags: JSON.stringify(input.tags),
    status: "available",
  });
  return Number((res as { insertId?: number }).insertId ?? 0);
}

export async function updateProjectStatus(
  id: number,
  status: "available" | "reserved" | "transferred" | "donated",
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(projects).set({ status }).where(eq(projects.id, id));
}

export async function toggleStar(userId: number, projectId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const existing = await db.select().from(stars).where(and(eq(stars.userId, userId), eq(stars.projectId, projectId)));
  if (existing.length > 0) {
    const { sql } = await import("drizzle-orm");
    await db.delete(stars).where(and(eq(stars.userId, userId), eq(stars.projectId, projectId)));
    void sql;
    return false;
  }
  await db.insert(stars).values({ userId, projectId });
  return true;
}

export async function listStarredProjectIds(userId: number): Promise<number[]> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select({ projectId: stars.projectId }).from(stars).where(eq(stars.userId, userId));
  return rows.map(r => r.projectId);
}

export async function countStars(projectId: number): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const rows = await db.select().from(stars).where(eq(stars.projectId, projectId));
  return rows.length;
}

// ---- Chat ----

export async function createOrGetRoom(input: {
  projectId: number;
  buyerId: number;
  sellerId: number;
  isTest: boolean;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const existing = await db
    .select()
    .from(chatRooms)
    .where(and(eq(chatRooms.projectId, input.projectId), eq(chatRooms.buyerId, input.buyerId)));
  if (existing.length > 0) return existing[0];
  const [res] = await db.insert(chatRooms).values({ ...input, status: "negotiating" });
  const id = Number((res as { insertId?: number }).insertId ?? 0);
  const rows = await db.select().from(chatRooms).where(eq(chatRooms.id, id));
  return rows[0];
}

export async function listRoomsForUser(userId: number, isTest: boolean) {
  const db = await getDb();
  if (!db) return [];
  const all = await db.select().from(chatRooms).where(eq(chatRooms.isTest, isTest));
  return all.filter(r => r.buyerId === userId || r.sellerId === userId);
}

export async function getRoom(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(chatRooms).where(eq(chatRooms.id, id)).limit(1);
  return rows[0];
}

export async function updateRoomStatus(id: number, status: "negotiating" | "reserved" | "completed") {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(chatRooms).set({ status, updatedAt: new Date() }).where(eq(chatRooms.id, id));
}

export async function listMessages(roomId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(chatMessages).where(eq(chatMessages.roomId, roomId));
}

export async function addMessage(input: {
  roomId: number;
  senderId: number | null;
  type: "text" | "pr_nego" | "system" | "payment";
  body?: string | null;
  prTask?: string | null;
  prDiscount?: number | null;
  prLink?: string | null;
  amount?: number | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [res] = await db.insert(chatMessages).values({
    ...input,
    prStatus: input.type === "pr_nego" ? "pending" : null,
  });
  return Number((res as { insertId?: number }).insertId ?? 0);
}

export async function updatePrStatus(messageId: number, status: "accepted" | "rejected") {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(chatMessages).set({ prStatus: status }).where(eq(chatMessages.id, messageId));
}

// ---- Octocoin ledger & trades ----

async function ledgerInsert(input: {
  userId: number;
  type: string;
  amount: number;
  tradeId?: number | null;
  payoutStatus?: string | null;
  idempotencyKey: string;
  isTest: boolean;
}): Promise<boolean> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  try {
    await db.insert(octocoinLedger).values(input);
    return true;
  } catch (error) {
    if (isDuplicateEntryError(error)) return false;
    throw error;
  }
}

export async function chargeOctocoin(userId: number, amount: number, isTest: boolean) {
  const key = `charge:${userId}:${amount}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
  const ok = await ledgerInsert({ userId, type: "CHARGE", amount, idempotencyKey: key, isTest });
  if (!ok) return;
  const user = await getUserById(userId);
  if (user) await updateUserWallet(userId, { octocoinBalance: user.octocoinBalance + amount });
}

export async function listLedger(userId: number, isTest: boolean) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select()
    .from(octocoinLedger)
    .where(and(eq(octocoinLedger.userId, userId), eq(octocoinLedger.isTest, isTest)));
  return rows.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 50);
}

export async function createTrade(input: {
  projectId: number;
  roomId?: number | null;
  buyerId: number;
  sellerId: number;
  amount: number;
  isTest: boolean;
}): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [res] = await db.insert(trades).values({ ...input, status: "hold" });
  return Number((res as { insertId?: number }).insertId ?? 0);
}

export async function getTrade(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(trades).where(eq(trades.id, id)).limit(1);
  return rows[0];
}

export async function findHoldTrade(roomId: number, buyerId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db
    .select()
    .from(trades)
    .where(and(eq(trades.roomId, roomId), eq(trades.buyerId, buyerId), eq(trades.status, "hold")));
  return rows[0];
}

export async function payWithHold(input: {
  tradeId: number;
  buyerId: number;
  amount: number;
  isTest: boolean;
}): Promise<boolean> {
  const ok = await ledgerInsert({
    userId: input.buyerId,
    type: "HOLD",
    amount: -input.amount,
    tradeId: input.tradeId,
    idempotencyKey: `hold:${input.tradeId}`,
    isTest: input.isTest,
  });
  if (!ok) return false;
  const user = await getUserById(input.buyerId);
  if (user) await updateUserWallet(input.buyerId, { octocoinBalance: user.octocoinBalance - input.amount });
  return true;
}

/** Settle: seller RECEIVE + immediate AUTO_CASHOUT (burn) with payout record. */
export async function settleTrade(input: {
  tradeId: number;
  sellerId: number;
  buyerId: number;
  amount: number;
  isTest: boolean;
  hasPayoutAccount: boolean;
}): Promise<boolean> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const received = await ledgerInsert({
    userId: input.sellerId,
    type: "RECEIVE",
    amount: input.amount,
    tradeId: input.tradeId,
    idempotencyKey: `receive:${input.tradeId}`,
    isTest: input.isTest,
  });
  if (!received) return false;
  await ledgerInsert({
    userId: input.buyerId,
    type: "RELEASE",
    amount: 0,
    tradeId: input.tradeId,
    idempotencyKey: `release:${input.tradeId}`,
    isTest: input.isTest,
  });
  const seller = await getUserById(input.sellerId);
  if (seller) await updateUserWallet(input.sellerId, { octocoinBalance: seller.octocoinBalance + input.amount });
  // Instant auto cash-out: burn the coins and record the KRW payout.
  const payoutStatus = input.hasPayoutAccount ? "COMPLETED" : "PENDING";
  const cashed = await ledgerInsert({
    userId: input.sellerId,
    type: "AUTO_CASHOUT",
    amount: -input.amount,
    tradeId: input.tradeId,
    payoutStatus,
    idempotencyKey: `cashout:${input.tradeId}`,
    isTest: input.isTest,
  });
  if (cashed && seller) {
    await updateUserWallet(input.sellerId, { octocoinBalance: seller.octocoinBalance });
  }
  await db.update(trades).set({ status: "settled", updatedAt: new Date() }).where(eq(trades.id, input.tradeId));
  return true;
}

export async function refundTrade(input: {
  tradeId: number;
  buyerId: number;
  amount: number;
  isTest: boolean;
}): Promise<boolean> {
  const ok = await ledgerInsert({
    userId: input.buyerId,
    type: "REFUND",
    amount: input.amount,
    tradeId: input.tradeId,
    idempotencyKey: `refund:${input.tradeId}`,
    isTest: input.isTest,
  });
  if (!ok) return false;
  const user = await getUserById(input.buyerId);
  if (user) await updateUserWallet(input.buyerId, { octocoinBalance: user.octocoinBalance + input.amount });
  const db = await getDb();
  if (db) await db.update(trades).set({ status: "refunded", updatedAt: new Date() }).where(eq(trades.id, input.tradeId));
  return true;
}

// ---- Drop-off bin & random box ----

export async function donateProject(input: {
  userId: number;
  projectId: number;
  isTest: boolean;
}): Promise<boolean> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const project = await getProject(input.projectId);
  if (!project || project.ownerId !== input.userId || project.status === "donated") return false;
  await db.insert(donations).values({ userId: input.userId, projectId: input.projectId, ticketIssued: true, isTest: input.isTest });
  await updateProjectStatus(input.projectId, "donated");
  const user = await getUserById(input.userId);
  if (user) await updateUserWallet(input.userId, { adoptionTickets: user.adoptionTickets + 1 });
  return true;
}

export async function listDonatedProjects(isTest: boolean) {
  const db = await getDb();
  if (!db) return [];
  const all = await db.select().from(projects).where(eq(projects.isTest, isTest));
  return all.filter(p => p.status === "donated");
}

export async function claimDonatedProject(input: {
  userId: number;
  projectId: number;
  useTicket: boolean;
  isTest: boolean;
}): Promise<{ ok: boolean; message: string }> {
  const user = await getUserById(input.userId);
  if (!user) return { ok: false, message: "사용자를 찾을 수 없습니다" };
  if (input.useTicket && user.adoptionTickets < 1) return { ok: false, message: "입양권이 부족합니다" };
  const project = await getProject(input.projectId);
  if (!project || project.status !== "donated") return { ok: false, message: "이미 분양된 레포입니다" };
  if (input.useTicket) await updateUserWallet(input.userId, { adoptionTickets: user.adoptionTickets - 1 });
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(projects).set({ ownerId: input.userId, ownerName: user.name ?? null, status: "available" }).where(eq(projects.id, input.projectId));
  return { ok: true, message: "입양 완료! Ownership Transfer 안내가 깃당챗으로 발송됩니다" };
}

export async function randomAvailableProject(isTest: boolean) {
  const db = await getDb();
  if (!db) return undefined;
  const all = await db.select().from(projects).where(eq(projects.isTest, isTest));
  const pool = all.filter(p => p.status === "available" || p.status === "donated");
  if (pool.length === 0) return undefined;
  return pool[Math.floor(Math.random() * pool.length)];
}

export async function countProjects(isTest: boolean): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const rows = await db.select().from(projects).where(eq(projects.isTest, isTest));
  return rows.length;
}
