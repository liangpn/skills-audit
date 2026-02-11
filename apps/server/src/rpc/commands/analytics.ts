import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";

import type { Knex } from "knex";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";

import { registerRpc } from "../registry.js";

const ANALYTICS_CODEX_ENABLED_KEY = "analytics_codex_enabled";
const ANALYTICS_CODEX_INTERVAL_SECS_KEY = "analytics_codex_interval_secs";
const ANALYTICS_CODEX_PROJECT_MODE_KEY = "analytics_codex_project_mode";
const ANALYTICS_RETENTION_ENABLED_KEY = "analytics_retention_enabled";
const ANALYTICS_RETENTION_DAYS_KEY = "analytics_retention_days";
const ANALYTICS_CODEX_LAST_SCAN_MS_KEY = "analytics_codex_last_scan_ms";
const ANALYTICS_CODEX_SKILL_KEY_NORMALIZED_V2_KEY = "analytics_codex_skill_key_normalized_v2";

const DEFAULT_ANALYTICS_CODEX_ENABLED = false;
const DEFAULT_ANALYTICS_CODEX_INTERVAL_SECS = 300;
const MIN_ANALYTICS_CODEX_INTERVAL_SECS = 300;
const MAX_ANALYTICS_CODEX_INTERVAL_SECS = 86_400; // 24h
const DEFAULT_ANALYTICS_RETENTION_ENABLED = true;
const DEFAULT_ANALYTICS_RETENTION_DAYS = 30;
const MAX_ANALYTICS_RETENTION_DAYS = 3650;

type CodexAnalyticsConfigDto = {
  enabled: boolean;
  interval_secs: number;
  project_mode: "git_root_or_workdir" | "workdir";
  retention_enabled: boolean;
  retention_days: number;
  last_scan_ms?: number | null;
};

type CodexScanStatsDto = {
  scanned_files: number;
  processed_lines: number;
  new_events: number;
  parse_errors: number;
  matched_use_skill: number;
  skipped_skill_not_found: number;
  missing_skill_dir: number;
  duplicate_events: number;
  retention_deleted: number;
  now_ms: number;
};

type ClearCodexAnalyticsResultDto = {
  deleted_events: number;
  now_ms: number;
};

type CodexSessionDayDto = {
  day: string;
  files: number;
};

type SkillUsageLeaderboardRow = {
  skill_id: string;
  skill_name: string;
  calls: number;
  projects: number;
  tools: number;
  last_ts_ms: number;
  installed?: boolean;
};

type SkillUsageProjectRow = {
  project_path: string;
  calls: number;
  last_ts_ms: number;
};

type SkillUsageEventRow = {
  id: string;
  tool: string;
  skill_key: string;
  managed_skill_id: string | null;
  ts_ms: number;
  workdir: string;
  project_path: string;
  log_path: string;
  log_line: number;
  created_at_ms: number;
};

type CodexScanCursorRow = {
  log_path: string;
  last_line: number;
  updated_at_ms: number;
};

type RolloutLine = {
  timestamp?: string;
  payload?: {
    type?: string;
    name?: string;
    arguments?: string;
  };
};

type ShellCommandArgs = {
  command?: string;
  workdir?: string;
};

function nowMs() {
  return Date.now();
}

function resolveCodexSessionsDir() {
  return path.join(os.homedir(), ".codex", "sessions");
}

function resolveCodexSkillsDir() {
  return path.join(os.homedir(), ".codex", "skills");
}

function parseBool(raw: string | null | undefined) {
  if (raw == null) return null;
  const v = raw.trim().toLowerCase();
  if (["true", "1", "yes", "y"].includes(v)) return true;
  if (["false", "0", "no", "n"].includes(v)) return false;
  return null;
}

function parseIntSafe(raw: string | null | undefined) {
  if (raw == null) return null;
  const v = Number(raw.trim());
  if (!Number.isFinite(v)) return null;
  return Math.trunc(v);
}

function normalizeCodexProjectMode(mode: string | null | undefined): CodexAnalyticsConfigDto["project_mode"] {
  const v = (mode ?? "").trim().toLowerCase();
  if (v === "workdir") return "workdir";
  return "git_root_or_workdir";
}

