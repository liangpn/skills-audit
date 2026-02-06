import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { z } from "zod";

import { readSkillSnapshot } from "../../core/fs/snapshot";
import { readTextFileUtf8 } from "../../core/fs/textFiles";
import { registerRpc } from "../registry";

const ReadTextFileArgsSchema = z
  .object({ path: z.string(), maxBytes: z.number().optional() })
  .strict();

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

    const filePath = parsed.path.trim();
    if (!filePath) throw new Error("path is empty");

    const exists = await fs
      .access(filePath)
      .then(() => true)
      .catch(() => false);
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

