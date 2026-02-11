import fs from "node:fs/promises";
import path from "node:path";

import { readTextFileUtf8 } from "../fs/textFiles.js";

export type WorkRuleManifest = {
  version: number;
  kind: "work_rule";
  name: string;
  entry_file: string;
  tags: string[];
  score: number | null;
  description: string | null;
  created_at_ms: number;
  updated_at_ms: number;
};

export type WorkRuleEntry = {
  name: string;
  entry_file: string;
  tags: string[];
  score: number | null;
  description: string | null;
  updated_at_ms: number;
};

export type WorkRuleCreateParams = {
  name: string;
  entry_file: string;
  content: string;
  tags: string[];
  score: number | null;
  description: string | null;
  now_ms: number;
};

export type WorkRuleUpdateParams = {
  entry_file: string;
  content: string;
  tags: string[];
  score: number | null;
  description: string | null;
  now_ms: number;
};

export type ExportMode = "copy" | "symlink";

function ensureSafeSegment(s: string) {
  if (!s.trim()) throw new Error("name is empty");
  if (s.includes("/") || s.includes("\\")) throw new Error("invalid name: contains path separators");
  if (s.includes("\0")) throw new Error("invalid name");
}

function ensureSafeRelativePath(p: string) {
  if (!p.trim()) throw new Error("invalid file name");
  if (p.includes("\0")) throw new Error("invalid file name");
  if (p.includes("/") || p.includes("\\")) {
    throw new Error("invalid file name: must not contain path separators");
  }
  if (p === "." || p === "..") throw new Error("invalid file name");
}

async function pathExists(p: string) {
  return await fs
    .access(p)
    .then(() => true)
    .catch(() => false);
}

export async function createWorkRuleInRoot(root: string, params: WorkRuleCreateParams) {
  ensureSafeSegment(params.name);
  ensureSafeRelativePath(params.entry_file);

  const assetDir = path.join(root, params.name);
  const exists = await fs
    .access(assetDir)
    .then(() => true)
    .catch(() => false);
  if (exists) throw new Error(`work rule already exists: ${params.name}`);

  await fs.mkdir(assetDir, { recursive: true });
  await fs.writeFile(path.join(assetDir, params.entry_file), params.content, "utf8");

  const manifest: WorkRuleManifest = {
    version: 1,
    kind: "work_rule",
    name: params.name,
    entry_file: params.entry_file,
    tags: params.tags,
    score: params.score,
    description: params.description,
    created_at_ms: params.now_ms,
    updated_at_ms: params.now_ms,
  };

  await fs.writeFile(
    path.join(assetDir, "manifest.json"),
    JSON.stringify(manifest, null, 2),
    "utf8",
  );
}

export async function listWorkRulesInRoot(root: string): Promise<WorkRuleEntry[]> {
  const out: WorkRuleEntry[] = [];
  if (!(await pathExists(root))) return out;

  const entries = await fs.readdir(root, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dirPath = path.join(root, entry.name);
    const manifestPath = path.join(dirPath, "manifest.json");
    if (!(await pathExists(manifestPath))) continue;
    const raw = await fs.readFile(manifestPath, "utf8").catch(() => null);
    if (!raw) continue;

    let manifest: WorkRuleManifest;
    try {
      manifest = JSON.parse(raw) as WorkRuleManifest;
    } catch {
      continue;
    }
    if (manifest.kind !== "work_rule") continue;

    out.push({
      name: manifest.name,
      entry_file: manifest.entry_file,
      tags: manifest.tags ?? [],
      score: manifest.score ?? null,
      description: manifest.description ?? null,
      updated_at_ms: manifest.updated_at_ms ?? 0,
    });
  }

  out.sort(
    (a, b) =>
      (b.updated_at_ms ?? 0) - (a.updated_at_ms ?? 0) || a.name.localeCompare(b.name),
  );
  return out;
}

