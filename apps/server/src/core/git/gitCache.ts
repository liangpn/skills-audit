import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

function isOwnerRepo(token: string) {
  const parts = token.split("/");
  if (parts.length !== 2) return false;
  const owner = parts[0]?.trim() ?? "";
  const repo = parts[1]?.trim() ?? "";
  if (!owner || !repo) return false;
  const ok = (s: string) => /^[A-Za-z0-9_.-]+$/.test(s);
  return ok(owner) && ok(repo);
}

function stripQuotes(s: string) {
  return s.trim().replace(/^['"]/, "").replace(/['"]$/, "");
}

function normalizeGithubPath(p: string) {
  const parts = p
    .trim()
    .replace(/^\/+/, "")
    .split("/")
    .filter(Boolean);
  if (parts.length < 2) {
    return p.trim().replace(/^\/+/, "").replace(/\/+$/, "");
  }
  const owner = parts[0]?.trim() ?? "";
  const repo = (parts[1]?.trim() ?? "").replace(/\.git$/i, "");
  return `${owner}/${repo}`;
}

// Ported from `src-tauri/src/commands/mod.rs` (normalize_repo_url).
export function normalizeRepoUrl(raw: string) {
  const trimmed = stripQuotes(raw).trim();
  if (!trimmed) return "";

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  let candidate = trimmed;

  const urlToken =
    tokens.find((t) => /^(https?:\/\/|ssh:\/\/|git@)/i.test(stripQuotes(t))) ??
    tokens.find((t) => stripQuotes(t).toLowerCase().includes("github.com/")) ??
    tokens.find((t) => isOwnerRepo(stripQuotes(t))) ??
    tokens[0] ??
    "";

  candidate = stripQuotes(urlToken).trim().replace(/\/+$/, "");
  if (!candidate) return "";

  if (isOwnerRepo(candidate)) {
    return `https://github.com/${candidate}`;
  }

  if (/^github\.com\//i.test(candidate)) {
    const rest = candidate.replace(/^github\.com\//i, "");
    return `https://github.com/${normalizeGithubPath(rest)}`;
  }

  if (candidate.startsWith("git@github.com:")) {
    const rest = candidate.slice("git@github.com:".length);
    return `https://github.com/${normalizeGithubPath(rest)}`;
  }
  if (candidate.startsWith("git@github.com/")) {
    const rest = candidate.slice("git@github.com/".length);
    return `https://github.com/${normalizeGithubPath(rest)}`;
  }

  const hostPos = candidate.toLowerCase().indexOf("github.com/");
  if (hostPos >= 0) {
    const rest = candidate.slice(hostPos + "github.com/".length);
    return `https://github.com/${normalizeGithubPath(rest)}`;
  }

  return candidate;
}

function isSafeRelativePath(relPath: string) {
  if (!relPath.trim()) return false;
  if (path.isAbsolute(relPath)) return false;
  const normalized = relPath.replace(/\\/g, "/");
  if (normalized.includes("\0")) return false;
  const parts = normalized.split("/").filter(Boolean);
  if (parts.length === 0) return false;
  return parts.every((p) => p !== ".." && p !== ".");
}

export function resolveGitCacheRootDir() {
  return path.join(os.homedir(), ".skills-audit", "git-cache");
}

async function runGit(args: string[], opts?: { cwd?: string }) {
  return await new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn("git", args, {
      cwd: opts?.cwd,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (c) => {
      stdout += String(c);
    });
    child.stderr.on("data", (c) => {
      stderr += String(c);
    });
    child.on("error", (err) => reject(err));
    child.on("close", (code) => {
      if (code === 0) return resolve({ stdout, stderr });
      reject(new Error(`git ${args.join(" ")} failed (code ${code})\n${stderr.trim()}`));
    });
  });
}

async function pathExists(p: string) {
  return await fs
    .access(p)
    .then(() => true)
    .catch(() => false);
}

export async function cloneToGitCache(args: {
  repoUrl: string;
}): Promise<{ repoDir: string; head: string | null }> {
  const repoUrl = normalizeRepoUrl(args.repoUrl);
  if (!repoUrl) throw new Error("repoUrl is empty");

  const cacheRoot = resolveGitCacheRootDir();
  await fs.mkdir(cacheRoot, { recursive: true });

  const key = crypto.createHash("sha256").update(repoUrl).digest("hex").slice(0, 32);
  const repoDir = path.join(cacheRoot, key);

  const isGitRepo = await pathExists(path.join(repoDir, ".git"));

  if (!isGitRepo) {
    if (await pathExists(repoDir)) {
      await fs.rm(repoDir, { recursive: true, force: true });
    }
    await runGit(["clone", "--depth", "1", repoUrl, repoDir]);
  } else {
    // Best-effort update, matching "cached clone" semantics.
    try {
      await runGit(["-C", repoDir, "fetch", "--depth", "1", "origin"]);
      await runGit(["-C", repoDir, "reset", "--hard", "FETCH_HEAD"]);
    } catch {
      // If update fails, keep existing cached checkout.
    }
  }

  const head = await runGit(["-C", repoDir, "rev-parse", "HEAD"]).then(
    (r) => r.stdout.trim(),
    () => null,
  );

  return { repoDir, head };
}

export async function resolveRepoSubpath(args: {
  repoDir: string;
  subpath: string | null | undefined;
}) {
  const subpathRaw = args.subpath?.trim() ?? "";
  if (!subpathRaw) return args.repoDir;

  const normalized = subpathRaw.replace(/^[/\\]+/, "").replace(/[/\\]+$/, "");
  if (!isSafeRelativePath(normalized)) {
    throw new Error(`invalid subpath: ${subpathRaw}`);
  }
  return path.join(args.repoDir, normalized);
}

