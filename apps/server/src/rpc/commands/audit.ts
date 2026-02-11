import fs from "node:fs/promises";
import path from "node:path";

import type { Knex } from "knex";
import { z } from "zod";

import { buildSkillAuditSourceMd } from "../../core/audit/skillAudit.js";
import { readSkillSnapshot } from "../../core/fs/snapshot.js";
import { cloneToGitCache, normalizeRepoUrl } from "../../core/git/gitCache.js";
import { defaultBaseUrlForType } from "../../core/llm/baseUrls.js";
import { buildLlmUserPrompt } from "../../core/llm/promptBuilder.js";
import { runLlm } from "../../core/llm/runLlm.js";
import { registerRpc } from "../registry.js";

type GitSkillCandidate = {
  name: string;
  description: string | null;
  subpath: string;
};

type LlmAgentRow = {
  id: string;
  name: string;
  provider_id: string;
  model: string | null;
  prompt_md: string;
  prompt_id: string | null;
};

type LlmProviderRow = {
  id: string;
  provider_type: string;
  base_url: string | null;
  api_key_env: string | null;
  api_key: string | null;
  default_model: string | null;
};

type LlmPromptRow = {
  id: string;
  prompt_md: string;
};

function cleanYamlValue(v: string) {
  return v.trim().replace(/^['"]/, "").replace(/['"]$/, "");
}

async function parseSkillMd(skillMdPath: string): Promise<{ name: string; description: string | null } | null> {
  const text = await fs.readFile(skillMdPath, "utf8").catch(() => null);
  if (!text) return null;
  const lines = text.split(/\r?\n/);
  if (lines[0]?.trim() !== "---") return null;

  let name: string | null = null;
  let description: string | null = null;

  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const l = line.trim();
    if (l === "---") break;
    if (l.toLowerCase().startsWith("name:")) {
      name = cleanYamlValue(l.slice("name:".length));
    } else if (l.toLowerCase().startsWith("description:")) {
      description = cleanYamlValue(l.slice("description:".length));
    }
  }

  if (!name?.trim()) return null;
  return { name: name.trim(), description: description?.trim() || null };
}

function normalizeRelPath(p: string) {
  return p.split(path.sep).join(path.posix.sep);
}

async function listGitSkillCandidates(repoDir: string): Promise<GitSkillCandidate[]> {
  const out: GitSkillCandidate[] = [];

  const rootSkillMd = path.join(repoDir, "SKILL.md");
  const rootExists = await fs
    .access(rootSkillMd)
    .then(() => true)
    .catch(() => false);
  if (rootExists) {
    const parsed = await parseSkillMd(rootSkillMd);
    out.push({
      name: parsed?.name ?? "root-skill",
      description: parsed?.description ?? null,
      subpath: ".",
    });
  }

  for (const base of ["skills", "skills/.curated", "skills/.experimental", "skills/.system"]) {
    const baseDir = path.join(repoDir, ...base.split("/"));
    const stat = await fs.stat(baseDir).catch(() => null);
    if (!stat?.isDirectory()) continue;
    const entries = await fs.readdir(baseDir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const dirPath = path.join(baseDir, entry.name);
      const skillMdPath = path.join(dirPath, "SKILL.md");
      const exists = await fs
        .access(skillMdPath)
        .then(() => true)
        .catch(() => false);
      if (!exists) continue;

      const parsed = await parseSkillMd(skillMdPath);
      const rel = normalizeRelPath(path.relative(repoDir, dirPath));
      out.push({
        name: parsed?.name ?? entry.name,
        description: parsed?.description ?? null,
        subpath: rel,
      });
    }
  }

  out.sort((a, b) => a.name.localeCompare(b.name));
  const bySubpath = new Map<string, GitSkillCandidate>();
  for (const cand of out) {
    if (bySubpath.has(cand.subpath)) continue;
    bySubpath.set(cand.subpath, cand);
  }
  return Array.from(bySubpath.values());
}

export function registerAuditCommands(deps: { db: Knex }) {
  const { db } = deps;

  registerRpc("get_git_snapshot", async (args) => {
    const parsed = z.object({ repoUrl: z.string() }).strict().parse(args ?? {});
    const repoUrl = normalizeRepoUrl(parsed.repoUrl);
    if (!repoUrl) throw new Error("repoUrl is empty");
    const { repoDir } = await cloneToGitCache({ repoUrl });
    return await readSkillSnapshot({ root: repoDir, maxFiles: 2000, maxSkillMdBytes: 256 * 1024 });
  });

  registerRpc("list_git_skills_cmd", async (args): Promise<GitSkillCandidate[]> => {
    const parsed = z.object({ repoUrl: z.string() }).strict().parse(args ?? {});
    const repoUrl = normalizeRepoUrl(parsed.repoUrl);
    if (!repoUrl) throw new Error("repoUrl is empty");
    const { repoDir } = await cloneToGitCache({ repoUrl });
    return await listGitSkillCandidates(repoDir);
  });

  registerRpc("run_skill_audit", async (args) => {
    const parsed = z
      .object({
        agentId: z.string(),
        root: z.string(),
      })
      .strict()
      .parse(args ?? {});

    const root = parsed.root.trim();
    if (!root) throw new Error("root is empty");

    const agent = (await db<LlmAgentRow>("llm_agents")
      .where({ id: parsed.agentId })
      .first(
        "id",
        "name",
        "provider_id",
        "model",
        "prompt_md",
        "prompt_id",
      )) as LlmAgentRow | undefined;
    if (!agent) throw new Error(`agent not found: ${parsed.agentId}`);

    const systemPrompt = await (async () => {
      const promptId = agent.prompt_id?.trim();
      if (promptId) {
        const prompt = (await db<LlmPromptRow>("llm_prompts")
          .where({ id: promptId })
          .first("id", "prompt_md")) as Pick<LlmPromptRow, "id" | "prompt_md"> | undefined;
        if (!prompt) throw new Error(`prompt not found: ${promptId}`);
        return prompt.prompt_md;
      }
      return agent.prompt_md;
    })();

    const provider = (await db<LlmProviderRow>("llm_providers")
      .where({ id: agent.provider_id })
      .first(
        "id",
        "provider_type",
        "base_url",
        "api_key_env",
        "api_key",
        "default_model",
      )) as LlmProviderRow | undefined;
    if (!provider) throw new Error(`provider not found: ${agent.provider_id}`);

    const model =
      agent.model?.trim() ||
      provider.default_model?.trim() ||
      "";
    if (!model) {
      throw new Error("model is required (set agent.model or provider.default_model)");
    }

    const providerType = provider.provider_type.trim().toLowerCase();
    const baseUrl = provider.base_url ?? defaultBaseUrlForType(providerType);

    const apiKey = (() => {
      if (provider.api_key != null) {
        const t = provider.api_key.trim();
        return t.length ? t : null;
      }
      if (provider.api_key_env != null) {
        const envName = provider.api_key_env;
        const val = process.env[envName];
        if (val === undefined) {
          throw new Error(`missing env var: ${envName}`);
        }
        return val;
      }
      return null;
    })();

    const sourceMd = await buildSkillAuditSourceMd(root);
    const userPrompt = buildLlmUserPrompt({
      mode: "audit",
      outputKind: "skill_audit",
      sourceMd,
      analysisMd: null,
    });

    return await runLlm({
      providerType,
      baseUrl,
      apiKey,
      model,
      systemPrompt,
      userPrompt,
    });
  });
}
