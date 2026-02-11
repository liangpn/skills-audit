import fs from "node:fs/promises";
import path from "node:path";

import { readTextFileUtf8 } from "./textFiles.js";

export type SkillSnapshotFile = {
  rel_path: string;
  size: number;
};

export type SkillSnapshot = {
  root: string;
  files: SkillSnapshotFile[];
  truncated: boolean;
  truncated_reason: string | null;
  skill_md: string | null;
  skill_md_error: string | null;
};

const SKIP_DIR_NAMES = new Set([
  ".git",
  "node_modules",
  "target",
  "dist",
  "build",
  "out",
  ".next",
  ".turbo",
  ".cache",
  ".idea",
  ".vscode",
  ".venv",
  "__pycache__",
  "coverage",
]);

function normalizeRelPath(p: string) {
  return p.split(path.sep).join(path.posix.sep);
}

function shouldSkipDir(name: string) {
  return SKIP_DIR_NAMES.has(name);
}

async function readSkillMd(root: string, maxBytes: number) {
  const p = path.join(root, "SKILL.md");
  try {
    await fs.access(p);
  } catch {
    return { skill_md: null, skill_md_error: null };
  }

  try {
    const content = await readTextFileUtf8(p, maxBytes);
    return { skill_md: content, skill_md_error: null };
  } catch (error) {
    return {
      skill_md: null,
      skill_md_error: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function readSkillSnapshot(args: {
  root: string;
  maxFiles: number;
  maxSkillMdBytes: number;
}): Promise<SkillSnapshot> {
  const root = args.root;

  const stat = await fs.stat(root).catch(() => null);
  if (!stat) {
    throw new Error(`snapshot root not found: ${root}`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`snapshot root is not a directory: ${root}`);
  }

  const files: SkillSnapshotFile[] = [];
  let truncated = false;
  let truncatedReason: string | null = null;

  const visit = async (dir: string) => {
    if (files.length >= args.maxFiles) return;

    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (files.length >= args.maxFiles) break;

      if (entry.isSymbolicLink()) {
        continue;
      }

      const fullPath = path.join(dir, entry.name);
      const rel = path.relative(root, fullPath);
      if (!rel || rel.startsWith("..")) {
        continue;
      }

      if (entry.isDirectory()) {
        if (shouldSkipDir(entry.name)) continue;
        await visit(fullPath);
      } else if (entry.isFile()) {
        const size = await fs
          .stat(fullPath)
          .then((m) => m.size)
          .catch(() => 0);
        files.push({ rel_path: normalizeRelPath(rel), size });
      }
    }
  };

  await visit(root);

  if (files.length >= args.maxFiles) {
    truncated = true;
    truncatedReason = `file list truncated at ${args.maxFiles} files`;
  }

  files.sort((a, b) => a.rel_path.localeCompare(b.rel_path));

  const { skill_md, skill_md_error } = await readSkillMd(root, args.maxSkillMdBytes);

  return {
    root,
    files,
    truncated,
    truncated_reason: truncatedReason,
    skill_md,
    skill_md_error,
  };
}
