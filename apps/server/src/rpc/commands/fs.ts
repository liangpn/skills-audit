import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { z } from "zod";

import { readSkillSnapshot } from "../../core/fs/snapshot.js";
import { readTextFileUtf8 } from "../../core/fs/textFiles.js";
import { registerRpc } from "../registry.js";

const ReadTextFileArgsSchema = z
  .object({ path: z.string(), maxBytes: z.number().optional() })
  .strict();

function expandHome(p: string) {
  const trimmed = p.trim();
  if (trimmed === "~") return os.homedir();
  if (trimmed.startsWith("~/") || trimmed.startsWith("~\\")) {
    return path.join(os.homedir(), trimmed.slice(2));
  }
  return trimmed;
}

function isWithinDir(childAbsPath: string, parentAbsDir: string) {
  const rel = path.relative(parentAbsDir, childAbsPath);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

async function assertNoSymlinkInExistingParents(absPath: string, stopAtAbsDir: string) {
  let current = path.resolve(absPath);
  const stopAt = path.resolve(stopAtAbsDir);

  // Defensive: avoid infinite loops on weird paths.
  for (let i = 0; i < 200; i++) {
    if (current === stopAt) return;

    const stat = await fs.lstat(current).catch(() => null);
    if (stat?.isSymbolicLink()) {
      throw new Error(`unsafe path: symlink segment detected: ${current}`);
    }

    const parent = path.dirname(current);
    if (parent === current) return;
    current = parent;
  }
  throw new Error("unsafe path: too many parent segments");
}

async function resolveSafeWritePath(rawPath: string) {
  const expanded = expandHome(rawPath);
  if (!expanded) throw new Error("path is empty");
  if (expanded.includes("\0")) throw new Error("path contains NUL byte");
  if (!path.isAbsolute(expanded)) {
    throw new Error("path must be absolute (or start with ~/)");
  }

  const resolved = path.resolve(expanded);

  const allowedRoots = [os.homedir(), os.tmpdir(), "/tmp", "/private/tmp"].map((p) =>
    path.resolve(p),
  );
  const matchedRoot = allowedRoots.find((root) => isWithinDir(resolved, root));
  if (!matchedRoot) {
    throw new Error(`unsafe path: must be under ${allowedRoots.join(" or ")}`);
  }

  // Best-effort: prevent obvious symlink escapes for existing segments.
  await assertNoSymlinkInExistingParents(resolved, matchedRoot);

  return resolved;
}

export function registerFsCommands() {
  registerRpc("fs_get_home", async () => {
    return os.homedir();
  });

  registerRpc("fs_path_exists", async (args) => {
    const parsed = z.object({ path: z.string() }).strict().parse(args ?? {});
    try {
      await fs.access(parsed.path);
      return true;
    } catch {
      return false;
    }
  });

  registerRpc("fs_list_dir", async (args) => {
    const parsed = z.object({ path: z.string() }).strict().parse(args ?? {});
    const dirPath = parsed.path;
    const stat = await fs.stat(dirPath).catch(() => null);
    if (!stat) throw new Error(`path not found: ${dirPath}`);
    if (!stat.isDirectory()) throw new Error(`not a directory: ${dirPath}`);

    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    return {
      path: dirPath,
      entries: entries
        .filter((e) => !e.isSymbolicLink())
        .map((e) => ({
          name: e.name,
          path: path.join(dirPath, e.name),
          is_dir: e.isDirectory(),
          is_file: e.isFile(),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  });

  registerRpc("read_text_file", async (args) => {
    const parsed = ReadTextFileArgsSchema.parse(args ?? {});
    const max = Math.max(
      1,
      Math.min(2 * 1024 * 1024, Math.floor(parsed.maxBytes ?? 512 * 1024)),
    );
    return await readTextFileUtf8(parsed.path, max);
  });

  registerRpc("write_text_file", async (args) => {
    const parsed = z
      .object({
        path: z.string(),
        content: z.string(),
        overwrite: z.boolean(),
      })
      .strict()
      .parse(args ?? {});

    const filePath = await resolveSafeWritePath(parsed.path);

    const stat = await fs.lstat(filePath).catch(() => null);
    const exists = Boolean(stat);
    if (stat?.isSymbolicLink()) {
      throw new Error(`unsafe path: refusing to write to symlink: ${filePath}`);
    }
    if (stat && !stat.isFile()) {
      throw new Error(`not a file: ${filePath}`);
    }

    if (exists && !parsed.overwrite) {
      throw new Error(`file already exists: ${filePath}`);
    }

    const parent = path.dirname(filePath);
    if (parent && parent !== filePath) {
      await fs.mkdir(parent, { recursive: true });
    }
    await fs.writeFile(filePath, parsed.content, "utf8");
  });

  registerRpc("get_path_snapshot", async (args) => {
    const parsed = z.object({ path: z.string() }).strict().parse(args ?? {});
    const p = parsed.path.trim();
    if (!p) throw new Error("path is empty");
    return await readSkillSnapshot({ root: p, maxFiles: 2000, maxSkillMdBytes: 256 * 1024 });
  });
}
