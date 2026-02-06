import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type CodexInstalledSkill = {
  name: string;
  path: string;
  is_system: boolean;
};

async function isDir(p: string) {
  const stat = await fs
    .lstat(p)
    .catch(() => null);
  if (!stat) return false;
  if (stat.isDirectory()) return true;
  if (stat.isSymbolicLink()) {
    const st2 = await fs.stat(p).catch(() => null);
    return Boolean(st2?.isDirectory());
  }
  return false;
}

async function listCodexSystemSkills(systemRoot: string): Promise<CodexInstalledSkill[]> {
  if (!(await isDir(systemRoot))) return [];
  const entries = await fs.readdir(systemRoot, { withFileTypes: true });
  const out: CodexInstalledSkill[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const p = path.join(systemRoot, entry.name);
    if (!(await isDir(p))) continue;
    out.push({ name: entry.name, path: p, is_system: true });
  }
  return out;
}

export async function listCodexInstalledSkills(): Promise<CodexInstalledSkill[]> {
  const root = path.join(os.homedir(), ".codex", "skills");
  if (!(await isDir(root))) return [];

  const entries = await fs.readdir(root, { withFileTypes: true });
  const out: CodexInstalledSkill[] = [];

  for (const entry of entries) {
    const name = entry.name;
    const p = path.join(root, name);

    if (name === ".system") {
      out.push(...(await listCodexSystemSkills(p)));
      continue;
    }
    if (name.startsWith(".")) continue;
    if (!(await isDir(p))) continue;
    out.push({ name, path: p, is_system: false });
  }

  out.sort((a, b) => {
    if (a.is_system !== b.is_system) return Number(a.is_system) - Number(b.is_system);
    return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  });

  return out;
}