function clampInt(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.trunc(v)));
}

async function getSetting(db: Knex, key: string): Promise<string | null> {
  const row = (await db("settings")
    .where({ key })
    .first("key", "value")) as { key: string; value: string } | undefined;
  return row?.value ?? null;
}

async function setSetting(db: Knex, key: string, value: string): Promise<void> {
  const updated = await db("settings").where({ key }).update({ value });
  if (updated === 0) {
    await db("settings").insert({ key, value });
  }
}

async function ensureCodexSkillKeysNormalizedV2(db: Knex) {
  const raw = await getSetting(db, ANALYTICS_CODEX_SKILL_KEY_NORMALIZED_V2_KEY);
  if (parseBool(raw)) return;

  type Row = { skill_key: string };
  const rows = (await db("skill_usage_events")
    .distinct("skill_key")
    .where({ tool: "codex" })
    .andWhere((qb) => {
      qb.where("skill_key", "like", "superpowers:%").orWhere("skill_key", "like", "skills/%");
    })) as unknown as Row[];

  let updated = 0;
  for (const row of rows) {
    const oldKey = String(row.skill_key ?? "");
    const canonical = canonicalizeCodexSkillKey("", oldKey);
    if (!canonical || canonical === oldKey) continue;
    const count = await db("skill_usage_events").where({ tool: "codex", skill_key: oldKey }).update({ skill_key: canonical });
    updated += Number(count) || 0;
  }

  await setSetting(db, ANALYTICS_CODEX_SKILL_KEY_NORMALIZED_V2_KEY, "true");
  return updated;
}

async function getCodexAnalyticsConfig(db: Knex): Promise<CodexAnalyticsConfigDto> {
  const enabledRaw = await getSetting(db, ANALYTICS_CODEX_ENABLED_KEY);
  const intervalRaw = await getSetting(db, ANALYTICS_CODEX_INTERVAL_SECS_KEY);
  const projectModeRaw = await getSetting(db, ANALYTICS_CODEX_PROJECT_MODE_KEY);
  const retentionEnabledRaw = await getSetting(db, ANALYTICS_RETENTION_ENABLED_KEY);
  const retentionDaysRaw = await getSetting(db, ANALYTICS_RETENTION_DAYS_KEY);
  const lastScanRaw = await getSetting(db, ANALYTICS_CODEX_LAST_SCAN_MS_KEY);

  const enabled = parseBool(enabledRaw) ?? DEFAULT_ANALYTICS_CODEX_ENABLED;
  const interval_secs = clampInt(
    parseIntSafe(intervalRaw) ?? DEFAULT_ANALYTICS_CODEX_INTERVAL_SECS,
    MIN_ANALYTICS_CODEX_INTERVAL_SECS,
    MAX_ANALYTICS_CODEX_INTERVAL_SECS,
  );
  const project_mode = normalizeCodexProjectMode(projectModeRaw);
  const retention_enabled = parseBool(retentionEnabledRaw) ?? DEFAULT_ANALYTICS_RETENTION_ENABLED;
  const retention_days = clampInt(
    parseIntSafe(retentionDaysRaw) ?? DEFAULT_ANALYTICS_RETENTION_DAYS,
    0,
    MAX_ANALYTICS_RETENTION_DAYS,
  );
  const last_scan_ms = parseIntSafe(lastScanRaw);
  return {
    enabled,
    interval_secs,
    project_mode,
    retention_enabled,
    retention_days,
    last_scan_ms,
  };
}

function extractSkillKeyFromCommand(command: string) {
  const tokens = command.split(/\s+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i] === "use-skill") {
      const next = tokens[i + 1];
      if (!next) return null;
      return next.replace(/^['"]|['"]$/g, "");
    }
  }
  return null;
}

function parseTimestampMs(timestamp: string) {
  const ms = new Date(timestamp).getTime();
  if (!Number.isFinite(ms)) return null;
  return ms;
}

