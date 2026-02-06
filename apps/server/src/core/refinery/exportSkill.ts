import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

function ensureSafeSegment(name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("name is empty");
  if (trimmed.startsWith(".")) throw new Error("invalid name: must not start with '.'");
  if (trimmed.includes("/") || trimmed.includes("\\")) {
    throw new Error("invalid name: contains path separators");
  }
  if (trimmed.includes("\0")) throw new Error("invalid name");
  return trimmed;
}

export async function exportSkillToCodexRoot(args: {
  name: string;
  skillMd: string;
  overwrite: boolean;
}) {
  const name = ensureSafeSegment(args.name);
  const root = path.join(os.homedir(), ".codex", "skills");
  const destDir = path.join(root, name);

  await fs.mkdir(root, { recursive: true });

  const exists = await fs
    .access(destDir)
    .then(() => true)
    .catch(() => false);
  if (exists) {
    if (!args.overwrite) {
      throw new Error(`target already exists: ${destDir}`);
    }
    await fs.rm(destDir, { recursive: true, force: true });
  }

  await fs.mkdir(destDir, { recursive: true });
  await fs.writeFile(path.join(destDir, "SKILL.md"), args.skillMd, "utf8");
  return destDir;
}

