// server/_core/app.ts
import "dotenv/config";
import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";

// shared/const.ts
var COOKIE_NAME = "webdev_app_session";
var ONE_YEAR_MS = 1e3 * 60 * 60 * 24 * 365;
var AXIOS_TIMEOUT_MS = 3e4;
var UNAUTHED_ERR_MSG = "Please login (10001)";
var NOT_ADMIN_ERR_MSG = "You do not have required permission (10002)";
var OAUTH_STATE_COOKIE = "__Host-oauth_state";
var encodeOAuthState = (state) => btoa(JSON.stringify(state));
var decodeOAuthState = (state) => {
  let decoded;
  try {
    decoded = atob(state);
  } catch {
    return { redirectUri: "" };
  }
  try {
    const parsed = JSON.parse(decoded);
    if (parsed && typeof parsed.redirectUri === "string") return parsed;
  } catch {
  }
  return { redirectUri: decoded };
};

// server/_core/oauth.ts
import { parse as parseCookieHeader2 } from "cookie";
import { randomUUID as randomUUID2 } from "crypto";

// server/_core/cookies.ts
function getSessionCookieOptions(_req) {
  return { httpOnly: true, path: "/", sameSite: "none", secure: true };
}

// shared/_core/errors.ts
var HttpError = class extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.name = "HttpError";
  }
  statusCode;
};
var ForbiddenError = (msg) => new HttpError(403, msg);

// server/_core/sdk.ts
import axios from "axios";
import { parse as parseCookieHeader } from "cookie";
import { randomUUID } from "crypto";
import { SignJWT, jwtVerify } from "jose";