function parseRolloutLineForUseSkill(line: string): { ts_ms: number; skill_key: string; workdir: string } | null {
  let parsed: RolloutLine;
  try {
    parsed = JSON.parse(line) as RolloutLine;
  } catch {
    return null;
  }
  const payload = parsed.payload;
  if (!payload || payload.type !== "function_call") return null;
  if (payload.name !== "shell_command") return null;
  if (!payload.arguments) return null;

  let args: ShellCommandArgs;
  try {
    args = JSON.parse(payload.arguments) as ShellCommandArgs;
  } catch {
    return null;
  }
  const command = args.command;
  const workdir = args.workdir;
  if (!command || !workdir) return null;

  const skill_key = extractSkillKeyFromCommand(command);
  if (!skill_key) return null;

  const ts_ms = parsed.timestamp ? parseTimestampMs(parsed.timestamp) ?? 0 : 0;
  return { ts_ms, skill_key, workdir };
}

function isSafeRelativePath(p: string) {
  const normalized = p.replace(/\\/g, "/");
  if (!normalized.trim()) return false;
  if (normalized.includes("\0")) return false;
  if (normalized.startsWith("/")) return false;
  if (/^[A-Za-z]:\//.test(normalized)) return false;
  const parts = normalized.split("/").filter(Boolean);
  if (parts.length === 0) return false;
  return parts.every((c) => c !== ".." && c !== ".");
}

function canonicalizeCodexSkillKey(_skillsDir: string, rawSkillKey: string) {
  const raw = rawSkillKey.trim().replace(/^['"]|['"]$/g, "");
  const withoutSkillsPrefix = raw.startsWith("skills/") ? raw.slice("skills/".length) : raw;

  if (withoutSkillsPrefix.startsWith("superpowers:")) {
    let rest = withoutSkillsPrefix.slice("superpowers:".length);
    if (rest.startsWith("skills/")) rest = rest.slice("skills/".length);
    if (isSafeRelativePath(rest)) {
      return rest;
    }
  }

  if (isSafeRelativePath(withoutSkillsPrefix)) {
    return withoutSkillsPrefix;
  }

  return null;
}

function isCodexSkillInstalled(skillsDir: string, canonicalSkillKey: string) {
  if (!isSafeRelativePath(canonicalSkillKey)) return false;
  return fs.existsSync(path.join(skillsDir, ...canonicalSkillKey.split("/")));
}

async function runGitShowToplevel(workdir: string): Promise<string | null> {
  return await new Promise((resolve) => {
    const child = spawn("git", ["-C", workdir, "rev-parse", "--show-toplevel"], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (c) => {
      stdout += String(c);
    });
    child.on("close", (code) => {
      if (code === 0) {
        resolve(stdout.trim() || null);
      } else {
        resolve(null);
      }
    });
    child.on("error", () => resolve(null));
  });
}

async function normalizeProjectPath(projectMode: CodexAnalyticsConfigDto["project_mode"], workdir: string, cache: Map<string, string>) {
  if (projectMode === "workdir") return workdir;
  const cached = cache.get(workdir);
  if (cached) return cached;
  const root = await runGitShowToplevel(workdir);
  const resolved = root ?? workdir;
  cache.set(workdir, resolved);
  return resolved;
}

async function collectRolloutLogs(sessionsDir: string): Promise<string[]> {
  const out: string[] = [];
  const walk = async (dir: string) => {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile()) {
        if (entry.name.startsWith("rollout-") && entry.name.endsWith(".jsonl")) {
          out.push(full);
        }
      }
    }
  };
  const stat = await fs.promises.stat(sessionsDir).catch(() => null);
  if (!stat?.isDirectory()) return [];
  await walk(sessionsDir);
  out.sort();
  return out;
}

async function countLines(filePath: string): Promise<number> {
  const stream = fs.createReadStream(filePath, { encoding: "utf8" });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  let count = 0;
  for await (const line of rl) {
    void line;
    count += 1;
  }
  return count;
}

async function collectRolloutLogsForDays(sessionsDir: string, selectedDays: string[]): Promise<string[]> {
  const logs: string[] = [];
  for (const day of selectedDays) {
    const rel = day.trim().replace(/\\/g, "/");
    if (!rel) continue;
    if (!isSafeRelativePath(rel)) {
      throw new Error(`invalid day path: ${day}`);
    }
    const dayDir = path.join(sessionsDir, ...rel.split("/"));
    const stat = await fs.promises.stat(dayDir).catch(() => null);
    if (!stat?.isDirectory()) continue;

    const walk = async (dir: string, depth: number) => {
      if (depth > 2) return;
      const entries = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []);
      for (const entry of entries) {
        if (entry.isSymbolicLink()) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(full, depth + 1);
        } else if (entry.isFile()) {
          if (entry.name.startsWith("rollout-") && entry.name.endsWith(".jsonl")) {
            logs.push(full);
          }
        }
      }
    };

    await walk(dayDir, 0);
  }
  logs.sort();
  return Array.from(new Set(logs));
}

