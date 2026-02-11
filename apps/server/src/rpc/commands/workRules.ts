import fs from "node:fs/promises";

import { z } from "zod";

import { resolveWorkRulesRootDir } from "../../core/workRules/rootDir.js";
import {
  createWorkRuleInRoot,
  deleteWorkRuleInRoot,
  exportWorkRuleToProject,
  listWorkRulesInRoot,
  updateWorkRuleInRoot,
  type ExportMode,
  getWorkRuleInRoot,
} from "../../core/workRules/workRules.js";
import { registerRpc } from "../registry.js";

function nowMs() {
  return Date.now();
}

export function registerWorkRulesCommands() {
  registerRpc("list_work_rules", async () => {
    const root = resolveWorkRulesRootDir();
    await fs.mkdir(root, { recursive: true });
    return await listWorkRulesInRoot(root);
  });

  registerRpc("get_work_rule", async (args) => {
    const parsed = z.object({ name: z.string() }).strict().parse(args ?? {});
    const root = resolveWorkRulesRootDir();
    await fs.mkdir(root, { recursive: true });
    return await getWorkRuleInRoot({ root, name: parsed.name, maxEntryBytes: 1024 * 1024 });
  });

  registerRpc("create_work_rule", async (args) => {
    const parsed = z
      .object({
        name: z.string(),
        entryFile: z.string(),
        content: z.string(),
        tags: z.array(z.string()),
        score: z.number().nullable().optional(),
        description: z.string().nullable().optional(),
      })
      .strict()
      .parse(args ?? {});

    const root = resolveWorkRulesRootDir();
    await fs.mkdir(root, { recursive: true });
    await createWorkRuleInRoot(root, {
      name: parsed.name,
      entry_file: parsed.entryFile,
      content: parsed.content,
      tags: parsed.tags,
      score: parsed.score ?? null,
      description: parsed.description ?? null,
      now_ms: nowMs(),
    });
  });

  registerRpc("update_work_rule", async (args) => {
    const parsed = z
      .object({
        name: z.string(),
        entryFile: z.string(),
        content: z.string(),
        tags: z.array(z.string()),
        score: z.number().nullable().optional(),
        description: z.string().nullable().optional(),
      })
      .strict()
      .parse(args ?? {});

    const root = resolveWorkRulesRootDir();
    await fs.mkdir(root, { recursive: true });
    await updateWorkRuleInRoot({
      root,
      name: parsed.name,
      params: {
        entry_file: parsed.entryFile,
        content: parsed.content,
        tags: parsed.tags,
        score: parsed.score ?? null,
        description: parsed.description ?? null,
        now_ms: nowMs(),
      },
    });
  });

  registerRpc("delete_work_rule", async (args) => {
    const parsed = z.object({ name: z.string() }).strict().parse(args ?? {});
    const root = resolveWorkRulesRootDir();
    await fs.mkdir(root, { recursive: true });
    await deleteWorkRuleInRoot({ root, name: parsed.name });
  });

  registerRpc("export_work_rule", async (args) => {
    const parsed = z
      .object({
        name: z.string(),
        projectDir: z.string(),
        destFileName: z.string(),
        mode: z.string(),
        overwrite: z.boolean(),
      })
      .strict()
      .parse(args ?? {});

    const mode: ExportMode = parsed.mode.trim().toLowerCase() === "symlink" ? "symlink" : "copy";
    const root = resolveWorkRulesRootDir();
    await fs.mkdir(root, { recursive: true });
    return await exportWorkRuleToProject({
      root,
      name: parsed.name,
      projectDir: parsed.projectDir,
      destFileName: parsed.destFileName,
      mode,
      overwrite: parsed.overwrite,
    });
  });
}