// server/db.ts
import { and, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

// drizzle/schema.ts
import {
  bigint,
  boolean,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar
} from "drizzle-orm/mysql-core";
var users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  /** Current Manus team role, separate from this site's role. */
  teamRole: varchar("teamRole", { length: 64 }),
  /** App role: 'user' | 'tester' | 'admin'. Tester/admin bypass SEALED gating. */
  role: mysqlEnum("role", ["user", "admin", "tester"]).default("user").notNull(),
  /** GitHub username (for repo ownership transfer display). */
  githubUsername: varchar("githubUsername", { length: 64 }),
  /** Commit temperature x10 (365 = 36.5°C). */
  commitTemp: int("commitTemp").default(365).notNull(),
  /** Octocoin wallet balance. */
  octocoinBalance: int("octocoinBalance").default(0).notNull(),
  /** Adoption tickets earned from the repo drop-off bin. */
  adoptionTickets: int("adoptionTickets").default(0).notNull(),
  /** Registered payout bank / account / holder for instant auto cash-out. */
  payoutBank: varchar("payoutBank", { length: 32 }),
  payoutAccount: varchar("payoutAccount", { length: 64 }),
  payoutHolder: varchar("payoutHolder", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull()
});
var featureFlags = mysqlTable("feature_flags", {
  key: varchar("key", { length: 50 }).primaryKey(),
  displayName: varchar("displayName", { length: 100 }).notNull(),
  unlockThreshold: int("unlockThreshold").notNull(),
  manualOverride: varchar("manualOverride", { length: 10 }).default("auto").notNull(),
  teaserCopy: text("teaserCopy"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var projects = mysqlTable("projects", {
  id: int("id").autoincrement().primaryKey(),
  ownerId: int("ownerId").notNull(),
  ownerName: varchar("ownerName", { length: 100 }),
  title: varchar("title", { length: 200 }).notNull(),
  repoUrl: varchar("repoUrl", { length: 300 }).notNull(),
  repoFullName: varchar("repoFullName", { length: 200 }),
  description: text("description"),
  tradeType: mysqlEnum("tradeType", ["sale", "exchange", "free"]).default("sale").notNull(),
  /** Price in Octocoin (0 for free). */
  price: int("price").default(0).notNull(),
  /** Desired exchange condition / rearing conditions. */
  exchangeCondition: text("exchangeCondition"),
  /** Known defects (README 참고, 빌드 에러, API 키 교체 필요...). */
  defects: text("defects"),
  includesDomain: boolean("includesDomain").default(false).notNull(),
  includesDesign: boolean("includesDesign").default(false).notNull(),
  includesUsers: boolean("includesUsers").default(false).notNull(),
  // ---- Auto-parsed repo health ----
  primaryLang: varchar("primaryLang", { length: 50 }),
  /** JSON: { "TypeScript": 62.4, ... } language ratios (%). */
  langRatio: text("langRatio"),
  lastCommitAt: timestamp("lastCommitAt"),
  todoCount: int("todoCount").default(0).notNull(),
  licenseType: varchar("licenseType", { length: 50 }),
  issueCount: int("issueCount").default(0).notNull(),
  commitTemp: int("commitTemp").default(365).notNull(),
  /** JSON array of tags e.g. ["완주 가능","심폐소생 필요"]. */
  tags: text("tags"),
  thumbnailUrl: varchar("thumbnailUrl", { length: 500 }),
  status: mysqlEnum("status", ["available", "reserved", "transferred", "donated"]).default("available").notNull(),
  isTest: boolean("isTest").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var stars = mysqlTable("stars", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  projectId: int("projectId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
});
var chatRooms = mysqlTable("chat_rooms", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  buyerId: int("buyerId").notNull(),
  sellerId: int("sellerId").notNull(),
  status: mysqlEnum("status", ["negotiating", "reserved", "completed"]).default("negotiating").notNull(),
  isTest: boolean("isTest").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var chatMessages = mysqlTable("chat_messages", {
  id: int("id").autoincrement().primaryKey(),
  roomId: int("roomId").notNull(),
  /** null = system message. */
  senderId: int("senderId"),
  type: mysqlEnum("type", ["text", "pr_nego", "system", "payment"]).default("text").notNull(),
  body: text("body"),
  // PR nego payload
  prTask: varchar("prTask", { length: 200 }),
  prDiscount: int("prDiscount"),
  prLink: varchar("prLink", { length: 500 }),
  prStatus: mysqlEnum("prStatus", ["pending", "accepted", "rejected"]),
  // Payment payload
  amount: int("amount"),
  createdAt: timestamp("createdAt").defaultNow().notNull()
});
var trades = mysqlTable("trades", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  roomId: int("roomId"),
  buyerId: int("buyerId").notNull(),
  sellerId: int("sellerId").notNull(),
  amount: int("amount").notNull(),
  status: mysqlEnum("status", ["hold", "settled", "refunded"]).default("hold").notNull(),
  isTest: boolean("isTest").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var octocoinLedger = mysqlTable("octocoin_ledger", {
  id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  type: varchar("type", { length: 20 }).notNull(),
  /** positive = credit, negative = debit. */
  amount: int("amount").notNull(),
  tradeId: int("tradeId"),
  payoutStatus: varchar("payoutStatus", { length: 20 }),
  idempotencyKey: varchar("idempotencyKey", { length: 100 }).unique().notNull(),
  isTest: boolean("isTest").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
});
var donations = mysqlTable("donations", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  projectId: int("projectId").notNull(),
  ticketIssued: boolean("ticketIssued").default(false).notNull(),
  isTest: boolean("isTest").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
});

// server/_core/env.ts
var ENV = {
  get appId() {
    return process.env.MANUS_PROJECT_ID ?? "";
  },
  get cookieSecret() {
    return process.env.MANUS_JWT_SECRET ?? "";
  },
  get databaseUrl() {
    return process.env.DATABASE_URL ?? "";
  },
  get oAuthServerUrl() {
    return process.env.MANUS_OAUTH_API_URL ?? "";
  },
  // Preserve the legacy hint when supplied; otherwise roles remain application data.
  get ownerOpenId() {
    return process.env.OWNER_OPEN_ID ?? "";
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
  get forgeApiUrl() {
    return process.env.MANUS_API_URL ?? "";
  },
  get forgeApiKey() {
    return process.env.MANUS_API_KEY ?? "";
  }
};

// server/db.ts
var IDLE_TIMEOUT_MS = 24e4;
var CONNECTION_LOST_CODES = /* @__PURE__ */ new Set(["PROTOCOL_CONNECTION_LOST", "ECONNRESET", "EPIPE"]);
function isConnectionLost(error) {
  const code = error?.code;
  return typeof code === "string" && CONNECTION_LOST_CODES.has(code);
}
function isReadStatement(query) {
  const sql = typeof query === "string" ? query : query?.sql;
  return typeof sql === "string" && /^\s*(select|show)\b/i.test(sql);
}
function createDb(uri) {
  const pool = mysql.createPool({
    uri,
    connectionLimit: 10,
    // mysql2 closes idle connections only when maxIdle is below connectionLimit.
    maxIdle: 5,
    idleTimeout: IDLE_TIMEOUT_MS
  });
  for (const method of ["query", "execute"]) {
    const run = pool[method].bind(pool);
    const runWithRetry = async (...args) => {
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
var _db = null;
async function getDb() {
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
function getAffectedRows(result) {
  const header = Array.isArray(result) ? result[0] : result;
  const affectedRows = header?.affectedRows;
  return typeof affectedRows === "number" ? affectedRows : 0;
}
function isDuplicateEntryError(error) {
  let current = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const candidate = current;
    if (candidate.code === "ER_DUP_ENTRY" || candidate.errno === 1062) return true;
    current = candidate.cause;
  }
  return false;
}
function safeDbErrorCode(error) {
  let current = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const candidate = current;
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
function buildUserWrite(user) {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }
  const values = {
    openId: user.openId
  };
  const updateSet = {};
  const textFields = ["name", "email", "loginMethod", "teamRole"];
  const assignNullable = (field) => {
    const value = user[field];
    if (value === void 0) return;
    const normalized = value ?? null;
    values[field] = normalized;
    updateSet[field] = normalized;
  };
  textFields.forEach(assignNullable);
  if (user.lastSignedIn !== void 0) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== void 0) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  if (!values.lastSignedIn) {
    values.lastSignedIn = /* @__PURE__ */ new Date();
  }
  if (Object.keys(updateSet).length === 0) {
    updateSet.lastSignedIn = /* @__PURE__ */ new Date();
  }
  return { values, updateSet };
}
async function upsertUser(user) {
  const { values, updateSet } = buildUserWrite(user);
  const db = await getDb();
  if (!db) {
    throw new Error("Database is not available");
  }
  try {
    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet
    });
  } catch (error) {
    console.error(`[Database] Failed to upsert user (${safeDbErrorCode(error)})`);
    throw error;
  }
}
async function createUserIfAbsent(user) {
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
async function getUserByOpenId(openId) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return void 0;
  }
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : void 0;
}
async function updateUserTeamRole(openId, expectedRole, teamRole, lastSignedIn) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.update(users).set({ teamRole, lastSignedIn }).where(and(
    eq(users.openId, openId),
    expectedRole === null ? isNull(users.teamRole) : eq(users.teamRole, expectedRole)
  ));
  return { updated: getAffectedRows(result) === 1 };
}
var TESTER_OPEN_IDS = new Set(
  (process.env.GITBAY_TESTER_OPENIDS ?? "").split(",").map((s) => s.trim()).filter(Boolean)
);
function effectiveRole(user) {
  if (!user) return "user";
  if (user.role === "admin" || user.role === "tester") return user.role;
  if (user.openId && TESTER_OPEN_IDS.has(user.openId)) return "tester";
  if (user.openId && user.openId === ENV.ownerOpenId) return "admin";
  return "user";
}
var USER_COUNT_TTL_MS = 3 * 60 * 1e3;
var cachedUserCount = null;
async function getCachedUserCount() {
  if (cachedUserCount && Date.now() - cachedUserCount.at < USER_COUNT_TTL_MS) {
    return cachedUserCount.value;
  }
  const db = await getDb();
  if (!db) return 0;
  const rows = await db.select({ id: users.id }).from(users);
  cachedUserCount = { value: rows.length, at: Date.now() };
  return rows.length;
}
var FEATURE_SEEDS = [
  { key: "marketplace", displayName: "\uB9E4\uBB3C \uB4F1\uB85D\xB7\uD0D0\uC0C9\xB7\uC0C1\uD0DC\uD45C\xB7Star", unlockThreshold: 0, teaserCopy: "\uBC29\uCE58\uB41C \uB808\uD3EC\uB97C \uBD84\uC591\uD558\uB294 \uB9C8\uCF13\uD50C\uB808\uC774\uC2A4" },
  { key: "gitdang_chat", displayName: "\uAE43\uB2F9\uCC57 (1:1 \uCC44\uD305 + PR \uB124\uACE0 + \uB9C8\uC2A4\uD0B9)", unlockThreshold: 50, teaserCopy: "\uAE43\uB2F9\uC774\uC138\uC694? \uAC70\uB798 \uC0C1\uB300\uC640 \uC548\uC804\uD558\uAC8C \uB300\uD654\uD558\uACE0 PR\uB85C \uB124\uACE0\uD558\uC138\uC694" },
  { key: "octocoin_trade", displayName: "\uC625\uD1A0\uCF54\uC778 \uAD6C\uB9E4\xB7\uACB0\uC81C\xB7\uC989\uC2DC \uC790\uB3D9 \uD604\uAE08\uD654", unlockThreshold: 50, teaserCopy: "\uC5D0\uC2A4\uD06C\uB85C \uACB0\uC81C\uBD80\uD130 \uC989\uC2DC \uC790\uB3D9 \uD604\uAE08\uD654\uAE4C\uC9C0, \uD50C\uB7AB\uD3FC \uC804\uC6A9 \uC7AC\uD654 \uC625\uD1A0\uCF54\uC778" },
  { key: "repo_drop", displayName: "\uB808\uD3EC \uD5CC\uC637\uC218\uAC70\uD568 (\uBE44\uB300\uCE6D \uAD50\uD658)", unlockThreshold: 150, teaserCopy: "\uBC29\uCE58 \uB808\uD3EC 1\uAC1C\uB97C \uAE30\uBD80\uD558\uBA74 \uC785\uC591\uAD8C 1\uC7A5 \uBC1C\uAE09!" },
  { key: "random_box", displayName: "\uBB34\uB364 \uB808\uD3EC \uB79C\uB364\uBC15\uC2A4", unlockThreshold: 300, teaserCopy: "\uC2EC\uD3D0\uC18C\uC0DD \uCC4C\uB9B0\uC9C0\uC6A9 \uB79C\uB364 \uB808\uD3EC \uAC00\uCC60" }
];
async function seedFeatureFlags() {
  const db = await getDb();
  if (!db) return;
  for (const seed of FEATURE_SEEDS) {
    await db.insert(featureFlags).values({
      key: seed.key,
      displayName: seed.displayName,
      unlockThreshold: seed.unlockThreshold,
      manualOverride: "auto",
      teaserCopy: seed.teaserCopy
    }).onDuplicateKeyUpdate({ set: { displayName: seed.displayName } });
  }
}
async function canAccessFeature(key, role) {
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
async function listFeatureFlags() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(featureFlags);
}
async function updateFeatureFlag(key, patch) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const set = { updatedAt: /* @__PURE__ */ new Date() };
  if (patch.manualOverride !== void 0) set.manualOverride = patch.manualOverride;
  if (patch.unlockThreshold !== void 0) set.unlockThreshold = patch.unlockThreshold;
  await db.update(featureFlags).set(set).where(eq(featureFlags.key, key));
}
async function getUserById(id) {
  const db = await getDb();
  if (!db) return void 0;
  const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return rows[0];
}
async function updateUserWallet(userId, patch) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(users).set(patch).where(eq(users.id, userId));
}
async function listProjects(opts) {
  const db = await getDb();
  if (!db) return [];
  let rows = await db.select().from(projects).where(eq(projects.isTest, opts.isTest));
  rows = rows.filter((p) => p.status !== "donated");
  if (opts.tradeType && opts.tradeType !== "all") rows = rows.filter((p) => p.tradeType === opts.tradeType);
  if (opts.stack && opts.stack !== "\uC804\uCCB4") rows = rows.filter((p) => p.primaryLang === opts.stack);
  if (opts.tag) {
    rows = rows.filter((p) => {
      try {
        const tags = JSON.parse(p.tags ?? "[]");
        return tags.includes(opts.tag);
      } catch {
        return false;
      }
    });
  }
  return rows.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
}
async function getProject(id) {
  const db = await getDb();
  if (!db) return void 0;
  const rows = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  return rows[0];
}
async function createProject(input) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [res] = await db.insert(projects).values({
    ...input,
    tags: JSON.stringify(input.tags),
    status: "available"
  });
  return Number(res.insertId ?? 0);
}
async function updateProjectStatus(id, status) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(projects).set({ status }).where(eq(projects.id, id));
}
async function toggleStar(userId, projectId) {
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
async function listStarredProjectIds(userId) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select({ projectId: stars.projectId }).from(stars).where(eq(stars.userId, userId));
  return rows.map((r) => r.projectId);
}
async function countStars(projectId) {
  const db = await getDb();
  if (!db) return 0;
  const rows = await db.select().from(stars).where(eq(stars.projectId, projectId));
  return rows.length;
}
async function createOrGetRoom(input) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const existing = await db.select().from(chatRooms).where(and(eq(chatRooms.projectId, input.projectId), eq(chatRooms.buyerId, input.buyerId)));
  if (existing.length > 0) return existing[0];
  const [res] = await db.insert(chatRooms).values({ ...input, status: "negotiating" });
  const id = Number(res.insertId ?? 0);
  const rows = await db.select().from(chatRooms).where(eq(chatRooms.id, id));
  return rows[0];
}
async function listRoomsForUser(userId, isTest) {
  const db = await getDb();
  if (!db) return [];
  const all = await db.select().from(chatRooms).where(eq(chatRooms.isTest, isTest));
  return all.filter((r) => r.buyerId === userId || r.sellerId === userId);
}
async function getRoom(id) {
  const db = await getDb();
  if (!db) return void 0;
  const rows = await db.select().from(chatRooms).where(eq(chatRooms.id, id)).limit(1);
  return rows[0];
}
async function updateRoomStatus(id, status) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(chatRooms).set({ status, updatedAt: /* @__PURE__ */ new Date() }).where(eq(chatRooms.id, id));
}
async function listMessages(roomId) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(chatMessages).where(eq(chatMessages.roomId, roomId));
}
async function addMessage(input) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [res] = await db.insert(chatMessages).values({
    ...input,
    prStatus: input.type === "pr_nego" ? "pending" : null
  });
  return Number(res.insertId ?? 0);
}
async function updatePrStatus(messageId, status) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(chatMessages).set({ prStatus: status }).where(eq(chatMessages.id, messageId));
}
async function ledgerInsert(input) {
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
async function chargeOctocoin(userId, amount, isTest) {
  const key = `charge:${userId}:${amount}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
  const ok = await ledgerInsert({ userId, type: "CHARGE", amount, idempotencyKey: key, isTest });
  if (!ok) return;
  const user = await getUserById(userId);
  if (user) await updateUserWallet(userId, { octocoinBalance: user.octocoinBalance + amount });
}
async function listLedger(userId, isTest) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select().from(octocoinLedger).where(and(eq(octocoinLedger.userId, userId), eq(octocoinLedger.isTest, isTest)));
  return rows.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 50);
}
async function createTrade(input) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [res] = await db.insert(trades).values({ ...input, status: "hold" });
  return Number(res.insertId ?? 0);
}
async function findHoldTrade(roomId, buyerId) {
  const db = await getDb();
  if (!db) return void 0;
  const rows = await db.select().from(trades).where(and(eq(trades.roomId, roomId), eq(trades.buyerId, buyerId), eq(trades.status, "hold")));
  return rows[0];
}
async function payWithHold(input) {
  const ok = await ledgerInsert({
    userId: input.buyerId,
    type: "HOLD",
    amount: -input.amount,
    tradeId: input.tradeId,
    idempotencyKey: `hold:${input.tradeId}`,
    isTest: input.isTest
  });
  if (!ok) return false;
  const user = await getUserById(input.buyerId);
  if (user) await updateUserWallet(input.buyerId, { octocoinBalance: user.octocoinBalance - input.amount });
  return true;
}
async function settleTrade(input) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const received = await ledgerInsert({
    userId: input.sellerId,
    type: "RECEIVE",
    amount: input.amount,
    tradeId: input.tradeId,
    idempotencyKey: `receive:${input.tradeId}`,
    isTest: input.isTest
  });
  if (!received) return false;
  await ledgerInsert({
    userId: input.buyerId,
    type: "RELEASE",
    amount: 0,
    tradeId: input.tradeId,
    idempotencyKey: `release:${input.tradeId}`,
    isTest: input.isTest
  });
  const seller = await getUserById(input.sellerId);
  if (seller) await updateUserWallet(input.sellerId, { octocoinBalance: seller.octocoinBalance + input.amount });
  const payoutStatus = input.hasPayoutAccount ? "COMPLETED" : "PENDING";
  const cashed = await ledgerInsert({
    userId: input.sellerId,
    type: "AUTO_CASHOUT",
    amount: -input.amount,
    tradeId: input.tradeId,
    payoutStatus,
    idempotencyKey: `cashout:${input.tradeId}`,
    isTest: input.isTest
  });
  if (cashed && seller) {
    await updateUserWallet(input.sellerId, { octocoinBalance: seller.octocoinBalance });
  }
  await db.update(trades).set({ status: "settled", updatedAt: /* @__PURE__ */ new Date() }).where(eq(trades.id, input.tradeId));
  return true;
}
async function donateProject(input) {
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
async function listDonatedProjects(isTest) {
  const db = await getDb();
  if (!db) return [];
  const all = await db.select().from(projects).where(eq(projects.isTest, isTest));
  return all.filter((p) => p.status === "donated");
}
async function claimDonatedProject(input) {
  const user = await getUserById(input.userId);
  if (!user) return { ok: false, message: "\uC0AC\uC6A9\uC790\uB97C \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4" };
  if (input.useTicket && user.adoptionTickets < 1) return { ok: false, message: "\uC785\uC591\uAD8C\uC774 \uBD80\uC871\uD569\uB2C8\uB2E4" };
  const project = await getProject(input.projectId);
  if (!project || project.status !== "donated") return { ok: false, message: "\uC774\uBBF8 \uBD84\uC591\uB41C \uB808\uD3EC\uC785\uB2C8\uB2E4" };
  if (input.useTicket) await updateUserWallet(input.userId, { adoptionTickets: user.adoptionTickets - 1 });
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(projects).set({ ownerId: input.userId, ownerName: user.name ?? null, status: "available" }).where(eq(projects.id, input.projectId));
  return { ok: true, message: "\uC785\uC591 \uC644\uB8CC! Ownership Transfer \uC548\uB0B4\uAC00 \uAE43\uB2F9\uCC57\uC73C\uB85C \uBC1C\uC1A1\uB429\uB2C8\uB2E4" };
}
async function randomAvailableProject(isTest) {
  const db = await getDb();
  if (!db) return void 0;
  const all = await db.select().from(projects).where(eq(projects.isTest, isTest));
  const pool = all.filter((p) => p.status === "available" || p.status === "donated");
  if (pool.length === 0) return void 0;
  return pool[Math.floor(Math.random() * pool.length)];
}
async function countProjects(isTest) {
  const db = await getDb();
  if (!db) return 0;
  const rows = await db.select().from(projects).where(eq(projects.isTest, isTest));
  return rows.length;
}

// server/_core/sdk.ts
var isNonEmptyString = (value) => typeof value === "string" && value.length > 0;
var EXCHANGE_TOKEN_PATH = `/webdev.v1.WebDevAuthPublicService/ExchangeToken`;
var GET_USER_INFO_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfo`;
var GET_USER_INFO_WITH_JWT_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfoWithJwt`;
var START_PROVIDER_LOGIN_PATH = `/webdev.v1.WebDevAuthPublicService/StartProviderLogin`;
var DELETE_USER_PATH = `/webdev.v1.WebDevAuthPublicService/DeleteUser`;
var TEAM_ROLE_DEFAULT_TTL_MS = 5 * 6e4;
var TEAM_ROLE_MIN_TTL_MS = 6e4;
var TEAM_ROLE_MAX_TTL_MS = 60 * 6e4;
var TEAM_ROLE_MIN_MAX_STALE_MS = 30 * 6e4;
var TEAM_ROLE_RETRY_MS = 3e4;
var TEAM_ROLE_CACHE_LIMIT = 1e4;
var resolveTeamRoleTtlMs = (rawSeconds) => {
  if (typeof rawSeconds !== "number" || !Number.isFinite(rawSeconds) || rawSeconds <= 0) {
    return TEAM_ROLE_DEFAULT_TTL_MS;
  }
  return Math.min(
    TEAM_ROLE_MAX_TTL_MS,
    Math.max(TEAM_ROLE_MIN_TTL_MS, Math.round(rawSeconds * 1e3))
  );
};
var normalizeTeamRole = (role) => {
  if (!isNonEmptyString(role)) return null;
  return role === "owner" || role === "admin" ? role : "member";
};
var SAFE_ERROR_CODE_RE = /^[A-Z0-9_]{1,40}$/;
function getHttpStatus(error) {
  const status = error?.response?.status;
  return typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599 ? status : void 0;
}
function classifyAuthError(error) {
  const httpStatus = getHttpStatus(error);
  if (httpStatus !== void 0) return `HTTP_${httpStatus}`;
  let current = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const candidate = current;
    if (typeof candidate.code === "string" && SAFE_ERROR_CODE_RE.test(candidate.code)) {
      return candidate.code;
    }
    if (typeof candidate.errno === "number" && Number.isInteger(candidate.errno)) {
      return `ERRNO_${candidate.errno}`;
    }
    if (typeof candidate.statusCode === "number" && Number.isInteger(candidate.statusCode) && candidate.statusCode >= 400 && candidate.statusCode <= 599) {
      return `APP_${candidate.statusCode}`;
    }
    current = candidate.cause;
  }
  return "UNKNOWN";
}
var OAuthService = class {
  constructor(client) {
    this.client = client;
    console.log("[OAuth] Initialized with baseURL:", ENV.oAuthServerUrl);
    if (!ENV.oAuthServerUrl) {
      console.error(
        "[OAuth] ERROR: MANUS_OAUTH_API_URL is not configured! Set MANUS_OAUTH_API_URL environment variable."
      );
    }
  }
  client;
  decodeState(state) {
    return decodeOAuthState(state).redirectUri;
  }
  async getTokenByCode(code, state) {
    const payload = {
      clientId: ENV.appId,
      grantType: "authorization_code",
      code,
      redirectUri: this.decodeState(state)
    };
    const { data } = await this.client.post(
      EXCHANGE_TOKEN_PATH,
      payload
    );
    return data;
  }
  async getUserInfoByToken(token) {
    const { data } = await this.client.post(
      GET_USER_INFO_PATH,
      {
        accessToken: token.accessToken
      }
    );
    return data;
  }
};
var createOAuthHttpClient = () => axios.create({
  baseURL: ENV.oAuthServerUrl,
  timeout: AXIOS_TIMEOUT_MS
});
var SDKServer = class {
  client;
  oauthService;
  // Per-process freshness evidence, not a source of cross-instance identity.
  // Busy entries are pinned: eviction must not permit duplicate upstream calls.
  teamRoles = /* @__PURE__ */ new Map();
  teamRoleTtlMs = TEAM_ROLE_DEFAULT_TTL_MS;
  constructor(client = createOAuthHttpClient()) {
    this.client = client;
    this.oauthService = new OAuthService(this.client);
  }
  applyServerTeamRoleTtl(rawSeconds) {
    this.teamRoleTtlMs = resolveTeamRoleTtlMs(rawSeconds);
  }
  getTeamRoleMaxStaleMs() {
    return Math.max(TEAM_ROLE_MIN_MAX_STALE_MS, this.teamRoleTtlMs * 2);
  }
  roleState(openId) {
    let state = this.teamRoles.get(openId);
    if (state) {
      this.teamRoles.delete(openId);
      this.teamRoles.set(openId, state);
      return state;
    }
    if (this.teamRoles.size >= TEAM_ROLE_CACHE_LIMIT) {
      for (const [id, entry] of this.teamRoles) {
        if (!entry.inFlight && !entry.pendingLogins) {
          this.teamRoles.delete(id);
          break;
        }
      }
      if (this.teamRoles.size >= TEAM_ROLE_CACHE_LIMIT) return void 0;
    }
    state = { role: null, retryAt: 0 };
    this.teamRoles.set(openId, state);
    return state;
  }
  async runRoleSync(state, work) {
    const flight = Promise.resolve().then(work);
    state.inFlight = flight;
    try {
      await flight;
    } catch (error) {
      state.retryAt = Date.now() + TEAM_ROLE_RETRY_MS;
      throw error;
    } finally {
      if (state.inFlight === flight) state.inFlight = void 0;
    }
  }
  async syncOAuthUser(userInfo) {
    if (!isNonEmptyString(userInfo.openId)) throw ForbiddenError("User identity missing");
    const state = this.roleState(userInfo.openId);
    if (!state) throw ForbiddenError("User sync capacity exceeded");
    state.pendingLogins = (state.pendingLogins ?? 0) + 1;
    try {
      while (state.inFlight) await state.inFlight.catch(() => {
      });
      await this.runRoleSync(state, async () => {
        const teamRole = normalizeTeamRole(userInfo.teamRole);
        state.lastSuccess = void 0;
        await upsertUser({
          openId: userInfo.openId,
          name: userInfo.name || null,
          email: userInfo.email ?? null,
          loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
          teamRole,
          lastSignedIn: /* @__PURE__ */ new Date()
        });
        state.role = teamRole;
        state.lastSuccess = Date.now();
        state.retryAt = 0;
      });
    } finally {
      state.pendingLogins--;
    }
  }
  async refreshTeamRole(openId, jwtToken, state) {
    if (state.inFlight) return state.inFlight;
    if (Date.now() < state.retryAt) return;
    await this.runRoleSync(state, async () => {
      const current = await getUserByOpenId(openId);
      if (!current) return;
      const currentRole = normalizeTeamRole(current.teamRole);
      if (!currentRole) {
        state.lastSuccess = void 0;
        state.role = null;
        return;
      }
      if (state.role !== currentRole) {
        state.lastSuccess = void 0;
        state.role = currentRole;
      }
      if (state.lastSuccess !== void 0 && Date.now() - state.lastSuccess < this.teamRoleTtlMs) return;
      let teamRole;
      let success = false;
      try {
        const info = await this.getUserInfoWithJwt(jwtToken);
        if (info.openId !== openId) {
          state.lastSuccess = void 0;
          state.retryAt = Date.now() + TEAM_ROLE_RETRY_MS;
          console.warn("[Auth] Team role identity mismatch");
          return;
        }
        this.applyServerTeamRoleTtl(info.teamRoleTtlSeconds);
        teamRole = normalizeTeamRole(info.teamRole);
        success = true;
      } catch (error) {
        const status = getHttpStatus(error);
        if (status === 401) {
          teamRole = null;
        } else {
          if (status !== void 0 && status < 500) {
            state.lastSuccess = void 0;
          }
          state.retryAt = Date.now() + TEAM_ROLE_RETRY_MS;
          console.warn(`[Auth] Team role verification unavailable (${classifyAuthError(error)})`);
          return;
        }
      }
      if (success && teamRole === currentRole && current.teamRole === teamRole) {
        state.role = currentRole;
        state.lastSuccess = Date.now();
        state.retryAt = 0;
        return;
      }
      state.lastSuccess = void 0;
      await updateUserTeamRole(
        openId,
        current.teamRole ?? null,
        teamRole,
        /* @__PURE__ */ new Date()
      );
      const updated = await getUserByOpenId(openId);
      const committedRole = normalizeTeamRole(updated?.teamRole);
      state.role = committedRole;
      state.lastSuccess = success && committedRole === teamRole ? Date.now() : void 0;
      state.retryAt = 0;
    });
  }
  deriveLoginMethod(platforms, fallback) {
    if (fallback && fallback.length > 0) return fallback;
    if (!Array.isArray(platforms) || platforms.length === 0) return null;
    const set = new Set(
      platforms.filter((p) => typeof p === "string")
    );
    if (set.has("REGISTERED_PLATFORM_EMAIL")) return "email";
    if (set.has("REGISTERED_PLATFORM_GOOGLE")) return "google";
    if (set.has("REGISTERED_PLATFORM_APPLE")) return "apple";
    if (set.has("REGISTERED_PLATFORM_MICROSOFT") || set.has("REGISTERED_PLATFORM_AZURE"))
      return "microsoft";
    if (set.has("REGISTERED_PLATFORM_GITHUB")) return "github";
    const first = Array.from(set)[0];
    return first ? first.toLowerCase() : null;
  }
  /**
   * Exchange OAuth authorization code for access token
   * @example
   * const tokenResponse = await sdk.exchangeCodeForToken(code, state);
   */
  async exchangeCodeForToken(code, state) {
    return this.oauthService.getTokenByCode(code, state);
  }
  /**
   * Proves to the platform that the caller is this app's server. The platform
   * accepts each assertion once, so mint one per call.
   */
  async createClientAssertion() {
    const clientAssertion = await new SignJWT({}).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setIssuer(ENV.appId).setSubject(ENV.appId).setAudience(ENV.oAuthServerUrl).setJti(randomUUID()).setExpirationTime("60s").sign(this.getSessionSecret());
    return {
      clientAssertionType: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
      clientAssertion
    };
  }
  /**
   * Returns the provider's authorization URL to redirect the browser to. The
   * platform then sends the browser to `redirectUri` with `code` and `state`,
   * or with `error` when the sign-in failed or was cancelled.
   */
  async startProviderLogin(provider, redirectUri, state) {
    const { data } = await this.client.post(
      START_PROVIDER_LOGIN_PATH,
      {
        projectId: ENV.appId,
        provider: `WEBDEV_LOGIN_PROVIDER_${provider.toUpperCase()}`,
        redirectUri,
        state,
        ...await this.createClientAssertion()
      }
    );
    return data.redirectUrl;
  }
  /**
   * Deletes what the platform stores for one of this app's users: the sign-in
   * identities with their name and email, and the tokens. Call it before the
   * app deletes its own rows and clears the session: until it succeeds, a live
   * session recreates the user from the platform's copy. Signing in again
   * creates a new openId.
   */
  async deleteUser(openId) {
    await this.client.post(DELETE_USER_PATH, {
      projectId: ENV.appId,
      openId,
      ...await this.createClientAssertion()
    });
  }
  /**
   * Get user information using access token
   * @example
   * const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
   */
  async getUserInfo(accessToken) {
    const data = await this.oauthService.getUserInfoByToken({
      accessToken
    });
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data.loginProvider ?? data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  parseCookies(cookieHeader) {
    if (!cookieHeader) {
      return /* @__PURE__ */ new Map();
    }
    const parsed = parseCookieHeader(cookieHeader);
    return new Map(Object.entries(parsed));
  }
  getSessionSecret() {
    const secret = ENV.cookieSecret;
    if (!secret) throw new Error("MANUS_JWT_SECRET is unavailable");
    return new TextEncoder().encode(secret);
  }
  /**
   * Create a session token for a Manus user openId
   * @example
   * const sessionToken = await sdk.createSessionToken(userInfo.openId);
   */
  async createSessionToken(openId, options = {}) {
    return this.signSession(
      {
        openId,
        appId: ENV.appId,
        name: options.name || ""
      },
      options
    );
  }
  async signSession(payload, options = {}) {
    const issuedAt = Date.now();
    const expiresInMs = options.expiresInMs ?? ONE_YEAR_MS;
    const expirationSeconds = Math.floor((issuedAt + expiresInMs) / 1e3);
    const secretKey = this.getSessionSecret();
    return new SignJWT({
      openId: payload.openId,
      appId: payload.appId,
      name: payload.name
    }).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setIssuedAt(Math.floor(issuedAt / 1e3)).setExpirationTime(expirationSeconds).sign(secretKey);
  }
  async verifySession(cookieValue) {
    if (!cookieValue) {
      console.warn("[Auth] Missing session cookie");
      return null;
    }
    try {
      const secretKey = this.getSessionSecret();
      const { payload } = await jwtVerify(cookieValue, secretKey, {
        algorithms: ["HS256"]
      });
      const { openId, appId, name } = payload;
      if (!isNonEmptyString(openId) || (!isNonEmptyString(appId) || appId !== ENV.appId) || typeof name !== "string") {
        console.warn("[Auth] Session payload missing required fields");
        return null;
      }
      return {
        openId,
        appId,
        name
      };
    } catch (error) {
      console.warn(`[Auth] Session verification failed (${classifyAuthError(error)})`);
      return null;
    }
  }
  async getUserInfoWithJwt(jwtToken) {
    const payload = {
      jwtToken,
      projectId: ENV.appId
    };
    const { data } = await this.client.post(
      GET_USER_INFO_WITH_JWT_PATH,
      payload
    );
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data.loginProvider ?? data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  async authenticateRequest(req) {
    const cookies = this.parseCookies(req.headers.cookie);
    let sessionToken = cookies.get(COOKIE_NAME);
    if (!sessionToken && req.path.startsWith("/api/scheduled/")) {
      const ticket = cookies.get("app_session_id");
      const identity = await this.verifySession(ticket);
      if (identity?.openId.startsWith(CRON_OPEN_ID_PREFIX)) sessionToken = ticket;
    }
    if (!sessionToken) {
      const authHeader = req.headers.authorization;
      if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
        sessionToken = authHeader.slice(7);
      }
    }
    const session = await this.verifySession(sessionToken);
    if (!session) {
      throw ForbiddenError("Invalid session cookie");
    }
    if (session.openId.startsWith(CRON_OPEN_ID_PREFIX)) {
      const userInfo = await this.getUserInfoWithJwt(sessionToken ?? "");
      const taskUid = userInfo.taskUid ?? null;
      if (!taskUid) {
        throw ForbiddenError("Cron session missing task_uid");
      }
      return buildCronUser(userInfo);
    }
    const sessionUserId = session.openId;
    const signedInAt = /* @__PURE__ */ new Date();
    let user = await getUserByOpenId(sessionUserId);
    let didFirstSync = false;
    let needsReread = false;
    if (!user) {
      const state2 = this.roleState(sessionUserId);
      if (!state2) throw ForbiddenError("User sync capacity exceeded");
      try {
        if (state2.inFlight) {
          await state2.inFlight;
        } else if (Date.now() < state2.retryAt) {
          if (!await getUserByOpenId(sessionUserId)) {
            state2.lastSuccess = void 0;
            throw ForbiddenError("User sync temporarily unavailable");
          }
        } else {
          await this.runRoleSync(state2, async () => {
            if (await getUserByOpenId(sessionUserId)) return;
            state2.lastSuccess = void 0;
            didFirstSync = true;
            const userInfo = await this.getUserInfoWithJwt(sessionToken ?? "");
            if (userInfo.openId !== sessionUserId) throw ForbiddenError("User identity mismatch");
            this.applyServerTeamRoleTtl(userInfo.teamRoleTtlSeconds);
            const teamRole = normalizeTeamRole(userInfo.teamRole);
            const { inserted } = await createUserIfAbsent({
              openId: sessionUserId,
              name: userInfo.name || null,
              email: userInfo.email ?? null,
              loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
              teamRole,
              lastSignedIn: signedInAt
            });
            if (inserted) {
              state2.role = teamRole;
              state2.lastSuccess = Date.now();
            } else {
              const winner = await getUserByOpenId(sessionUserId);
              state2.role = normalizeTeamRole(winner?.teamRole);
              state2.lastSuccess = void 0;
            }
            state2.retryAt = 0;
          });
        }
        user = await getUserByOpenId(sessionUserId);
      } catch (error) {
        console.error(`[Auth] Failed to sync user from OAuth (${classifyAuthError(error)})`);
        throw ForbiddenError("Failed to sync user info");
      }
    }
    if (!user) {
      throw ForbiddenError("User not found");
    }
    let state = this.teamRoles.get(sessionUserId);
    if (state?.inFlight) {
      needsReread = true;
      await state.inFlight;
    }
    const initialRole = normalizeTeamRole(user.teamRole);
    if (!didFirstSync && initialRole) {
      const isFreshSnapshot = state?.lastSuccess !== void 0 && state.role === initialRole && user.teamRole === initialRole && Date.now() - state.lastSuccess < this.teamRoleTtlMs;
      if (!isFreshSnapshot) {
        state = this.roleState(sessionUserId);
        if (state && (state.inFlight || Date.now() >= state.retryAt)) {
          needsReread = true;
          await this.refreshTeamRole(sessionUserId, sessionToken ?? "", state);
        }
      }
    }
    await upsertUser({
      openId: user.openId,
      lastSignedIn: signedInAt
    });
    state = this.teamRoles.get(sessionUserId);
    while (state?.inFlight) {
      needsReread = true;
      await state.inFlight;
      state = this.teamRoles.get(sessionUserId);
    }
    if (needsReread) {
      user = await getUserByOpenId(sessionUserId);
      if (!user) throw ForbiddenError("User not found");
    }
    const role = normalizeTeamRole(user.teamRole);
    state = this.teamRoles.get(sessionUserId);
    const verified = state?.lastSuccess !== void 0 && state.role === role && Date.now() - state.lastSuccess <= this.getTeamRoleMaxStaleMs();
    return { ...user, teamRole: role && verified ? role : null };
  }
};
var CRON_OPEN_ID_PREFIX = "cron_";
function buildCronUser(userInfo) {
  const now = /* @__PURE__ */ new Date();
  return {
    id: -1,
    openId: userInfo.openId,
    name: userInfo.name || "Manus Scheduled Task",
    email: null,
    loginMethod: null,
    teamRole: null,
    role: "user",
    githubUsername: null,
    commitTemp: 365,
    octocoinBalance: 0,
    adoptionTickets: 0,
    payoutBank: null,
    payoutAccount: null,
    payoutHolder: null,
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
    taskUid: userInfo.taskUid ?? void 0,
    isCron: true
  };
}
var sdk = new SDKServer();

// server/_core/oauth.ts
function getQueryParam(req, key) {
  const value = req.query[key];
  return typeof value === "string" ? value : void 0;
}
function publicOrigin(req) {
  const host = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? "").split(",")[0].trim();
  return `${/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? "http" : "https"}://${host}`;
}
async function finishLogin(req, res, user, sessionMs = ONE_YEAR_MS) {
  await sdk.syncOAuthUser(user);
  const sessionToken = await sdk.createSessionToken(user.openId, { name: user.name || "", expiresInMs: sessionMs });
  res.cookie(COOKIE_NAME, sessionToken, { ...getSessionCookieOptions(req), maxAge: sessionMs });
  res.redirect(302, "/");
}
var assertionRejected = (error) => String(
  error?.response?.data?.message ?? ""
).includes("invalid_client");
function logPlatformError(label, error) {
  const hint = assertionRejected(error) ? ": the platform rejected this server's client assertion; check MANUS_JWT_SECRET and MANUS_OAUTH_API_URL" : "";
  console.error(`${label} (${classifyAuthError(error)})${hint}`);
}
function clearOAuthState(res) {
  res.clearCookie(OAUTH_STATE_COOKIE, { path: "/", secure: true, sameSite: "none" });
}
function loginFailed(res, reason) {
  res.redirect(302, `/?login_error=${reason}`);
}
function registerOAuthRoutes(app) {
  app.get("/api/oauth/start", async (req, res) => {
    const provider = getQueryParam(req, "provider");
    if (provider !== "google" && provider !== "microsoft" && provider !== "github") {
      res.status(400).json({ error: "provider must be google, microsoft or github" });
      return;
    }
    const redirectUri = `${publicOrigin(req)}/api/oauth/callback`;
    const nonce = randomUUID2();
    try {
      const redirectUrl = await sdk.startProviderLogin(provider, redirectUri, encodeOAuthState({ redirectUri, nonce }));
      res.cookie(OAUTH_STATE_COOKIE, nonce, { path: "/", maxAge: 18e5, secure: true, sameSite: "none" });
      res.redirect(302, redirectUrl);
    } catch (error) {
      logPlatformError("[OAuth] Start failed", error);
      loginFailed(res, classifyAuthError(error) === "HTTP_403" ? "provider_disabled" : "server_error");
    }
  });
  app.get("/api/oauth/callback", async (req, res) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    const loginError = getQueryParam(req, "error");
    if (loginError && !code) {
      const description = getQueryParam(req, "error_description");
      if (description && /^[a-z_]{1,64}$/.test(description)) {
        console.error("[OAuth] Provider rejected the sign-in:", description);
      }
      clearOAuthState(res);
      loginFailed(res, loginError === "access_denied" ? "access_denied" : "server_error");
      return;
    }
    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }
    const { nonce } = decodeOAuthState(state);
    const expectedNonce = parseCookieHeader2(req.headers.cookie ?? "")[OAUTH_STATE_COOKIE];
    if (!nonce || nonce !== expectedNonce) {
      loginFailed(res, "server_error");
      return;
    }
    clearOAuthState(res);
    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
      if (!userInfo.openId) {
        res.status(400).json({ error: "openId missing from user info" });
        return;
      }
      await finishLogin(req, res, userInfo);
    } catch (error) {
      logPlatformError("[OAuth] Callback failed", error);
      loginFailed(res, "server_error");
    }
  });
}