async function listCodexSessionDays(sessionsDir: string): Promise<CodexSessionDayDto[]> {
  const dayToFiles = new Map<string, number>();
  const stat = await fs.promises.stat(sessionsDir).catch(() => null);
  if (!stat?.isDirectory()) return [];

  const walk = async (dir: string) => {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile()) {
        if (!entry.name.startsWith("rollout-") || !entry.name.endsWith(".jsonl")) continue;
        const parent = path.dirname(full);
        const rel = normalizeRelPath(path.relative(sessionsDir, parent));
        if (!rel) continue;
        dayToFiles.set(rel, (dayToFiles.get(rel) ?? 0) + 1);
      }
    }
  };
  await walk(sessionsDir);

  const days = Array.from(dayToFiles.entries()).map(([day, files]) => ({ day, files }));
  days.sort((a, b) => b.day.localeCompare(a.day));
  return days;
}

function normalizeRelPath(p: string) {
  return p.split(path.sep).join(path.posix.sep);
}

async function getCodexCursorLastLine(db: Knex, logPath: string): Promise<number> {
  const row = (await db<CodexScanCursorRow>("codex_scan_cursors")
    .where({ log_path: logPath })
    .first("log_path", "last_line")) as Pick<CodexScanCursorRow, "log_path" | "last_line"> | undefined;
  const v = row?.last_line ?? 0;
  return Number(v) || 0;
}

async function upsertCodexCursor(db: Knex, logPath: string, lastLine: number, updatedAtMs: number): Promise<void> {
  const updated = await db("codex_scan_cursors").where({ log_path: logPath }).update({
    last_line: lastLine,
    updated_at_ms: updatedAtMs,
  });
  if (updated === 0) {
    await db("codex_scan_cursors").insert({
      log_path: logPath,
      last_line: lastLine,
      updated_at_ms: updatedAtMs,
    });
  }
}

async function insertSkillUsageEvent(db: Knex, row: SkillUsageEventRow): Promise<boolean> {
  try {
    await db("skill_usage_events").insert(row);
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes("duplicate") || msg.toLowerCase().includes("unique")) {
      return false;
    }
    throw error;
  }
}

async function deleteSkillUsageEventsBefore(db: Knex, tool: string, tsMsExclusive: number): Promise<number> {
  const rows = await db("skill_usage_events").where({ tool }).andWhere("ts_ms", "<", tsMsExclusive).delete();
  return Number(rows) || 0;
}

async function deleteSkillUsageEventsForTool(db: Knex, tool: string): Promise<number> {
  const rows = await db("skill_usage_events").where({ tool }).delete();
  return Number(rows) || 0;
}

async function clearCodexScanCursors(db: Knex) {
  await db("codex_scan_cursors").delete();
}

async function setCodexCursorsToEof(db: Knex, sessionsDir: string, now: number) {
  await clearCodexScanCursors(db);
  const logs = await collectRolloutLogs(sessionsDir);
  for (const logPath of logs) {
    const lastLine = await countLines(logPath).catch(() => 0);
    await upsertCodexCursor(db, logPath, lastLine, now);
  }
}

