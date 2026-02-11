import path from "node:path";

import { readSkillSnapshot, type SkillSnapshot } from "../fs/snapshot.js";
import { readTextFileUtf8 } from "../fs/textFiles.js";

const DEFAULT_MAX_FILES = 2000;
const DEFAULT_MAX_SKILL_MD_BYTES = 256 * 1024;
const DEFAULT_MAX_FILE_BYTES = 128 * 1024;
const DEFAULT_MAX_TOTAL_BYTES = 512 * 1024;

function buildTree(files: SkillSnapshot["files"]) {
  const lines: string[] = [];
  const seen = new Set<string>();

  for (const f of files) {
    const rel = f.rel_path.replace(/^\/+/, "").replace(/\/+$/, "");
    if (!rel) continue;
    const parts = rel.split("/").filter(Boolean);
    for (let i = 0; i < parts.length; i += 1) {
      const seg = parts[i]!;
      const key = parts.slice(0, i + 1).join("/");
      if (seen.has(key)) continue;
      seen.add(key);

      const isDir = i + 1 < parts.length;
      const indent = "  ".repeat(i);
      lines.push(`${indent}${seg}${isDir ? "/" : ""}`);
    }
  }

  return lines.join("\n");
}

function shouldIncludeFile(relPath: string) {
  const lower = relPath.trim().toLowerCase();
  if (lower.endsWith(".md") || lower.endsWith(".txt") || lower.endsWith(".toml")) {
    return true;
  }
  if (
    lower.endsWith(".yml") ||
    lower.endsWith(".yaml") ||
    lower.endsWith(".json") ||
    lower.endsWith(".sh") ||
    lower.endsWith(".bash") ||
    lower.endsWith(".zsh") ||
    lower.endsWith(".ps1") ||
    lower.endsWith(".py") ||
    lower.endsWith(".js") ||
    lower.endsWith(".ts") ||
    lower.endsWith(".jsx") ||
    lower.endsWith(".tsx") ||
    lower.endsWith(".rs") ||
    lower.endsWith(".go") ||
    lower.endsWith(".rb") ||
    lower.endsWith(".php")
  ) {
    return true;
  }

  const fileName = path.posix.basename(lower.replace(/\\/g, "/"));
  return [
    "readme",
    "license",
    "makefile",
    "dockerfile",
    "agents.md",
    "skill.md",
    "prompt.md",
  ].includes(fileName);
}

function guessCodeFenceLang(relPath: string) {
  const lower = relPath.trim().toLowerCase();
  if (lower.endsWith(".md")) return "markdown";
  if (lower.endsWith(".toml")) return "toml";
  if (lower.endsWith(".yml") || lower.endsWith(".yaml")) return "yaml";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".sh") || lower.endsWith(".bash") || lower.endsWith(".zsh")) return "bash";
  if (lower.endsWith(".ps1")) return "powershell";
  if (lower.endsWith(".py")) return "python";
  if (lower.endsWith(".ts") || lower.endsWith(".tsx")) return "typescript";
  if (lower.endsWith(".js") || lower.endsWith(".jsx")) return "javascript";
  if (lower.endsWith(".rs")) return "rust";
  if (lower.endsWith(".go")) return "go";
  if (lower.endsWith(".rb")) return "ruby";
  if (lower.endsWith(".php")) return "php";
  return "";
}

function absPathForRel(root: string, relPath: string) {
  const parts = relPath.split("/").filter(Boolean);
  return path.join(root, ...parts);
}

export async function buildSkillAuditSourceMd(root: string) {
  const snapshot = await readSkillSnapshot({
    root,
    maxFiles: DEFAULT_MAX_FILES,
    maxSkillMdBytes: DEFAULT_MAX_SKILL_MD_BYTES,
  });

  const parts: string[] = [];
  let includedBytes = 0;
  const push = (s: string) => {
    parts.push(s);
    includedBytes += Buffer.byteLength(s, "utf8");
  };

  push("# Skill Audit Input\n\n");
  push(`Root: \`${snapshot.root}\`\n\n`);

  push("## Directory Tree\n\n```text\n");
  push(buildTree(snapshot.files));
  push("\n```\n\n");

  if (snapshot.truncated) {
    push(
      `> Note: file list truncated. ${snapshot.truncated_reason ?? ""}\n\n`,
    );
  }

  if (snapshot.skill_md != null) {
    push("## File: SKILL.md\n\n```markdown\n");
    push(snapshot.skill_md.trimEnd());
    push("\n```\n\n");
  } else if (snapshot.skill_md_error != null) {
    push(`## File: SKILL.md\n\n> Failed to read SKILL.md: ${snapshot.skill_md_error.trim()}\n\n`);
  } else {
    push("## File: SKILL.md\n\n> SKILL.md not found.\n\n");
  }

  for (const f of snapshot.files) {
    if (f.rel_path === "SKILL.md") continue;
    if (!shouldIncludeFile(f.rel_path)) continue;
    if (includedBytes >= DEFAULT_MAX_TOTAL_BYTES) {
      push("> Note: remaining files omitted due to total size limit.\n");
      break;
    }

    const language = guessCodeFenceLang(f.rel_path);
    push(`## File: ${f.rel_path}\n\n\`\`\`${language}\n`);
    try {
      const p = absPathForRel(root, f.rel_path);
      const text = await readTextFileUtf8(p, DEFAULT_MAX_FILE_BYTES);
      push(text.trimEnd());
      push("\n```\n\n");
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      push(`[unreadable file: ${msg.trim()}]\n\`\`\`\n\n`);
    }
  }

  return parts.join("").trimEnd();
}