// server/_core/publicConfig.ts
function publicPlatformConfig(env = process.env) {
  return {
    projectId: env.MANUS_PROJECT_ID ?? "",
    oauthPortalUrl: env.MANUS_OAUTH_PORTAL_URL ?? "",
    apiUrl: env.MANUS_API_URL ?? "",
    apiBrowserKey: env.MANUS_API_BROWSER_KEY ?? ""
  };
}
function publicPlatformScript(env = process.env) {
  const json = JSON.stringify(publicPlatformConfig(env)).replaceAll("<", "\\u003c");
  return `window.__MANUS_CONFIG__=${json};`;
}

// server/routers.ts
import { TRPCError as TRPCError3 } from "@trpc/server";
import { z as z2 } from "zod";

// server/_core/systemRouter.ts
import { z } from "zod";

// server/_core/notification.ts
import { TRPCError } from "@trpc/server";
var TITLE_MAX_LENGTH = 1200;
var CONTENT_MAX_LENGTH = 2e4;
var trimValue = (value) => value.trim();
var isNonEmptyString2 = (value) => typeof value === "string" && value.trim().length > 0;
var buildEndpointUrl = (baseUrl) => {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return new URL(
    "webdevtoken.v1.WebDevService/SendNotification",
    normalizedBase
  ).toString();
};
var validatePayload = (input) => {
  if (!isNonEmptyString2(input.title)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification title is required."
    });
  }
  if (!isNonEmptyString2(input.content)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification content is required."
    });
  }
  const title = trimValue(input.title);
  const content = trimValue(input.content);
  if (title.length > TITLE_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification title must be at most ${TITLE_MAX_LENGTH} characters.`
    });
  }
  if (content.length > CONTENT_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification content must be at most ${CONTENT_MAX_LENGTH} characters.`
    });
  }
  return { title, content };
};
async function notifyOwner(payload) {
  const { title, content } = validatePayload(payload);
  if (!ENV.forgeApiUrl) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service URL is not configured."
    });
  }
  if (!ENV.forgeApiKey) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service API key is not configured."
    });
  }
  const endpoint = buildEndpointUrl(ENV.forgeApiUrl);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${ENV.forgeApiKey}`,
        "content-type": "application/json",
        "connect-protocol-version": "1"
      },
      body: JSON.stringify({ title, content })
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.warn(
        `[Notification] Failed to notify owner (${response.status} ${response.statusText})${detail ? `: ${detail}` : ""}`
      );
      return false;
    }
    return true;
  } catch (error) {
    console.warn("[Notification] Error calling notification service:", error);
    return false;
  }
}

// server/_core/trpc.ts
import { initTRPC, TRPCError as TRPCError2 } from "@trpc/server";
import superjson from "superjson";
var t = initTRPC.context().create({
  transformer: superjson
});
var router = t.router;
var publicProcedure = t.procedure;
var requireUser = t.middleware(async (opts) => {
  const { ctx, next } = opts;
  if (!ctx.user) {
    throw new TRPCError2({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }
  return next({
    ctx: {
      ...ctx,
      user: ctx.user
    }
  });
});
var protectedProcedure = t.procedure.use(requireUser);
var adminProcedure = t.procedure.use(
  t.middleware(async (opts) => {
    const { ctx, next } = opts;
    if (!ctx.user || ctx.user.role !== "admin") {
      throw new TRPCError2({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }
    return next({
      ctx: {
        ...ctx,
        user: ctx.user
      }
    });
  })
);

// server/_core/systemRouter.ts
var systemRouter = router({
  health: publicProcedure.input(
    z.object({
      timestamp: z.number().min(0, "timestamp cannot be negative")
    })
  ).query(() => ({
    ok: true
  })),
  notifyOwner: adminProcedure.input(
    z.object({
      title: z.string().min(1, "title is required"),
      content: z.string().min(1, "content is required")
    })
  ).mutation(async ({ input }) => {
    const delivered = await notifyOwner(input);
    return {
      success: delivered
    };
  })
});

// server/github.ts
var GH_HEADERS = {
  Accept: "application/vnd.github+json",
  "User-Agent": "gitbay-app",
  ...process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}
};
function parseRepoFullName(url) {
  try {
    const u = new URL(url);
    if (!/github\.com$/.test(u.hostname)) return null;
    const parts = u.pathname.replace(/^\/|\/$/g, "").split("/");
    if (parts.length < 2) return null;
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/, "");
    if (!owner || !repo) return null;
    return `${owner}/${repo}`;
  } catch {
    return null;
  }
}
async function ghFetch(path) {
  const res = await fetch(`https://api.github.com${path}`, { headers: GH_HEADERS });
  if (!res.ok) throw new Error(`GitHub API ${res.status}`);
  return res.json();
}
async function parseGitHubRepo(url) {
  const fullName = parseRepoFullName(url);
  if (!fullName) return null;
  const [owner, repo] = fullName.split("/");
  try {
    const [repoInfo, langs, commits, issues] = await Promise.all([
      ghFetch(`/repos/${owner}/${repo}`),
      ghFetch(`/repos/${owner}/${repo}/languages`),
      ghFetch(`/repos/${owner}/${repo}/commits?per_page=1`),
      ghFetch(`/repos/${owner}/${repo}/issues?state=open&per_page=100`)
    ]);
    const total = Object.values(langs).reduce((a, b) => a + b, 0) || 1;
    const langRatio = {};
    for (const [k, v] of Object.entries(langs)) {
      langRatio[k] = Math.round(v / total * 1e3) / 10;
    }
    let readmeSnippet = null;
    let todoCount = 0;
    try {
      const readme = await ghFetch(`/repos/${owner}/${repo}/readme`);
      if (readme.content) {
        const raw = readme.encoding === "base64" ? Buffer.from(readme.content.replace(/\n/g, ""), "base64").toString("utf-8") : readme.content;
        readmeSnippet = raw.slice(0, 4e3);
        todoCount = (raw.match(/TODO|FIXME/g) ?? []).length;
      }
    } catch {
    }
    const lastCommitDate = commits?.[0]?.commit?.committer?.date;
    return {
      fullName,
      primaryLang: repoInfo.language ?? null,
      langRatio,
      lastCommitAt: lastCommitDate ? new Date(lastCommitDate) : repoInfo.pushed_at ? new Date(repoInfo.pushed_at) : null,
      todoCount,
      licenseType: repoInfo.license?.spdx_id ?? null,
      issueCount: repoInfo.open_issues_count ?? (Array.isArray(issues) ? issues.length : 0),
      readmeSnippet,
      ogImage: `https://opengraph.githubassets.com/1/${owner}/${repo}`
    };
  } catch {
    return null;
  }
}
var SECRET_PATTERNS = [
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,}\b/g,
  /\bsk-[A-Za-z0-9\-_]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z\-_]{30,}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
  /\beyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\b/g,
  /\b[A-Za-z0-9_\-]{32,}\b(?=[^\n]*?(?:api[_-]?key|secret|token|password|passwd|pwd)\s*[:=])/gi,
  /((?:api[_-]?key|secret|token|password|passwd|pwd)\s*[:=]\s*)[^\s"']+/gi
];