async function scanCodexRolloutLogs(db: Knex, opts: {
  sessionsDir: string;
  skillsDir: string;
  nowMs: number;
  projectMode: CodexAnalyticsConfigDto["project_mode"];
  logPaths: string[];
}): Promise<Omit<CodexScanStatsDto, "retention_deleted" | "now_ms">> {
  const stats = {
    scanned_files: opts.logPaths.length,
    processed_lines: 0,
    new_events: 0,
    parse_errors: 0,
    matched_use_skill: 0,
    skipped_skill_not_found: 0,
    missing_skill_dir: 0,
    duplicate_events: 0,
  };

  const workdirToProjectPath = new Map<string, string>();
  const installedCache = new Map<string, boolean>();

  for (const logPath of opts.logPaths) {
    const cursor = await getCodexCursorLastLine(db, logPath).catch(() => 0);

    const readable = await fs.promises
      .access(logPath)
      .then(() => true)
      .catch(() => false);
    if (!readable) {
      stats.parse_errors += 1;
      continue;
    }

    const stream = fs.createReadStream(logPath, { encoding: "utf8" });
    const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

    let lastLine = cursor;
    let idx = 0;
    for await (const line of rl) {
      idx += 1;
      if (idx <= cursor) continue;
      lastLine = idx;
      stats.processed_lines += 1;

      const event = parseRolloutLineForUseSkill(line);
      if (!event) continue;
      stats.matched_use_skill += 1;

      const canonical = canonicalizeCodexSkillKey(opts.skillsDir, event.skill_key);
      if (!canonical) {
        stats.skipped_skill_not_found += 1;
        continue;
      }

      let installed = installedCache.get(canonical);
      if (installed == null) {
        installed = isCodexSkillInstalled(opts.skillsDir, canonical);
        installedCache.set(canonical, installed);
      }
      if (!installed) stats.missing_skill_dir += 1;

      const ts_ms = event.ts_ms > 0 ? event.ts_ms : opts.nowMs;
      const project_path = await normalizeProjectPath(opts.projectMode, event.workdir, workdirToProjectPath);

      const inserted = await insertSkillUsageEvent(db, {
        id: uuidv4(),
        tool: "codex",
        skill_key: canonical,
        managed_skill_id: null,
        ts_ms,
        workdir: event.workdir,
        project_path,
        log_path: logPath,
        log_line: idx,
        created_at_ms: opts.nowMs,
      });

      if (inserted) {
        stats.new_events += 1;
      } else {
        stats.duplicate_events += 1;
      }
    }

    if (lastLine > cursor) {
      await upsertCodexCursor(db, logPath, lastLine, opts.nowMs);
    } else if (cursor === 0) {
      await upsertCodexCursor(db, logPath, 0, opts.nowMs);
    }
  }

  return stats;
}

async function getCodexLeaderboard(db: Knex, args: { sinceMs: number | null; limit: number }): Promise<SkillUsageLeaderboardRow[]> {
  const limit = Math.min(500, Math.max(0, args.limit));
  const skillsDir = resolveCodexSkillsDir();
  const installedCache = new Map<string, boolean>();
  type Row = {
    skill_key: string;
    calls: number | string | null;
    projects: number | string | null;
    last_ts_ms: number | string | null;
  };

  const rows = await db("skill_usage_events")
    .select("skill_key")
    .count<{ calls: number }[]>({ calls: "*" })
    .countDistinct<{ projects: number }[]>({ projects: "project_path" })
    .max<{ last_ts_ms: number }[]>({ last_ts_ms: "ts_ms" })
    .where({ tool: "codex" })
    .modify((qb) => {
      if (args.sinceMs != null) {
        qb.andWhere("ts_ms", ">=", args.sinceMs);
      }
    })
    .groupBy("skill_key")
    .orderBy([{ column: "calls", order: "desc" }, { column: "last_ts_ms", order: "desc" }, { column: "skill_key", order: "asc" }])
    .limit(limit) as unknown as Row[];

  return rows.map((r) => {
    const skillKey = String(r.skill_key ?? "");
    let installed = installedCache.get(skillKey);
    if (installed == null) {
      installed = isCodexSkillInstalled(skillsDir, skillKey);
      installedCache.set(skillKey, installed);
    }
    return {
      skill_id: skillKey,
      skill_name: skillKey,
      calls: Number(r.calls ?? 0) || 0,
      projects: Number(r.projects ?? 0) || 0,
      tools: 1,
      last_ts_ms: Number(r.last_ts_ms ?? 0) || 0,
      installed,
    };
  });
}

