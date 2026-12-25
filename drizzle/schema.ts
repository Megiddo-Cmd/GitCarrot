import {
  bigint,
  boolean,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extended with GitBay fields: role (user/tester/admin), commit temperature,
 * octocoin balance, adoption tickets and payout account.
 */
export const users = mysqlTable("users", {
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
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Feature flags with SEALED thresholds.
 * manualOverride: 'auto' | 'open' | 'sealed'
 */
export const featureFlags = mysqlTable("feature_flags", {
  key: varchar("key", { length: 50 }).primaryKey(),
  displayName: varchar("displayName", { length: 100 }).notNull(),
  unlockThreshold: int("unlockThreshold").notNull(),
  manualOverride: varchar("manualOverride", { length: 10 }).default("auto").notNull(),
  teaserCopy: text("teaserCopy"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type FeatureFlag = typeof featureFlags.$inferSelect;

/** Marketplace listings (abandoned / unfinished GitHub repos). */
export const projects = mysqlTable("projects", {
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
  status: mysqlEnum("status", ["available", "reserved", "transferred", "donated"])
    .default("available")
    .notNull(),
  isTest: boolean("isTest").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Project = typeof projects.$inferSelect;

/** Stars (찜하기). */
export const stars = mysqlTable("stars", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  projectId: int("projectId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Star = typeof stars.$inferSelect;

/** 1:1 trade chat rooms (깃당챗). */
export const chatRooms = mysqlTable("chat_rooms", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  buyerId: int("buyerId").notNull(),
  sellerId: int("sellerId").notNull(),
  status: mysqlEnum("status", ["negotiating", "reserved", "completed"])
    .default("negotiating")
    .notNull(),
  isTest: boolean("isTest").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ChatRoom = typeof chatRooms.$inferSelect;

/** Chat messages: text | PR nego card | system | payment notice. */
export const chatMessages = mysqlTable("chat_messages", {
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
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ChatMessage = typeof chatMessages.$inferSelect;

/** Octocoin escrow trades. */
export const trades = mysqlTable("trades", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  roomId: int("roomId"),
  buyerId: int("buyerId").notNull(),
  sellerId: int("sellerId").notNull(),
  amount: int("amount").notNull(),
  status: mysqlEnum("status", ["hold", "settled", "refunded"]).default("hold").notNull(),
  isTest: boolean("isTest").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Trade = typeof trades.$inferSelect;

/**
 * Octocoin ledger (double-entry style, idempotent).
 * type: 'CHARGE' | 'HOLD' | 'RELEASE' | 'RECEIVE' | 'AUTO_CASHOUT' | 'REFUND' | 'SPEND'
 * payoutStatus: 'PENDING' | 'COMPLETED' | 'FAILED'
 */
export const octocoinLedger = mysqlTable("octocoin_ledger", {
  id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  type: varchar("type", { length: 20 }).notNull(),
  /** positive = credit, negative = debit. */
  amount: int("amount").notNull(),
  tradeId: int("tradeId"),
  payoutStatus: varchar("payoutStatus", { length: 20 }),
  idempotencyKey: varchar("idempotencyKey", { length: 100 }).unique().notNull(),
  isTest: boolean("isTest").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type OctocoinLedgerRow = typeof octocoinLedger.$inferSelect;

/** Repo drop-off bin donations (비대칭 교환). */
export const donations = mysqlTable("donations", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  projectId: int("projectId").notNull(),
  ticketIssued: boolean("ticketIssued").default(false).notNull(),
  isTest: boolean("isTest").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Donation = typeof donations.$inferSelect;
