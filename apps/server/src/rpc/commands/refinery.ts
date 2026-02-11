import type { Knex } from "knex";
import fs from "node:fs/promises";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";

import { readSkillSnapshot } from "../../core/fs/snapshot.js";
import { cloneToGitCache, normalizeRepoUrl, resolveRepoSubpath } from "../../core/git/gitCache.js";
import { listCodexInstalledSkills } from "../../core/codex/installedSkills.js";
import { exportSkillToCodexRoot } from "../../core/refinery/exportSkill.js";
import { registerRpc } from "../registry.js";

type LibrarySkillRow = {
  id: string;
  name: string;
  root_path: string;
  source_type: string;
  source_ref: string | null;
  content_hash: string | null;
  created_at_ms: number;
  updated_at_ms: number;
};

type ManagedSkillDto = {
  id: string;
  name: string;
  source_type: string;
  source_ref: string | null;
  central_path: string;
  created_at: number;
  updated_at: number;
  last_sync_at: number | null;
  status: string;
  targets: unknown[];
};

function nowMs() {
  return Date.now();
}

export function registerRefineryCommands(deps: { db: Knex }) {
  const { db } = deps;

  registerRpc("list_codex_installed_skills", async () => {
    return await listCodexInstalledSkills();
  });

  registerRpc("export_refinery_skill", async (args) => {
    const parsed = z
      .object({ name: z.string(), skillMd: z.string(), overwrite: z.boolean() })
      .strict()
      .parse(args ?? {});
    return await exportSkillToCodexRoot(parsed);
  });

  registerRpc("list_library_skills", async () => {
    return (await db<LibrarySkillRow>("library_skills")
      .select(
        "id",
        "name",
        "root_path",
        "source_type",
        "source_ref",
        "content_hash",
        "created_at_ms",
        "updated_at_ms",
      )
      .orderBy("updated_at_ms", "desc")) as LibrarySkillRow[];
  });

  registerRpc("import_library_skill_from_local", async (args) => {
    const parsed = z
      .object({ name: z.string(), rootPath: z.string() })
      .strict()
      .parse(args ?? {});
    const name = parsed.name.trim();
    const rootPath = parsed.rootPath.trim();
    if (!name) throw new Error("name is empty");
    if (!rootPath) throw new Error("rootPath is empty");

    const stat = await fs.stat(rootPath).catch(() => null);
    if (!stat?.isDirectory()) {
      throw new Error(`rootPath is not a directory: ${rootPath}`);
    }

    const now = nowMs();
    const existing = (await db<LibrarySkillRow>("library_skills")
      .where({ name, root_path: rootPath })
      .first(
        "id",
        "name",
        "root_path",
        "source_type",
        "source_ref",
        "content_hash",
        "created_at_ms",
        "updated_at_ms",
      )) as LibrarySkillRow | undefined;
    if (existing) {
      await db<LibrarySkillRow>("library_skills")
        .where({ id: existing.id })
        .update({
          source_type: "local",
          source_ref: null,
          updated_at_ms: now,
        });
      return {
        ...existing,
        source_type: "local",
        source_ref: null,
        updated_at_ms: now,
      } satisfies LibrarySkillRow;
    }
    const row: LibrarySkillRow = {
      id: uuidv4(),
      name,
      root_path: rootPath,
      source_type: "local",
      source_ref: null,
      content_hash: null,
      created_at_ms: now,
      updated_at_ms: now,
    };
    await db<LibrarySkillRow>("library_skills").insert(row);
    return row;
  });

  registerRpc("import_library_skill_from_git", async (args) => {
    const parsed = z
      .object({
        name: z.string(),
        repoUrl: z.string(),
        subpath: z.string().nullable().optional(),
      })
      .strict()
      .parse(args ?? {});

    const name = parsed.name.trim();
    if (!name) throw new Error("name is empty");

    const repoUrl = normalizeRepoUrl(parsed.repoUrl);
    if (!repoUrl) throw new Error("repoUrl is empty");

    const { repoDir } = await cloneToGitCache({ repoUrl });
    const rootPath = await resolveRepoSubpath({ repoDir, subpath: parsed.subpath });

    const stat = await fs.stat(rootPath).catch(() => null);
    if (!stat?.isDirectory()) {
      throw new Error(`skill root not found: ${rootPath}`);
    }

    const now = nowMs();
    const existing = (await db<LibrarySkillRow>("library_skills")
      .where({ name, root_path: rootPath })
      .first(
        "id",
        "name",
        "root_path",
        "source_type",
        "source_ref",
        "content_hash",
        "created_at_ms",
        "updated_at_ms",
      )) as LibrarySkillRow | undefined;
    if (existing) {
      await db<LibrarySkillRow>("library_skills")
        .where({ id: existing.id })
        .update({
          source_type: "git",
          source_ref: repoUrl,
          updated_at_ms: now,
        });
      return {
        ...existing,
        source_type: "git",
        source_ref: repoUrl,
        updated_at_ms: now,
      } satisfies LibrarySkillRow;
    }

    const row: LibrarySkillRow = {
      id: uuidv4(),
      name,
      root_path: rootPath,
      source_type: "git",
      source_ref: repoUrl,
      content_hash: null,
      created_at_ms: now,
      updated_at_ms: now,
    };

    await db<LibrarySkillRow>("library_skills").insert(row);
    return row;
  });

  registerRpc("delete_library_skill", async (args) => {
    const parsed = z.object({ id: z.string() }).strict().parse(args ?? {});
    const id = parsed.id.trim();
    if (!id) throw new Error("id is empty");
    const deleted = await db<LibrarySkillRow>("library_skills").where({ id }).del();
    if (!deleted) throw new Error(`skill not found: ${id}`);
  });

  // Compatibility alias for existing RefineryPanel implementation (from skills-hub).
  registerRpc("get_managed_skills", async (): Promise<ManagedSkillDto[]> => {
    const rows = (await db<LibrarySkillRow>("library_skills")
      .select("id", "name", "root_path", "source_type", "source_ref", "created_at_ms", "updated_at_ms")
      .orderBy("updated_at_ms", "desc")) as LibrarySkillRow[];
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      source_type: r.source_type,
      source_ref: r.source_ref,
      central_path: r.root_path,
      created_at: r.created_at_ms,
      updated_at: r.updated_at_ms,
      last_sync_at: null,
      status: "ok",
      targets: [],
    }));
  });

  // Compatibility alias for existing RefineryPanel implementation.
  registerRpc("get_skill_snapshot", async (args) => {
    const parsed = z.object({ skillId: z.string() }).strict().parse(args ?? {});
    const row = (await db<LibrarySkillRow>("library_skills")
      .where({ id: parsed.skillId })
      .first("id", "root_path")) as Pick<LibrarySkillRow, "id" | "root_path"> | undefined;
    if (!row) throw new Error(`skill not found: ${parsed.skillId}`);
    return await readSkillSnapshot({ root: row.root_path, maxFiles: 2000, maxSkillMdBytes: 256 * 1024 });
  });
}
