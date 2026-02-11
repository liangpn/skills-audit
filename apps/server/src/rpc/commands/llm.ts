import type { Knex } from "knex";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";

import { defaultBaseUrlForType } from "../../core/llm/baseUrls.js";
import { buildLlmUserPrompt } from "../../core/llm/promptBuilder.js";
import { runLlm } from "../../core/llm/runLlm.js";
import { registerRpc } from "../registry.js";

type LlmProviderRow = {
  id: string;
  name: string;
  provider_type: string;
  base_url: string | null;
  api_key_env: string | null;
  api_key: string | null;
  default_model: string | null;
  created_at_ms: number;
  updated_at_ms: number;
};

type LlmProviderDto = Omit<LlmProviderRow, "api_key"> & {
  api_key_configured: boolean;
};

type LlmPromptRow = {
  id: string;
  name: string;
  prompt_md: string;
  created_at_ms: number;
  updated_at_ms: number;
};

type LlmAgentRow = {
  id: string;
  name: string;
  provider_id: string;
  model: string | null;
  prompt_md: string;
  prompt_id: string | null;
  created_at_ms: number;
  updated_at_ms: number;
};

function nowMs() {
  return Date.now();
}

function asTrimmedOrNull(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function providerToDto(row: LlmProviderRow): LlmProviderDto {
  const apiKeyConfigured = row.api_key?.trim().length ? true : false;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { api_key: _apiKey, ...rest } = row;
  return { ...rest, api_key_configured: apiKeyConfigured };
}

export function registerLlmCommands(deps: { db: Knex }) {
  const { db } = deps;

  registerRpc("list_llm_providers", async () => {
    const rows = (await db<LlmProviderRow>("llm_providers")
      .select(
        "id",
        "name",
        "provider_type",
        "base_url",
        "api_key_env",
        "api_key",
        "default_model",
        "created_at_ms",
        "updated_at_ms",
      )
      .orderBy("updated_at_ms", "desc")) as LlmProviderRow[];
    return rows.map(providerToDto);
  });

  registerRpc("get_llm_provider", async (args) => {
    const parsed = z
      .object({ id: z.string() })
      .strict()
      .parse(args ?? {});
    const row = (await db<LlmProviderRow>("llm_providers")
      .where({ id: parsed.id })
      .first(
        "id",
        "name",
        "provider_type",
        "base_url",
        "api_key_env",
        "api_key",
        "default_model",
        "created_at_ms",
        "updated_at_ms",
      )) as LlmProviderRow | undefined;
    if (!row) {
      throw new Error(`provider not found: ${parsed.id}`);
    }
    return providerToDto(row);
  });

  registerRpc("create_llm_provider", async (args) => {
    const parsed = z
      .object({
        name: z.string(),
        providerType: z.string(),
        baseUrl: z.string().nullable().optional(),
        apiKey: z.string().nullable().optional(),
        apiKeyEnv: z.string().nullable().optional(),
        defaultModel: z.string().nullable().optional(),
      })
      .strict()
      .parse(args ?? {});

    const name = parsed.name.trim();
    if (!name) throw new Error("provider name is empty");

    const providerType = parsed.providerType.trim().toLowerCase();
    if (providerType !== "openai" && providerType !== "anthropic" && providerType !== "gemini") {
      throw new Error(`invalid provider type: ${parsed.providerType}`);
    }

    const now = nowMs();
    const row: LlmProviderRow = {
      id: uuidv4(),
      name,
      provider_type: providerType,
      base_url: asTrimmedOrNull(parsed.baseUrl ?? null),
      api_key_env: asTrimmedOrNull(parsed.apiKeyEnv ?? null),
      api_key: asTrimmedOrNull(parsed.apiKey ?? null),
      default_model: asTrimmedOrNull(parsed.defaultModel ?? null),
      created_at_ms: now,
      updated_at_ms: now,
    };

    await db<LlmProviderRow>("llm_providers").insert(row);
    return providerToDto(row);
  });

  registerRpc("update_llm_provider", async (args) => {
    const parsed = z
      .object({
        id: z.string(),
        name: z.string(),
        providerType: z.string(),
        baseUrl: z.string().nullable().optional(),
        apiKey: z.string().nullable().optional(),
        apiKeyEnv: z.string().nullable().optional(),
        defaultModel: z.string().nullable().optional(),
      })
      .strict()
      .parse(args ?? {});

    const existing = (await db<LlmProviderRow>("llm_providers")
      .where({ id: parsed.id })
      .first(
        "id",
        "name",
        "provider_type",
        "base_url",
        "api_key_env",
        "api_key",
        "default_model",
        "created_at_ms",
        "updated_at_ms",
      )) as LlmProviderRow | undefined;
    if (!existing) throw new Error(`provider not found: ${parsed.id}`);

    const name = parsed.name.trim();
    if (!name) throw new Error("provider name is empty");

    const providerType = parsed.providerType.trim().toLowerCase();
    if (providerType !== "openai" && providerType !== "anthropic" && providerType !== "gemini") {
      throw new Error(`invalid provider type: ${parsed.providerType}`);
    }

    const apiKey =
      parsed.apiKey == null ? existing.api_key : asTrimmedOrNull(parsed.apiKey);

    const now = nowMs();
    await db<LlmProviderRow>("llm_providers")
      .where({ id: parsed.id })
      .update({
        name,
        provider_type: providerType,
        base_url: asTrimmedOrNull(parsed.baseUrl ?? null),
        api_key_env: asTrimmedOrNull(parsed.apiKeyEnv ?? null),
        api_key: apiKey,
        default_model: asTrimmedOrNull(parsed.defaultModel ?? null),
        updated_at_ms: now,
      });
  });

  registerRpc("delete_llm_provider", async (args) => {
    const parsed = z
      .object({ id: z.string() })
      .strict()
      .parse(args ?? {});
    const inUseRow = await db<LlmAgentRow>("llm_agents")
      .where({ provider_id: parsed.id })
      .count<{ count: string | number }[]>({ count: "*" });
    const count = Number(inUseRow[0]?.count ?? 0);
    if (count > 0) {
      throw new Error(`provider is in use by ${count} agents`);
    }
    await db<LlmProviderRow>("llm_providers").where({ id: parsed.id }).delete();
  });

  registerRpc("list_llm_prompts", async () => {
    return (await db<LlmPromptRow>("llm_prompts")
      .select("id", "name", "prompt_md", "created_at_ms", "updated_at_ms")
      .orderBy("updated_at_ms", "desc")) as LlmPromptRow[];
  });

  registerRpc("get_llm_prompt", async (args) => {
    const parsed = z
      .object({ id: z.string() })
      .strict()
      .parse(args ?? {});
    const row = (await db<LlmPromptRow>("llm_prompts")
      .where({ id: parsed.id })
      .first("id", "name", "prompt_md", "created_at_ms", "updated_at_ms")) as
      | LlmPromptRow
      | undefined;
    if (!row) throw new Error(`prompt not found: ${parsed.id}`);
    return row;
  });

  registerRpc("create_llm_prompt", async (args) => {
    const parsed = z
      .object({ name: z.string(), promptMd: z.string() })
      .strict()
      .parse(args ?? {});
    const name = parsed.name.trim();
    if (!name) throw new Error("prompt name is empty");
    if (!parsed.promptMd.trim()) throw new Error("prompt is empty");
    const now = nowMs();
    const row: LlmPromptRow = {
      id: uuidv4(),
      name,
      prompt_md: parsed.promptMd,
      created_at_ms: now,
      updated_at_ms: now,
    };
    await db<LlmPromptRow>("llm_prompts").insert(row);
    return row;
  });

  registerRpc("update_llm_prompt", async (args) => {
    const parsed = z
      .object({ id: z.string(), name: z.string(), promptMd: z.string() })
      .strict()
      .parse(args ?? {});
    const existing = (await db<LlmPromptRow>("llm_prompts")
      .where({ id: parsed.id })
      .first("id", "created_at_ms")) as
      | Pick<LlmPromptRow, "id" | "created_at_ms">
      | undefined;
    if (!existing) throw new Error(`prompt not found: ${parsed.id}`);
    const name = parsed.name.trim();
    if (!name) throw new Error("prompt name is empty");
    if (!parsed.promptMd.trim()) throw new Error("prompt is empty");
    const now = nowMs();
    await db<LlmPromptRow>("llm_prompts")
      .where({ id: parsed.id })
      .update({ name, prompt_md: parsed.promptMd, updated_at_ms: now });
  });

  registerRpc("delete_llm_prompt", async (args) => {
    const parsed = z
      .object({ id: z.string() })
      .strict()
      .parse(args ?? {});
    const inUseRow = await db<LlmAgentRow>("llm_agents")
      .where({ prompt_id: parsed.id })
      .count<{ count: string | number }[]>({ count: "*" });
    const count = Number(inUseRow[0]?.count ?? 0);
    if (count > 0) {
      throw new Error(`prompt is in use by ${count} agents`);
    }
    await db<LlmPromptRow>("llm_prompts").where({ id: parsed.id }).delete();
  });

  registerRpc("list_llm_agents", async () => {
    return (await db<LlmAgentRow>("llm_agents")
      .select(
        "id",
        "name",
        "provider_id",
        "model",
        "prompt_md",
        "prompt_id",
        "created_at_ms",
        "updated_at_ms",
      )
      .orderBy("updated_at_ms", "desc")) as LlmAgentRow[];
  });

  registerRpc("get_llm_agent", async (args) => {
    const parsed = z
      .object({ id: z.string() })
      .strict()
      .parse(args ?? {});
    const row = (await db<LlmAgentRow>("llm_agents")
      .where({ id: parsed.id })
      .first(
        "id",
        "name",
        "provider_id",
        "model",
        "prompt_md",
        "prompt_id",
        "created_at_ms",
        "updated_at_ms",
      )) as LlmAgentRow | undefined;
    if (!row) throw new Error(`agent not found: ${parsed.id}`);
    return row;
  });

  registerRpc("create_llm_agent", async (args) => {
    const parsed = z
      .object({
        name: z.string(),
        providerId: z.string(),
        model: z.string().nullable().optional(),
        promptId: z.string(),
      })
      .strict()
      .parse(args ?? {});

    const name = parsed.name.trim();
    if (!name) throw new Error("agent name is empty");
    if (!parsed.providerId.trim()) throw new Error("providerId is empty");

    const provider = (await db<LlmProviderRow>("llm_providers")
      .where({ id: parsed.providerId })
      .first("id")) as Pick<LlmProviderRow, "id"> | undefined;
    if (!provider) throw new Error(`provider not found: ${parsed.providerId}`);

    const promptId = parsed.promptId.trim();
    if (!promptId) throw new Error("promptId is empty");

    const prompt = (await db<LlmPromptRow>("llm_prompts")
      .where({ id: promptId })
      .first("id", "prompt_md")) as Pick<LlmPromptRow, "id" | "prompt_md"> | undefined;
    if (!prompt) throw new Error(`prompt not found: ${promptId}`);

    const now = nowMs();
    const row: LlmAgentRow = {
      id: uuidv4(),
      name,
      provider_id: parsed.providerId,
      model: asTrimmedOrNull(parsed.model ?? null),
      prompt_md: prompt.prompt_md,
      prompt_id: promptId,
      created_at_ms: now,
      updated_at_ms: now,
    };
    await db<LlmAgentRow>("llm_agents").insert(row);
    return row;
  });

  registerRpc("update_llm_agent", async (args) => {
    const parsed = z
      .object({
        id: z.string(),
        name: z.string(),
        providerId: z.string(),
        model: z.string().nullable().optional(),
        promptId: z.string(),
      })
      .strict()
      .parse(args ?? {});

    const existing = (await db<LlmAgentRow>("llm_agents")
      .where({ id: parsed.id })
      .first("id", "created_at_ms")) as Pick<LlmAgentRow, "id" | "created_at_ms"> | undefined;
    if (!existing) throw new Error(`agent not found: ${parsed.id}`);

    const name = parsed.name.trim();
    if (!name) throw new Error("agent name is empty");
    if (!parsed.providerId.trim()) throw new Error("providerId is empty");

    const provider = (await db<LlmProviderRow>("llm_providers")
      .where({ id: parsed.providerId })
      .first("id")) as Pick<LlmProviderRow, "id"> | undefined;
    if (!provider) throw new Error(`provider not found: ${parsed.providerId}`);

    const promptId = parsed.promptId.trim();
    if (!promptId) throw new Error("promptId is empty");

    const prompt = (await db<LlmPromptRow>("llm_prompts")
      .where({ id: promptId })
      .first("id", "prompt_md")) as Pick<LlmPromptRow, "id" | "prompt_md"> | undefined;
    if (!prompt) throw new Error(`prompt not found: ${promptId}`);

    const now = nowMs();
    await db<LlmAgentRow>("llm_agents")
      .where({ id: parsed.id })
      .update({
        name,
        provider_id: parsed.providerId,
        model: asTrimmedOrNull(parsed.model ?? null),
        prompt_md: prompt.prompt_md,
        prompt_id: promptId,
        updated_at_ms: now,
      });
  });

  registerRpc("delete_llm_agent", async (args) => {
    const parsed = z
      .object({ id: z.string() })
      .strict()
      .parse(args ?? {});
    await db<LlmAgentRow>("llm_agents").where({ id: parsed.id }).delete();
  });

  registerRpc("run_llm_agent", async (args) => {
    const parsed = z
      .object({
        agentId: z.string(),
        mode: z.string(),
        outputKind: z.string(),
        sourceMd: z.string(),
        analysisMd: z.string().nullable().optional(),
      })
      .strict()
      .parse(args ?? {});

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
      throw new Error(
        "model is required (set agent.model or provider.default_model)",
      );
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
        // Match Rust behavior: env var value is not trimmed.
        return val;
      }
      return null;
    })();

    const userPrompt = buildLlmUserPrompt({
      mode: parsed.mode,
      outputKind: parsed.outputKind,
      sourceMd: parsed.sourceMd,
      analysisMd: parsed.analysisMd,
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
