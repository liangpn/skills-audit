type OpenAIChatCompletionResponse = {
  choices?: Array<{ message?: { content?: string | null } }>;
};

type AnthropicMessagesResponse = {
  content?: Array<{ type?: string; text?: string | null }>;
};

type GeminiGenerateContentResponse = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string | null }> };
  }>;
};

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function runOpenAiChat(args: {
  baseUrl: string;
  apiKey?: string | null;
  model: string;
  systemPrompt: string;
  userPrompt: string;
}): Promise<string> {
  const base = args.baseUrl.trim().replace(/\/+$/, "");
  const url = `${base}/chat/completions`;

  const body = {
    model: args.model,
    messages: [
      { role: "system", content: args.systemPrompt },
      { role: "user", content: args.userPrompt },
    ],
    temperature: 0.2,
  };

  const headers: Record<string, string> = {
    "User-Agent": "skills-hub",
    "Content-Type": "application/json",
  };
  if (args.apiKey != null) {
    headers.Authorization = `Bearer ${args.apiKey}`;
  }

  const resp = await fetchWithTimeout(
    url,
    { method: "POST", headers, body: JSON.stringify(body) },
    120_000,
  );
  const text = await resp.text();
  const status = `${resp.status} ${resp.statusText}`.trim();
  if (!resp.ok) {
    throw new Error(`OpenAI-compatible error (${status}): ${text}`);
  }

  let parsed: OpenAIChatCompletionResponse;
  try {
    parsed = JSON.parse(text) as OpenAIChatCompletionResponse;
  } catch (error) {
    throw new Error(
      `parse OpenAI-compatible response: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const content = parsed.choices?.[0]?.message?.content ?? "";
  if (content.trim().length === 0) {
    throw new Error("OpenAI-compatible response is empty");
  }
  return content;
}

async function runAnthropicMessages(args: {
  baseUrl: string;
  apiKey?: string | null;
  model: string;
  systemPrompt: string;
  userPrompt: string;
}): Promise<string> {
  const key = args.apiKey;
  if (!key) {
    throw new Error(
      "Anthropic API key is missing (configure provider api_key or api_key_env)",
    );
  }
  const base = args.baseUrl.trim().replace(/\/+$/, "");
  const url = `${base}/v1/messages`;

  const body = {
    model: args.model,
    max_tokens: 4096,
    system: args.systemPrompt,
    messages: [{ role: "user", content: args.userPrompt }],
    temperature: 0.2,
  };

  const resp = await fetchWithTimeout(
    url,
    {
      method: "POST",
      headers: {
        "User-Agent": "skills-hub",
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
    },
    120_000,
  );
  const text = await resp.text();
  const status = `${resp.status} ${resp.statusText}`.trim();
  if (!resp.ok) {
    throw new Error(`Anthropic error (${status}): ${text}`);
  }

  let parsed: AnthropicMessagesResponse;
  try {
    parsed = JSON.parse(text) as AnthropicMessagesResponse;
  } catch (error) {
    throw new Error(
      `parse Anthropic response: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const content =
    parsed.content?.find((b) => b.type === "text")?.text ?? "";
  if (content.trim().length === 0) {
    throw new Error("Anthropic response is empty");
  }
  return content;
}

async function runGeminiGenerateContent(args: {
  baseUrl: string;
  apiKey?: string | null;
  model: string;
  systemPrompt: string;
  userPrompt: string;
}): Promise<string> {
  const key = args.apiKey;
  if (!key) {
    throw new Error("Gemini API key is missing (configure provider api_key or api_key_env)");
  }
  const base = args.baseUrl.trim().replace(/\/+$/, "");
  const url = `${base}/v1beta/models/${args.model}:generateContent?key=${key}`;

  const merged = `${args.systemPrompt.trim()}\n\n---\n\n${args.userPrompt.trim()}`;
  const body = {
    contents: [{ parts: [{ text: merged }] }],
  };

  const resp = await fetchWithTimeout(
    url,
    {
      method: "POST",
      headers: { "User-Agent": "skills-hub", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    120_000,
  );
  const text = await resp.text();
  const status = `${resp.status} ${resp.statusText}`.trim();
  if (!resp.ok) {
    throw new Error(`Gemini error (${status}): ${text}`);
  }

  let parsed: GeminiGenerateContentResponse;
  try {
    parsed = JSON.parse(text) as GeminiGenerateContentResponse;
  } catch (error) {
    throw new Error(
      `parse Gemini response: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  let out = "";
  const parts = parsed.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    if (part.text) out += part.text;
  }
  if (out.trim().length === 0) {
    throw new Error("Gemini response is empty");
  }
  return out;
}

export async function runLlm(args: {
  providerType: string;
  baseUrl: string;
  apiKey?: string | null;
  model: string;
  systemPrompt: string;
  userPrompt: string;
}): Promise<string> {
  const providerType = args.providerType.trim().toLowerCase();
  switch (providerType) {
    case "openai":
      return await runOpenAiChat(args);
    case "anthropic":
      return await runAnthropicMessages(args);
    case "gemini":
      return await runGeminiGenerateContent(args);
    default:
      throw new Error(`unsupported provider type: ${args.providerType}`);
  }
}

