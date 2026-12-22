import fs from "node:fs/promises";
import path from "node:path";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { getNeonDb, isNeonConfigured } from "./index";
import { agents, officeMemos, videoProjects } from "./schema";
import { DEFAULT_AGENTS } from "./seed";
import type {
  AgentAccessory,
  AgentActivity,
  AgentGender,
  AgentHairStyle,
  AgentRecord,
  AgentStatus,
  GeminiAnalysisPayload,
  OfficeMemoRecord,
  ProjectStatus,
  VideoProjectRecord,
} from "@/types/agency";

interface LocalStoreData {
  agents: AgentRecord[];
  projects: VideoProjectRecord[];
  memos: OfficeMemoRecord[];
}

let writeLock: Promise<void> = Promise.resolve();

function withLocalLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeLock.then(fn, fn);
  writeLock = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function getLocalDbFilePath(): string {
  if (process.env.VERCEL) {
    return path.join("/tmp", ".local-agency-db.json");
  }
  return path.join(process.cwd(), ".local-agency-db.json");
}

async function readLocalStore(): Promise<LocalStoreData> {
  const filePath = getLocalDbFilePath();
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
    const existingAgents = Array.isArray(parsed.agents) ? parsed.agents : [];
    const byId = new Map(existingAgents.map((a) => [a.id, a]));
    const mergedAgents: AgentRecord[] = DEFAULT_AGENTS.map((def) => {
      const prev = byId.get(def.id);
      if (!prev) return { ...def };
      return {
        ...def,
        ...prev,
        division: def.division,
        floor: def.floor,
        room: def.room,
        activity: prev.activity ?? def.activity,
        currentTask: prev.currentTask ?? def.currentTask,
        gender: prev.gender ?? def.gender,
        hairStyle: prev.hairStyle ?? def.hairStyle,
        hasGlasses: typeof prev.hasGlasses === "boolean" ? prev.hasGlasses : def.hasGlasses,
        hasIdCard: typeof prev.hasIdCard === "boolean" ? prev.hasIdCard : def.hasIdCard,
        accessory: prev.accessory ?? def.accessory,
        shirtColor: prev.shirtColor ?? def.shirtColor,
      };
    });
    return {
      agents: mergedAgents,
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      memos: Array.isArray(parsed.memos) ? parsed.memos : [],
    };
  } catch {
    const initial: LocalStoreData = {
      agents: structuredClone(DEFAULT_AGENTS),
      projects: [],
      memos: [],
    };
    await writeLocalStore(initial);
    return initial;
  }
}

async function writeLocalStore(data: LocalStoreData): Promise<void> {
  const filePath = getLocalDbFilePath();
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf8");
}

function formatMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}${m}`;
}

function nextSequentialCode(prefix: string, existingIds: string[]): string {
  const ym = formatMonthKey();
  const base = `${prefix}-${ym}-`;
  let maxSeq = 0;
  for (const id of existingIds) {
    if (id.startsWith(base)) {
      const suffix = Number.parseInt(id.slice(base.length), 10);
      if (!Number.isNaN(suffix) && suffix > maxSeq) {
        maxSeq = suffix;
      }
    }
  }
  return `${base}${String(maxSeq + 1).padStart(3, "0")}`;
}

function serializeProject(row: typeof videoProjects.$inferSelect): VideoProjectRecord {
  return {
    id: row.id,
    title: row.title,
    rawVideoUrl: row.rawVideoUrl,
    editedVideoUrl: row.editedVideoUrl ?? null,
    geminiAnalysis: row.geminiAnalysis ?? null,
    caption: row.caption ?? "",
    hashtags: row.hashtags ?? "",
    status: row.status,
    revisionNotes: row.revisionNotes ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeMemo(row: typeof officeMemos.$inferSelect): OfficeMemoRecord {
  return {
    id: row.id,
    projectId: row.projectId,
    fromAgent: row.fromAgent,
    toAgent: row.toAgent,
    message: row.message,
    createdAt: row.createdAt.toISOString(),
  };
}

export function getStorageMode(): "neon" | "local-dev" {
  return isNeonConfigured() ? "neon" : "local-dev";
}

let neonAgentsSeedVerifiedAt = 0;
let neonAgentsSeedPromise: Promise<void> | null = null;
const NEON_SEED_TTL_MS = 5 * 60 * 1000;

async function ensureSeededOnce(): Promise<void> {
  const db = getNeonDb();
  if (!db) return;
  if (Date.now() - neonAgentsSeedVerifiedAt < NEON_SEED_TTL_MS) {
    return;
  }
  if (!neonAgentsSeedPromise) {
    neonAgentsSeedPromise = (async () => {
      try {
        const existing = await db.select().from(agents);
        const existingMap = new Map(existing.map((a) => [a.id, a]));
        const missing = DEFAULT_AGENTS.filter((def) => !existingMap.has(def.id));

        if (missing.length > 0) {
          await db
            .insert(agents)
            .values(missing)
            .onConflictDoNothing({ target: agents.id });
        }

        // Upgrade default appearance/room/division/SOP systemPrompt without touching user-edited name
        const upgradePromises = [];
        for (const def of DEFAULT_AGENTS) {
          const cur = existingMap.get(def.id);
          if (!cur) continue;
          const needsUpgrade =
            cur.floor !== def.floor ||
            cur.room !== def.room ||
            cur.division !== def.division ||
            cur.systemPrompt !== def.systemPrompt ||
            cur.shirtColor === "#334155";
          if (needsUpgrade) {
            upgradePromises.push(
              db
                .update(agents)
                .set({
                  floor: def.floor,
                  room: def.room,
                  division: def.division,
                  systemPrompt: def.systemPrompt,
                  role: def.id === "tiktok-publisher" ? cur.role : def.role,
                  ...(cur.shirtColor === "#334155"
                    ? {
                        gender: def.gender,
                        hairStyle: def.hairStyle,
                        hasGlasses: def.hasGlasses,
                        hasIdCard: def.hasIdCard,
                        accessory: def.accessory,
                        shirtColor: def.shirtColor,
                      }
                    : {}),
                })
                .where(eq(agents.id, def.id))
            );
          }
        }
        if (upgradePromises.length > 0) {
          await Promise.all(upgradePromises);
        }
        neonAgentsSeedVerifiedAt = Date.now();
      } finally {
        neonAgentsSeedPromise = null;
      }
    })();
  }
  await neonAgentsSeedPromise;
}

export async function ensureAgentsSeeded(): Promise<AgentRecord[]> {
  const db = getNeonDb();
  if (!db) {
    return withLocalLock(async () => {
      const store = await readLocalStore();
      await writeLocalStore(store);
      return store.agents;
    });
  }

  await ensureSeededOnce();
  return db.select().from(agents);
}

export async function listAgents(): Promise<AgentRecord[]> {
  const rows = await ensureAgentsSeeded();
  const order = new Map(DEFAULT_AGENTS.map((a, idx) => [a.id, idx]));
  return [...rows].sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
}

export async function updateAgentState(
  agentId: string,
  patch: Partial<{
    name: string;
    status: AgentStatus;
    activity: AgentActivity;
    currentTask: string;
    role: string;
    gender: AgentGender;
    hairStyle: AgentHairStyle;
    hasGlasses: boolean;
    hasIdCard: boolean;
    accessory: AgentAccessory;
    shirtColor: string;
  }>
): Promise<AgentRecord | null> {
  const db = getNeonDb();
  if (!db) {
    return withLocalLock(async () => {
      const store = await readLocalStore();
      const target = store.agents.find((a) => a.id === agentId);
      if (!target) return null;
      if (patch.name) target.name = patch.name;
      if (patch.status) target.status = patch.status;
      if (patch.activity) target.activity = patch.activity;
      if (patch.currentTask) target.currentTask = patch.currentTask;
      if (patch.role) target.role = patch.role;
      if (patch.gender) target.gender = patch.gender;
      if (patch.hairStyle) target.hairStyle = patch.hairStyle;
      if (typeof patch.hasGlasses === "boolean") target.hasGlasses = patch.hasGlasses;
      if (typeof patch.hasIdCard === "boolean") target.hasIdCard = patch.hasIdCard;
      if (patch.accessory) target.accessory = patch.accessory;
      if (patch.shirtColor) target.shirtColor = patch.shirtColor;
      await writeLocalStore(store);
      return target;
    });
  }

  await ensureSeededOnce();
  const updated = await db
    .update(agents)
    .set(patch)
    .where(eq(agents.id, agentId))
    .returning();
  return updated[0] ?? null;
}

export async function updateAgentStatus(
  agentId: string,
  status: AgentStatus,
  roleOverride?: string
): Promise<AgentRecord | null> {
  return updateAgentState(agentId, {
    status,
    ...(roleOverride ? { role: roleOverride } : {}),
  });
}

export async function updateManyAgentsState(
  updates: Array<{
    id: string;
    status: AgentStatus;
    activity: AgentActivity;
    currentTask: string;
    role?: string;
  }>
): Promise<void> {
  if (updates.length === 0) return;

  const db = getNeonDb();
  if (!db) {
    await withLocalLock(async () => {
      const store = await readLocalStore();
      const map = new Map(updates.map((u) => [u.id, u]));
      for (const a of store.agents) {
        const u = map.get(a.id);
        if (!u) continue;
        a.status = u.status;
        a.activity = u.activity;
        a.currentTask = u.currentTask;
        if (u.role) a.role = u.role;
      }
      await writeLocalStore(store);
    });
    return;
  }

  await ensureSeededOnce();
  await Promise.all(
    updates.map((u) =>
      db
        .update(agents)
        .set({
          status: u.status,
          activity: u.activity,
          currentTask: u.currentTask,
          ...(u.role ? { role: u.role } : {}),
        })
        .where(eq(agents.id, u.id))
    )
  );
}

export async function resetAllAgentsToIdle(
  excludeIds: string[] = []
): Promise<AgentRecord[]> {
  const db = getNeonDb();
  const excludeSet = new Set(excludeIds);
  if (!db) {
    return withLocalLock(async () => {
      const store = await readLocalStore();
      const byId = new Map(store.agents.map((a) => [a.id, a]));
      store.agents = DEFAULT_AGENTS.map((def) => {
        const cur = byId.get(def.id);
        if (excludeSet.has(def.id) && cur) {
          return cur;
        }
        return {
          ...def,
          // Preserve Owner's custom character look & name across job resets
          ...(cur
            ? {
                name: cur.name,
                gender: cur.gender,
                hairStyle: cur.hairStyle,
                hasGlasses: cur.hasGlasses,
                hasIdCard: cur.hasIdCard,
                accessory: cur.accessory,
                shirtColor: cur.shirtColor,
              }
            : {}),
        };
      });
      await writeLocalStore(store);
      return store.agents;
    });
  }

  await ensureSeededOnce();
  await Promise.all(
    DEFAULT_AGENTS.filter((def) => !excludeSet.has(def.id)).map((def) =>
      db
        .update(agents)
        .set({
          status: def.status,
          activity: def.activity,
          currentTask: def.currentTask,
          role: def.role,
          division: def.division,
          floor: def.floor,
          room: def.room,
        })
        .where(eq(agents.id, def.id))
    )
  );
  return db.select().from(agents);
}

export interface ListProjectsParams {
  search?: string;
  status?: ProjectStatus | "ALL";
  limit?: number;
  offset?: number;
}

export async function listProjects(
  params: ListProjectsParams = {}
): Promise<{ items: VideoProjectRecord[]; total: number }> {
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
  const offset = Math.max(params.offset ?? 0, 0);
  const search = params.search?.trim() ?? "";
  const status = params.status && params.status !== "ALL" ? params.status : undefined;

  const db = getNeonDb();
  if (!db) {
    const store = await readLocalStore();
    let filtered = [...store.projects];
    if (status) {
      filtered = filtered.filter((p) => p.status === status);
    }
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.id.toLowerCase().includes(q) ||
          p.title.toLowerCase().includes(q) ||
          p.caption.toLowerCase().includes(q)
      );
    }
    filtered.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    return {
      items: filtered.slice(offset, offset + limit),
      total: filtered.length,
    };
  }

  const conditions = [];
  if (status) {
    conditions.push(eq(videoProjects.status, status));
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(
      or(
        ilike(videoProjects.id, pattern),
        ilike(videoProjects.title, pattern),
        ilike(videoProjects.caption, pattern)
      )!
    );
  }
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(videoProjects)
      .where(whereClause)
      .orderBy(desc(videoProjects.updatedAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(videoProjects)
      .where(whereClause),
  ]);

  return {
    items: rows.map(serializeProject),
    total: countRows[0]?.count ?? 0,
  };
}

export async function getProjectById(id: string): Promise<VideoProjectRecord | null> {
  const db = getNeonDb();
  if (!db) {
    const store = await readLocalStore();
    return store.projects.find((p) => p.id === id) ?? null;
  }

  const rows = await db
    .select()
    .from(videoProjects)
    .where(eq(videoProjects.id, id))
    .limit(1);
  return rows[0] ? serializeProject(rows[0]) : null;
}

export async function createProject(input: {
  title: string;
  rawVideoUrl: string;
  geminiAnalysis?: GeminiAnalysisPayload | null;
  status?: ProjectStatus;
}): Promise<VideoProjectRecord> {
  const now = new Date();
  const db = getNeonDb();
  if (!db) {
    return withLocalLock(async () => {
      const store = await readLocalStore();
      const id = nextSequentialCode(
        "VID",
        store.projects.map((p) => p.id)
      );
      const record: VideoProjectRecord = {
        id,
        title: input.title,
        rawVideoUrl: input.rawVideoUrl,
        editedVideoUrl: null,
        geminiAnalysis: input.geminiAnalysis ?? null,
        caption: "",
        hashtags: "",
        status: input.status ?? "ANALYZING",
        revisionNotes: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
      store.projects.unshift(record);
      await writeLocalStore(store);
      return record;
    });
  }

  const latestRow = await db
    .select({ id: videoProjects.id })
    .from(videoProjects)
    .where(ilike(videoProjects.id, `VID-${formatMonthKey(now)}-%`))
    .orderBy(desc(videoProjects.id))
    .limit(1);
  const id = nextSequentialCode(
    "VID",
    latestRow.map((r) => r.id)
  );
  const inserted = await db
    .insert(videoProjects)
    .values({
      id,
      title: input.title,
      rawVideoUrl: input.rawVideoUrl,
      editedVideoUrl: null,
      geminiAnalysis: input.geminiAnalysis ?? null,
      caption: "",
      hashtags: "",
      status: input.status ?? "ANALYZING",
      revisionNotes: null,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  return serializeProject(inserted[0]);
}

export async function updateProject(
  id: string,
  patch: Partial<{
    title: string;
    rawVideoUrl: string;
    editedVideoUrl: string | null;
    geminiAnalysis: GeminiAnalysisPayload | null;
    caption: string;
    hashtags: string;
    status: ProjectStatus;
    revisionNotes: string | null;
  }>
): Promise<VideoProjectRecord | null> {
  const now = new Date();
  const db = getNeonDb();
  if (!db) {
    return withLocalLock(async () => {
      const store = await readLocalStore();
      const idx = store.projects.findIndex((p) => p.id === id);
      if (idx === -1) return null;
      const updated: VideoProjectRecord = {
        ...store.projects[idx],
        ...patch,
        updatedAt: now.toISOString(),
      };
      store.projects[idx] = updated;
      await writeLocalStore(store);
      return updated;
    });
  }

  const rows = await db
    .update(videoProjects)
    .set({
      ...patch,
      updatedAt: now,
    })
    .where(eq(videoProjects.id, id))
    .returning();
  return rows[0] ? serializeProject(rows[0]) : null;
}

export async function deleteProject(id: string): Promise<boolean> {
  const db = getNeonDb();
  if (!db) {
    return withLocalLock(async () => {
      const store = await readLocalStore();
      const before = store.projects.length;
      store.projects = store.projects.filter((p) => p.id !== id);
      store.memos = store.memos.filter((m) => m.projectId !== id);
      if (store.projects.length === before) return false;
      await writeLocalStore(store);
      return true;
    });
  }

  const deleted = await db
    .delete(videoProjects)
    .where(eq(videoProjects.id, id))
    .returning({ id: videoProjects.id });
  return deleted.length > 0;
}

export interface ListMemosParams {
  projectId?: string;
  search?: string;
  limit?: number;
  offset?: number;
}

export async function listMemos(
  params: ListMemosParams = {}
): Promise<{ items: OfficeMemoRecord[]; total: number }> {
  const limit = Math.min(Math.max(params.limit ?? 30, 1), 100);
  const offset = Math.max(params.offset ?? 0, 0);
  const search = params.search?.trim() ?? "";

  const db = getNeonDb();
  if (!db) {
    const store = await readLocalStore();
    let filtered = [...store.memos];
    if (params.projectId) {
      filtered = filtered.filter((m) => m.projectId === params.projectId);
    }
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (m) =>
          m.message.toLowerCase().includes(q) ||
          m.fromAgent.toLowerCase().includes(q) ||
          m.toAgent.toLowerCase().includes(q)
      );
    }
    filtered.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return {
      items: filtered.slice(offset, offset + limit),
      total: filtered.length,
    };
  }

  const conditions = [];
  if (params.projectId) {
    conditions.push(eq(officeMemos.projectId, params.projectId));
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(
      or(
        ilike(officeMemos.message, pattern),
        ilike(officeMemos.fromAgent, pattern),
        ilike(officeMemos.toAgent, pattern)
      )!
    );
  }
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(officeMemos)
      .where(whereClause)
      .orderBy(desc(officeMemos.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(officeMemos)
      .where(whereClause),
  ]);

  return {
    items: rows.map(serializeMemo),
    total: countRows[0]?.count ?? 0,
  };
}

export async function createMemosBatch(
  inputs: Array<{
    projectId: string;
    fromAgent: string;
    toAgent: string;
    message: string;
  }>
): Promise<OfficeMemoRecord[]> {
  if (inputs.length === 0) return [];
  const now = new Date();
  const db = getNeonDb();
  if (!db) {
    return withLocalLock(async () => {
      const store = await readLocalStore();
      const records: OfficeMemoRecord[] = [];
      let existingIds = store.memos.map((m) => m.id);
      for (const item of inputs) {
        const id = nextSequentialCode("MEMO", existingIds);
        existingIds = [id, ...existingIds];
        const rec: OfficeMemoRecord = {
          id,
          projectId: item.projectId,
          fromAgent: item.fromAgent,
          toAgent: item.toAgent,
          message: item.message,
          createdAt: now.toISOString(),
        };
        store.memos.unshift(rec);
        records.push(rec);
      }
      await writeLocalStore(store);
      return records;
    });
  }

  const ym = formatMonthKey(now);
  const latestRows = await db
    .select({ id: officeMemos.id })
    .from(officeMemos)
    .where(ilike(officeMemos.id, `MEMO-${ym}-%`))
    .orderBy(desc(officeMemos.id))
    .limit(1);

  let latestId = latestRows[0]?.id;
  const rows = inputs.map((item, idx) => {
    const nextId = nextSequentialCode("MEMO", latestId ? [latestId] : []);
    latestId = nextId;
    return {
      id: nextId,
      projectId: item.projectId,
      fromAgent: item.fromAgent,
      toAgent: item.toAgent,
      message: item.message,
      createdAt: new Date(now.getTime() + idx),
    };
  });

  const inserted = await db.insert(officeMemos).values(rows).returning();
  return inserted.map(serializeMemo);
}

export async function createMemo(input: {
  projectId: string;
  fromAgent: string;
  toAgent: string;
  message: string;
}): Promise<OfficeMemoRecord> {
  const [created] = await createMemosBatch([input]);
  return created;
}