// server/routers.ts
function roleOf(user) {
  return effectiveRole(user);
}
function isPrivileged(role) {
  return role === "admin" || role === "tester";
}
async function assertFeature(key, role) {
  const access = await canAccessFeature(key, role);
  if (!access.allowed) {
    throw new TRPCError3({
      code: "FORBIDDEN",
      message: `FEATURE_SEALED:${key}:${access.current}:${access.threshold}`
    });
  }
  return access;
}
var TRANSFER_CHECKLIST = [
  "\u2460 \uC2DC\uD06C\uB9BF \uD0A4 \uC81C\uAC70",
  "\u2461 .env.example \uD3EC\uD568",
  "\u2462 \uB77C\uC774\uC120\uC2A4 \uD655\uC778",
  "\u2463 GitHub Ownership Transfer \uC2E4\uD589"
].join("\n");
var QUICK_PHRASES = [
  "\uC544\uC9C1 \uBD84\uC591 \uC911\uC778\uAC00\uC694?",
  "\uD639\uC2DC .env.example \uC8FC\uC2DC\uB098\uC694?",
  "\uB85C\uCEEC \uC2E4\uD589 \uC2DC \uC5D0\uB7EC \uC788\uB098\uC694?",
  "\uAE43\uB2F9\uC774\uC138\uC694?"
];
function projectView(p) {
  let langRatio = {};
  let tags = [];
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
    createdAt: p.createdAt
  };
}
var appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => {
      if (!opts.ctx.user) return null;
      return { ...opts.ctx.user, appRole: roleOf(opts.ctx.user) };
    }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true };
    })
  }),
  features: router({
    list: publicProcedure.query(async ({ ctx }) => {
      await seedFeatureFlags();
      const role = roleOf(ctx.user);
      const flags = await listFeatureFlags();
      const current = await getCachedUserCount();
      return flags.map((f) => {
        const privileged = isPrivileged(role);
        const allowed = privileged || f.manualOverride === "open" || f.manualOverride !== "sealed" && current >= f.unlockThreshold;
        return {
          key: f.key,
          displayName: f.displayName,
          unlockThreshold: f.unlockThreshold,
          manualOverride: f.manualOverride,
          teaserCopy: f.teaserCopy,
          allowed,
          current,
          isTester: privileged
        };
      });
    }),
    setOverride: protectedProcedure.input(
      z2.object({
        key: z2.string(),
        manualOverride: z2.enum(["auto", "open", "sealed"])
      })
    ).mutation(async ({ ctx, input }) => {
      if (roleOf(ctx.user) !== "admin") throw new TRPCError3({ code: "FORBIDDEN", message: "\uAD00\uB9AC\uC790\uB9CC \uC81C\uC5B4\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4" });
      await updateFeatureFlag(input.key, { manualOverride: input.manualOverride });
      return { success: true };
    }),
    setThreshold: protectedProcedure.input(z2.object({ key: z2.string(), unlockThreshold: z2.number().int().min(0) })).mutation(async ({ ctx, input }) => {
      if (roleOf(ctx.user) !== "admin") throw new TRPCError3({ code: "FORBIDDEN", message: "\uAD00\uB9AC\uC790\uB9CC \uC81C\uC5B4\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4" });
      await updateFeatureFlag(input.key, { unlockThreshold: input.unlockThreshold });
      return { success: true };
    })
  }),
  projects: router({
    list: publicProcedure.input(
      z2.object({
        stack: z2.string().optional(),
        tradeType: z2.string().optional(),
        tag: z2.string().optional()
      })
    ).query(async ({ ctx, input }) => {
      const role = roleOf(ctx.user);
      const isTest = isPrivileged(role);
      const rows = await listProjects({ isTest, stack: input.stack, tradeType: input.tradeType, tag: input.tag });
      const starred = ctx.user ? await listStarredProjectIds(ctx.user.id) : [];
      return await Promise.all(
        rows.map(async (p) => ({
          ...projectView(p),
          starCount: await countStars(p.id),
          starred: starred.includes(p.id)
        }))
      );
    }),
    get: publicProcedure.input(z2.object({ id: z2.number() })).query(async ({ ctx, input }) => {
      const p = await getProject(input.id);
      if (!p) throw new TRPCError3({ code: "NOT_FOUND", message: "\uB9E4\uBB3C\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4" });
      const role = roleOf(ctx.user);
      if (p.isTest && !isPrivileged(role)) throw new TRPCError3({ code: "NOT_FOUND", message: "\uB9E4\uBB3C\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4" });
      const starredIds = ctx.user ? await listStarredProjectIds(ctx.user.id) : [];
      const owner = await getUserById(p.ownerId);
      return {
        ...projectView(p),
        starCount: await countStars(p.id),
        starred: starredIds.includes(p.id),
        ownerCommitTemp: owner?.commitTemp ?? p.commitTemp
      };
    }),
    create: protectedProcedure.input(
      z2.object({
        title: z2.string().min(1),
        repoUrl: z2.string().url(),
        description: z2.string().optional(),
        tradeType: z2.enum(["sale", "exchange", "free"]),
        price: z2.number().int().min(0).default(0),
        exchangeCondition: z2.string().optional(),
        defects: z2.string().optional(),
        includesDomain: z2.boolean().default(false),
        includesDesign: z2.boolean().default(false),
        includesUsers: z2.boolean().default(false),
        manual: z2.object({
          primaryLang: z2.string().optional(),
          lastCommitAt: z2.string().optional(),
          todoCount: z2.number().int().optional(),
          licenseType: z2.string().optional(),
          issueCount: z2.number().int().optional()
        }).optional()
      })
    ).mutation(async ({ ctx, input }) => {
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
        ogImage: null
      };
      const langRatioJson = JSON.stringify(health.langRatio ?? {});
      let temp = 36.5;
      if (health.readmeSnippet && health.readmeSnippet.length > 200) temp += 1.2;
      if (health.lastCommitAt) {
        const days = (Date.now() - +new Date(health.lastCommitAt)) / 864e5;
        if (days <= 30) temp += 1.5;
        else if (days <= 365) temp += 0.5;
        else temp -= 1;
      }
      if (health.todoCount > 20) temp -= 0.8;
      temp = Math.max(30, Math.min(60, temp));
      const tags = [];
      if (health.lastCommitAt && Date.now() - +new Date(health.lastCommitAt) > 365 * 864e5) tags.push("\uC2EC\uD3D0\uC18C\uC0DD \uD544\uC694");
      else tags.push("\uC644\uC8FC \uAC00\uB2A5");
      if (input.tradeType === "free") tags.push("\uBB34\uB8CC\uB098\uB214");
      const role = roleOf(ctx.user);
      const id = await createProject({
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
        isTest: isPrivileged(role)
      });
      return { id, parsed: parsed !== null };
    }),
    toggleStar: protectedProcedure.input(z2.object({ projectId: z2.number() })).mutation(async ({ ctx, input }) => {
      await assertFeature("marketplace", roleOf(ctx.user));
      const starred = await toggleStar(ctx.user.id, input.projectId);
      return { starred, starCount: await countStars(input.projectId) };
    }),
    mine: protectedProcedure.query(async ({ ctx }) => {
      const role = roleOf(ctx.user);
      const all = await listProjects({ isTest: isPrivileged(role) });
      return all.filter((p) => p.ownerId === ctx.user.id).map(projectView);
    }),
    starred: protectedProcedure.query(async ({ ctx }) => {
      const role = roleOf(ctx.user);
      const ids = await listStarredProjectIds(ctx.user.id);
      const all = await listProjects({ isTest: isPrivileged(role) });
      return all.filter((p) => ids.includes(p.id)).map(projectView);
    })
  }),
  chat: router({
    quickPhrases: publicProcedure.query(() => QUICK_PHRASES),
    openRoom: protectedProcedure.input(z2.object({ projectId: z2.number() })).mutation(async ({ ctx, input }) => {
      const role = roleOf(ctx.user);
      await assertFeature("gitdang_chat", role);
      const project = await getProject(input.projectId);
      if (!project) throw new TRPCError3({ code: "NOT_FOUND", message: "\uB9E4\uBB3C\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4" });
      if (project.ownerId === ctx.user.id) throw new TRPCError3({ code: "BAD_REQUEST", message: "\uBCF8\uC778 \uB9E4\uBB3C\uC5D0\uB294 \uAE43\uB2F9\uCC57\uC744 \uC5F4 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4" });
      const room = await createOrGetRoom({
        projectId: input.projectId,
        buyerId: ctx.user.id,
        sellerId: project.ownerId,
        isTest: isPrivileged(role)
      });
      return { roomId: room.id };
    }),
    list: protectedProcedure.query(async ({ ctx }) => {
      const role = roleOf(ctx.user);
      await assertFeature("gitdang_chat", role);
      const rooms = await listRoomsForUser(ctx.user.id, isPrivileged(role));
      return await Promise.all(
        rooms.map(async (r) => {
          const project = await getProject(r.projectId);
          const msgs = await listMessages(r.id);
          const last = msgs[msgs.length - 1];
          return {
            id: r.id,
            projectId: r.projectId,
            projectTitle: project?.title ?? "\uB808\uD3EC",
            projectStatus: project?.status ?? "available",
            status: r.status,
            otherId: r.buyerId === ctx.user.id ? r.sellerId : r.buyerId,
            lastMessage: last ? last.type === "system" ? "\uC2DC\uC2A4\uD15C \uBA54\uC2DC\uC9C0" : last.body ?? "" : "",
            updatedAt: r.updatedAt
          };
        })
      );
    }),
    getRoom: protectedProcedure.input(z2.object({ roomId: z2.number() })).query(async ({ ctx, input }) => {
      const role = roleOf(ctx.user);
      await assertFeature("gitdang_chat", role);
      const room = await getRoom(input.roomId);
      if (!room) throw new TRPCError3({ code: "NOT_FOUND", message: "\uB300\uD654\uBC29\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4" });
      if (room.buyerId !== ctx.user.id && room.sellerId !== ctx.user.id) {
        throw new TRPCError3({ code: "FORBIDDEN", message: "\uCC38\uC5EC\uD558\uC9C0 \uC54A\uC740 \uB300\uD654\uBC29\uC785\uB2C8\uB2E4" });
      }
      const project = await getProject(room.projectId);
      const msgs = await listMessages(room.id);
      return {
        room: { id: room.id, projectId: room.projectId, buyerId: room.buyerId, sellerId: room.sellerId, status: room.status },
        project: project ? projectView(project) : null,
        messages: msgs.map((m) => ({
          id: m.id,
          senderId: m.senderId,
          type: m.type,
          body: m.body,
          prTask: m.prTask,
          prDiscount: m.prDiscount,
          prLink: m.prLink,
          prStatus: m.prStatus,
          amount: m.amount,
          createdAt: m.createdAt
        }))
      };
    }),
    send: protectedProcedure.input(z2.object({ roomId: z2.number(), body: z2.string().min(1).max(2e3) })).mutation(async ({ ctx, input }) => {
      const role = roleOf(ctx.user);
      await assertFeature("gitdang_chat", role);
      const room = await getRoom(input.roomId);
      if (!room) throw new TRPCError3({ code: "NOT_FOUND", message: "\uB300\uD654\uBC29\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4" });
      if (room.buyerId !== ctx.user.id && room.sellerId !== ctx.user.id) {
        throw new TRPCError3({ code: "FORBIDDEN", message: "\uCC38\uC5EC\uD558\uC9C0 \uC54A\uC740 \uB300\uD654\uBC29\uC785\uB2C8\uB2E4" });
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
      const id = await addMessage({ roomId: room.id, senderId: ctx.user.id, type: "text", body });
      return { id, redacted, body };
    }),
    sendPrNego: protectedProcedure.input(
      z2.object({
        roomId: z2.number(),
        task: z2.string().min(1),
        discount: z2.number().int().min(0),
        prLink: z2.string().url()
      })
    ).mutation(async ({ ctx, input }) => {
      const role = roleOf(ctx.user);
      await assertFeature("gitdang_chat", role);
      const room = await getRoom(input.roomId);
      if (!room) throw new TRPCError3({ code: "NOT_FOUND", message: "\uB300\uD654\uBC29\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4" });
      if (room.buyerId !== ctx.user.id) throw new TRPCError3({ code: "FORBIDDEN", message: "\uAD6C\uB9E4\uC790\uB9CC PR \uB124\uACE0\uB97C \uC81C\uC548\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4" });
      const id = await addMessage({
        roomId: room.id,
        senderId: ctx.user.id,
        type: "pr_nego",
        body: input.task,
        prTask: input.task,
        prDiscount: input.discount,
        prLink: input.prLink
      });
      return { id };
    }),
    respondPrNego: protectedProcedure.input(z2.object({ roomId: z2.number(), messageId: z2.number(), accept: z2.boolean() })).mutation(async ({ ctx, input }) => {
      const role = roleOf(ctx.user);
      await assertFeature("gitdang_chat", role);
      const room = await getRoom(input.roomId);
      if (!room) throw new TRPCError3({ code: "NOT_FOUND", message: "\uB300\uD654\uBC29\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4" });
      if (room.sellerId !== ctx.user.id) throw new TRPCError3({ code: "FORBIDDEN", message: "\uD310\uB9E4\uC790\uB9CC \uC751\uB2F5\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4" });
      await updatePrStatus(input.messageId, input.accept ? "accepted" : "rejected");
      if (input.accept) {
        await updateProjectStatus(room.projectId, "reserved");
        await updateRoomStatus(room.id, "reserved");
        await addMessage({
          roomId: room.id,
          senderId: null,
          type: "system",
          body: `\uC774\uAD00(Transfer) \uC57D\uC18D\uC774 \uD655\uC815\uB418\uC5C8\uC2B5\uB2C8\uB2E4.
${TRANSFER_CHECKLIST}`
        });
      }
      return { success: true };
    }),
    pay: protectedProcedure.input(z2.object({ roomId: z2.number(), amount: z2.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const role = roleOf(ctx.user);
      await assertFeature("octocoin_trade", role);
      await assertFeature("gitdang_chat", role);
      const room = await getRoom(input.roomId);
      if (!room) throw new TRPCError3({ code: "NOT_FOUND", message: "\uB300\uD654\uBC29\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4" });
      if (room.buyerId !== ctx.user.id) throw new TRPCError3({ code: "FORBIDDEN", message: "\uAD6C\uB9E4\uC790\uB9CC \uACB0\uC81C\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4" });
      const me = await getUserById(ctx.user.id);
      if (!me || me.octocoinBalance < input.amount) {
        throw new TRPCError3({ code: "BAD_REQUEST", message: "\uC625\uD1A0\uCF54\uC778 \uC794\uC561\uC774 \uBD80\uC871\uD569\uB2C8\uB2E4. \uBA3C\uC800 \uCDA9\uC804\uD558\uC138\uC694" });
      }
      const isTest = isPrivileged(role);
      const tradeId = await createTrade({
        projectId: room.projectId,
        roomId: room.id,
        buyerId: room.buyerId,
        sellerId: room.sellerId,
        amount: input.amount,
        isTest
      });
      const held = await payWithHold({ tradeId, buyerId: room.buyerId, amount: input.amount, isTest });
      if (!held) throw new TRPCError3({ code: "CONFLICT", message: "\uC774\uBBF8 \uCC98\uB9AC\uB41C \uACB0\uC81C\uC785\uB2C8\uB2E4" });
      await updateProjectStatus(room.projectId, "reserved");
      await updateRoomStatus(room.id, "reserved");
      await addMessage({
        roomId: room.id,
        senderId: null,
        type: "payment",
        body: `\uC625\uD1A0\uCF54\uC778 ${input.amount}\uAC1C \uACB0\uC81C\uAC00 \uC5D0\uC2A4\uD06C\uB85C(HOLD)\uB85C \uC608\uCE58\uB418\uC5C8\uC2B5\uB2C8\uB2E4. \uC774\uAD00 \uC644\uB8CC \uC2DC \uD310\uB9E4\uC790\uC5D0\uAC8C \uC815\uC0B0\uB429\uB2C8\uB2E4.`,
        amount: input.amount
      });
      await addMessage({
        roomId: room.id,
        senderId: null,
        type: "system",
        body: `\uC774\uAD00 \uCCB4\uD06C\uB9AC\uC2A4\uD2B8
${TRANSFER_CHECKLIST}`
      });
      return { tradeId };
    }),
    confirmReceipt: protectedProcedure.input(z2.object({ roomId: z2.number() })).mutation(async ({ ctx, input }) => {
      const role = roleOf(ctx.user);
      await assertFeature("octocoin_trade", role);
      const room = await getRoom(input.roomId);
      if (!room) throw new TRPCError3({ code: "NOT_FOUND", message: "\uB300\uD654\uBC29\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4" });
      if (room.buyerId !== ctx.user.id) throw new TRPCError3({ code: "FORBIDDEN", message: "\uAD6C\uB9E4\uC790\uB9CC \uC218\uB839 \uD655\uC778\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4" });
      const isTest = isPrivileged(role);
      const seller = await getUserById(room.sellerId);
      const hold = await findHoldTrade(room.id, room.buyerId);
      if (!hold) throw new TRPCError3({ code: "BAD_REQUEST", message: "\uBCF4\uB958 \uC911\uC778 \uC625\uD1A0\uCF54\uC778 \uACB0\uC81C\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4. \uBA3C\uC800 \uACB0\uC81C\uD558\uC138\uC694" });
      const done = await settleTrade({
        tradeId: hold.id,
        sellerId: room.sellerId,
        buyerId: room.buyerId,
        amount: hold.amount,
        isTest,
        hasPayoutAccount: Boolean(seller?.payoutAccount)
      });
      if (!done) throw new TRPCError3({ code: "CONFLICT", message: "\uC774\uBBF8 \uC815\uC0B0\uB41C \uAC70\uB798\uC785\uB2C8\uB2E4" });
      const amount = hold.amount;
      await updateProjectStatus(room.projectId, "transferred");
      await updateRoomStatus(room.id, "completed");
      await addMessage({
        roomId: room.id,
        senderId: null,
        type: "payment",
        body: `\uC218\uB839\uC774 \uD655\uC778\uB418\uC5B4 \uC625\uD1A0\uCF54\uC778 ${amount}\uAC1C\uAC00 \uD310\uB9E4\uC790\uC5D0\uAC8C \uC9C0\uAE09(SETTLED)\uB418\uACE0 \uC989\uC2DC \uC790\uB3D9 \uD604\uAE08\uD654\uAC00 \uC2DC\uC791\uB418\uC5C8\uC2B5\uB2C8\uB2E4.`,
        amount
      });
      return { success: true, amount };
    })
  }),
  wallet: router({
    me: protectedProcedure.query(async ({ ctx }) => {
      const role = roleOf(ctx.user);
      const fresh = await getUserById(ctx.user.id);
      const ledger = await listLedger(ctx.user.id, isPrivileged(role));
      return {
        balance: fresh?.octocoinBalance ?? 0,
        adoptionTickets: fresh?.adoptionTickets ?? 0,
        commitTemp: fresh?.commitTemp ?? 365,
        payoutBank: fresh?.payoutBank ?? null,
        payoutAccount: fresh?.payoutAccount ?? null,
        payoutHolder: fresh?.payoutHolder ?? null,
        githubUsername: fresh?.githubUsername ?? null,
        ledger
      };
    }),
    charge: protectedProcedure.input(z2.object({ amount: z2.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const role = roleOf(ctx.user);
      await assertFeature("octocoin_trade", role);
      await chargeOctocoin(ctx.user.id, input.amount, isPrivileged(role));
      const fresh = await getUserById(ctx.user.id);
      return { balance: fresh?.octocoinBalance ?? 0 };
    }),
    setPayoutAccount: protectedProcedure.input(
      z2.object({
        bank: z2.string().min(1),
        account: z2.string().min(1),
        holder: z2.string().min(1)
      })
    ).mutation(async ({ ctx, input }) => {
      await updateUserWallet(ctx.user.id, {
        payoutBank: input.bank,
        payoutAccount: input.account,
        payoutHolder: input.holder
      });
      return { success: true };
    }),
    setGithubUsername: protectedProcedure.input(z2.object({ username: z2.string().min(1) })).mutation(async ({ ctx, input }) => {
      await updateUserWallet(ctx.user.id, { githubUsername: input.username });
      return { success: true };
    })
  }),
  drop: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const role = roleOf(ctx.user);
      await assertFeature("repo_drop", role);
      const isTest = isPrivileged(role);
      const mine = (await listProjects({ isTest })).filter((p) => p.ownerId === ctx.user.id && p.status !== "donated");
      const donated = await listDonatedProjects(isTest);
      return { mine: mine.map(projectView), donated: donated.map(projectView) };
    }),
    donate: protectedProcedure.input(z2.object({ projectId: z2.number() })).mutation(async ({ ctx, input }) => {
      const role = roleOf(ctx.user);
      await assertFeature("repo_drop", role);
      const ok = await donateProject({ userId: ctx.user.id, projectId: input.projectId, isTest: isPrivileged(role) });
      if (!ok) throw new TRPCError3({ code: "BAD_REQUEST", message: "\uAE30\uBD80\uD560 \uC218 \uC5C6\uB294 \uB808\uD3EC\uC785\uB2C8\uB2E4 (\uBCF8\uC778 \uB808\uD3EC\uB9CC \uAC00\uB2A5)" });
      const fresh = await getUserById(ctx.user.id);
      return { success: true, tickets: fresh?.adoptionTickets ?? 0 };
    }),
    claim: protectedProcedure.input(z2.object({ projectId: z2.number(), useTicket: z2.boolean() })).mutation(async ({ ctx, input }) => {
      const role = roleOf(ctx.user);
      await assertFeature("repo_drop", role);
      const result = await claimDonatedProject({
        userId: ctx.user.id,
        projectId: input.projectId,
        useTicket: input.useTicket,
        isTest: isPrivileged(role)
      });
      if (!result.ok) throw new TRPCError3({ code: "BAD_REQUEST", message: result.message });
      return result;
    })
  }),
  randomBox: router({
    draw: protectedProcedure.input(z2.object({ useTicket: z2.boolean() })).mutation(async ({ ctx, input }) => {
      const role = roleOf(ctx.user);
      await assertFeature("random_box", role);
      const isTest = isPrivileged(role);
      const me = await getUserById(ctx.user.id);
      if (!me) throw new TRPCError3({ code: "UNAUTHORIZED", message: "\uB85C\uADF8\uC778\uC774 \uD544\uC694\uD569\uB2C8\uB2E4" });
      const COST = 100;
      if (input.useTicket) {
        if (me.adoptionTickets < 1) throw new TRPCError3({ code: "BAD_REQUEST", message: "\uC785\uC591\uAD8C\uC774 \uBD80\uC871\uD569\uB2C8\uB2E4" });
        await updateUserWallet(ctx.user.id, { adoptionTickets: me.adoptionTickets - 1 });
      } else {
        if (me.octocoinBalance < COST) throw new TRPCError3({ code: "BAD_REQUEST", message: `\uC625\uD1A0\uCF54\uC778 ${COST}\uAC1C\uAC00 \uD544\uC694\uD569\uB2C8\uB2E4` });
        await chargeOctocoin(ctx.user.id, -COST, isTest).catch(() => void 0);
        await updateUserWallet(ctx.user.id, { octocoinBalance: me.octocoinBalance - COST });
      }
      const picked = await randomAvailableProject(isTest);
      if (!picked) throw new TRPCError3({ code: "NOT_FOUND", message: "\uB79C\uB364\uBC15\uC2A4\uC5D0 \uB123\uC744 \uB808\uD3EC\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4" });
      const dbInst = await getDb();
      void dbInst;
      return { project: projectView(picked), cost: input.useTicket ? "\uC785\uC591\uAD8C 1\uC7A5" : `${COST} \uC625\uD1A0\uCF54\uC778` };
    }),
    claim: protectedProcedure.input(z2.object({ projectId: z2.number() })).mutation(async ({ ctx, input }) => {
      const role = roleOf(ctx.user);
      await assertFeature("random_box", role);
      const p = await getProject(input.projectId);
      if (!p) throw new TRPCError3({ code: "NOT_FOUND", message: "\uB808\uD3EC\uB97C \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4" });
      await updateProjectStatus(input.projectId, "reserved");
      return { success: true };
    })
  }),
  admin: router({
    flags: protectedProcedure.query(async ({ ctx }) => {
      if (roleOf(ctx.user) !== "admin") throw new TRPCError3({ code: "FORBIDDEN", message: "\uAD00\uB9AC\uC790\uB9CC \uC811\uADFC\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4" });
      await seedFeatureFlags();
      const current = await getCachedUserCount();
      const flags = await listFeatureFlags();
      return { current, flags };
    }),
    stats: protectedProcedure.query(async ({ ctx }) => {
      if (roleOf(ctx.user) !== "admin") throw new TRPCError3({ code: "FORBIDDEN", message: "\uAD00\uB9AC\uC790\uB9CC \uC811\uADFC\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4" });
      const role = roleOf(ctx.user);
      return {
        users: await getCachedUserCount(),
        projects: await countProjects(isPrivileged(role))
      };
    })
  })
});

// server/_core/context.ts
async function createContext(opts) {
  let user = null;
  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch (error) {
    user = null;
  }
  return {
    req: opts.req,
    res: opts.res,
    user
  };
}

// server/_core/app.ts
function createApp() {
  const app = express();
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  registerOAuthRoutes(app);
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext
    })
  );
  return app;
}

// server/_core/vercelEntry.ts
var vercelEntry_default = createApp();
export {
  vercelEntry_default as default
};