export async function getWorkRuleInRoot(args: {
  root: string;
  name: string;
  maxEntryBytes: number;
}): Promise<{ manifest: WorkRuleManifest; content: string }> {
  ensureSafeSegment(args.name);

  const assetDir = path.join(args.root, args.name);
  const manifestPath = path.join(assetDir, "manifest.json");
  const raw = await fs.readFile(manifestPath, "utf8").catch((error) => {
    throw new Error(
      `read manifest ${manifestPath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  });
  let manifest: WorkRuleManifest;
  try {
    manifest = JSON.parse(raw) as WorkRuleManifest;
  } catch (error) {
    throw new Error(
      `parse manifest ${manifestPath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (manifest.kind !== "work_rule") throw new Error("invalid work rule kind");

  const entryPath = path.join(assetDir, manifest.entry_file);
  const content = await readTextFileUtf8(entryPath, args.maxEntryBytes);
  return { manifest, content };
}

export async function updateWorkRuleInRoot(args: {
  root: string;
  name: string;
  params: WorkRuleUpdateParams;
}) {
  ensureSafeSegment(args.name);
  ensureSafeRelativePath(args.params.entry_file);

  const assetDir = path.join(args.root, args.name);
  const manifestPath = path.join(assetDir, "manifest.json");
  const raw = await fs.readFile(manifestPath, "utf8").catch((error) => {
    throw new Error(
      `read manifest ${manifestPath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  });

  let manifest: WorkRuleManifest;
  try {
    manifest = JSON.parse(raw) as WorkRuleManifest;
  } catch (error) {
    throw new Error(
      `parse manifest ${manifestPath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (manifest.kind !== "work_rule") throw new Error("invalid work rule kind");

  const oldEntry = manifest.entry_file;
  if (oldEntry !== args.params.entry_file) {
    ensureSafeRelativePath(oldEntry);
    const oldPath = path.join(assetDir, oldEntry);
    if (await pathExists(oldPath)) {
      await fs.rm(oldPath, { force: true });
    }
  }

  await fs.writeFile(path.join(assetDir, args.params.entry_file), args.params.content, "utf8");

  manifest.entry_file = args.params.entry_file;
  manifest.tags = args.params.tags;
  manifest.score = args.params.score;
  manifest.description = args.params.description;
  manifest.updated_at_ms = args.params.now_ms;

  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
}

export async function deleteWorkRuleInRoot(args: { root: string; name: string }) {
  ensureSafeSegment(args.name);
  const dir = path.join(args.root, args.name);
  if (!(await pathExists(dir))) return;
  await fs.rm(dir, { recursive: true, force: true });
}

async function removePathAny(p: string) {
  const meta = await fs.lstat(p).catch(() => null);
  if (!meta) return;
  if (meta.isSymbolicLink()) {
    await fs.rm(p, { force: true });
    return;
  }
  if (meta.isDirectory()) {
    await fs.rm(p, { recursive: true, force: true });
    return;
  }
  await fs.rm(p, { force: true });
}

export async function exportWorkRuleToProject(args: {
  root: string;
  name: string;
  projectDir: string;
  destFileName: string;
  mode: ExportMode;
  overwrite: boolean;
}): Promise<string> {
  ensureSafeSegment(args.name);
  ensureSafeRelativePath(args.destFileName);

  const assetDir = path.join(args.root, args.name);
  const manifestPath = path.join(assetDir, "manifest.json");
  const raw = await fs.readFile(manifestPath, "utf8").catch((error) => {
    throw new Error(
      `read manifest ${manifestPath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  });
  let manifest: WorkRuleManifest;
  try {
    manifest = JSON.parse(raw) as WorkRuleManifest;
  } catch (error) {
    throw new Error(
      `parse manifest ${manifestPath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (manifest.kind !== "work_rule") throw new Error("invalid work rule kind");

  const srcPath = path.join(assetDir, manifest.entry_file);
  const destPath = path.join(args.projectDir, args.destFileName);

  if (await pathExists(destPath)) {
    if (!args.overwrite) {
      throw new Error(`target already exists: ${destPath}`);
    }
    await removePathAny(destPath);
  }

  await fs.mkdir(args.projectDir, { recursive: true });

  if (args.mode === "symlink") {
    await fs.symlink(srcPath, destPath);
  } else {
    await fs.copyFile(srcPath, destPath);
  }

  return destPath;
}