async function getCodexSkillUsageDetails(db: Knex, args: { skillId: string; sinceMs: number | null }): Promise<SkillUsageProjectRow[]> {
  type Row = {
    project_path: string;
    calls: number | string | null;
    last_ts_ms: number | string | null;
  };

  const rows = await db("skill_usage_events")
    .select("project_path")
    .count<{ calls: number }[]>({ calls: "*" })
    .max<{ last_ts_ms: number }[]>({ last_ts_ms: "ts_ms" })
    .where({ tool: "codex", skill_key: args.skillId })
    .modify((qb) => {
      if (args.sinceMs != null) qb.andWhere("ts_ms", ">=", args.sinceMs);
    })
    .groupBy("project_path")
    .orderBy([{ column: "calls", order: "desc" }, { column: "last_ts_ms", order: "desc" }, { column: "project_path", order: "asc" }]) as unknown as Row[];

  return rows.map((r) => ({
    project_path: String(r.project_path ?? ""),
    calls: Number(r.calls ?? 0) || 0,
    last_ts_ms: Number(r.last_ts_ms ?? 0) || 0,
  }));
}

export function registerAnalyticsCommands(deps: { db: Knex }) {
  const { db } = deps;

  registerRpc("get_codex_analytics_config", async () => {
    return await getCodexAnalyticsConfig(db);
  });

  registerRpc("set_codex_analytics_config", async (args) => {
    const parsed = z
      .object({
        config: z.object({
          enabled: z.boolean(),
          interval_secs: z.number(),
          project_mode: z.string(),
          retention_enabled: z.boolean(),
          retention_days: z.number(),
          last_scan_ms: z.number().nullable().optional(),
        }),
      })
      .strict()
      .parse(args ?? {});

    const prev = await getCodexAnalyticsConfig(db);
    const normalized: CodexAnalyticsConfigDto = {
      enabled: parsed.config.enabled,
      interval_secs: Math.min(
        MAX_ANALYTICS_CODEX_INTERVAL_SECS,
        Math.max(MIN_ANALYTICS_CODEX_INTERVAL_SECS, Math.trunc(parsed.config.interval_secs)),
      ),
      project_mode: normalizeCodexProjectMode(parsed.config.project_mode),
      retention_enabled: parsed.config.retention_enabled,
      retention_days: Math.min(
        MAX_ANALYTICS_RETENTION_DAYS,
        Math.max(0, Math.trunc(parsed.config.retention_days)),
      ),
      last_scan_ms: prev.last_scan_ms ?? null,
    };

    await setSetting(db, ANALYTICS_CODEX_ENABLED_KEY, normalized.enabled ? "true" : "false");
    await setSetting(db, ANALYTICS_CODEX_INTERVAL_SECS_KEY, String(normalized.interval_secs));
    await setSetting(db, ANALYTICS_CODEX_PROJECT_MODE_KEY, normalized.project_mode);
    await setSetting(db, ANALYTICS_RETENTION_ENABLED_KEY, normalized.retention_enabled ? "true" : "false");
    await setSetting(db, ANALYTICS_RETENTION_DAYS_KEY, String(normalized.retention_days));

    if (!prev.enabled && normalized.enabled) {
      const sessionsDir = resolveCodexSessionsDir();
      await setCodexCursorsToEof(db, sessionsDir, nowMs());
    }

    return normalized;
  });

  registerRpc("scan_codex_analytics_now", async () => {
    const config = await getCodexAnalyticsConfig(db);
    const now = nowMs();

    if (!config.enabled) {
      return {
        scanned_files: 0,
        processed_lines: 0,
        new_events: 0,
        parse_errors: 0,
        matched_use_skill: 0,
        skipped_skill_not_found: 0,
        missing_skill_dir: 0,
        duplicate_events: 0,
        retention_deleted: 0,
        now_ms: now,
      } satisfies CodexScanStatsDto;
    }

    const sessionsDir = resolveCodexSessionsDir();
    const skillsDir = resolveCodexSkillsDir();
    const logPaths = await collectRolloutLogs(sessionsDir);
    const stats = await scanCodexRolloutLogs(db, {
      sessionsDir,
      skillsDir,
      nowMs: now,
      projectMode: config.project_mode,
      logPaths,
    });

    const retention_deleted = config.retention_enabled
      ? await deleteSkillUsageEventsBefore(
          db,
          "codex",
          now - Math.max(0, config.retention_days) * 86_400_000,
        )
      : 0;

    await setSetting(db, ANALYTICS_CODEX_LAST_SCAN_MS_KEY, String(now));

    return { ...stats, retention_deleted, now_ms: now } satisfies CodexScanStatsDto;
  });

  registerRpc("list_codex_session_days", async (): Promise<CodexSessionDayDto[]> => {
    const config = await getCodexAnalyticsConfig(db);
    if (!config.enabled) {
      throw new Error("analytics is disabled");
    }
    const sessionsDir = resolveCodexSessionsDir();
    return await listCodexSessionDays(sessionsDir);
  });

  registerRpc("backfill_codex_analytics", async (args) => {
    const parsed = z.object({ days: z.array(z.string()) }).strict().parse(args ?? {});
    const config = await getCodexAnalyticsConfig(db);
    const now = nowMs();
    if (!config.enabled) throw new Error("analytics is disabled");

    const sessionsDir = resolveCodexSessionsDir();
    const skillsDir = resolveCodexSkillsDir();
    const logPaths = await collectRolloutLogsForDays(sessionsDir, parsed.days);

    // Force backfill by resetting cursors for selected files.
    for (const logPath of logPaths) {
      await upsertCodexCursor(db, logPath, 0, now);
    }

    const stats = await scanCodexRolloutLogs(db, {
      sessionsDir,
      skillsDir,
      nowMs: now,
      projectMode: config.project_mode,
      logPaths,
    });

    const retention_deleted = config.retention_enabled
      ? await deleteSkillUsageEventsBefore(
          db,
          "codex",
          now - Math.max(0, config.retention_days) * 86_400_000,
        )
      : 0;

    await setSetting(db, ANALYTICS_CODEX_LAST_SCAN_MS_KEY, String(now));

    return { ...stats, retention_deleted, now_ms: now } satisfies CodexScanStatsDto;
  });

  registerRpc("clear_codex_analytics", async (): Promise<ClearCodexAnalyticsResultDto> => {
    const now = nowMs();
    const sessionsDir = resolveCodexSessionsDir();
    const deleted_events = await deleteSkillUsageEventsForTool(db, "codex");
    await setCodexCursorsToEof(db, sessionsDir, now);
    await setSetting(db, ANALYTICS_CODEX_LAST_SCAN_MS_KEY, String(now));
    return { deleted_events, now_ms: now };
  });

  registerRpc("get_codex_leaderboard", async (args): Promise<SkillUsageLeaderboardRow[]> => {
    const parsed = z
      .object({ sinceMs: z.number().optional().nullable(), limit: z.number().optional().nullable() })
      .strict()
      .parse(args ?? {});
    const limit = Math.min(500, Math.max(0, Math.trunc(parsed.limit ?? 50)));
    await ensureCodexSkillKeysNormalizedV2(db);
    return await getCodexLeaderboard(db, { sinceMs: parsed.sinceMs ?? null, limit });
  });

  registerRpc("get_codex_skill_usage_details", async (args): Promise<SkillUsageProjectRow[]> => {
    const parsed = z
      .object({ skillId: z.string(), sinceMs: z.number().optional().nullable() })
      .strict()
      .parse(args ?? {});
    await ensureCodexSkillKeysNormalizedV2(db);
    return await getCodexSkillUsageDetails(db, { skillId: parsed.skillId, sinceMs: parsed.sinceMs ?? null });
  });
}
