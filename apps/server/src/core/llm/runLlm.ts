import { STATUS_CODES } from "node:http";
import * as http from "node:http";
import * as https from "node:https";
import * as zlib from "node:zlib";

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

function sanitizeUrl(raw: string): string {
  try {
    const u = new URL(raw);
    if (u.searchParams.has("key")) u.searchParams.set("key", "***");
    return u.toString();
  } catch {
    return raw;
  }
}

function formatCause(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const anyErr = error as { code?: unknown; cause?: unknown };
  const code = typeof anyErr.code === "string" ? anyErr.code : "";
  const msg = error instanceof Error ? error.message : String(error);
  if (code) return `${msg} (${code})`;
  if (anyErr.cause) {
    const c = anyErr.cause;
    if (c instanceof Error) {
      const ccode =
        typeof (c as { code?: unknown }).code === "string"
          ? ((c as { code?: string }).code ?? "").trim()
          : "";
      return ccode ? `${c.message} (${ccode})` : c.message;
    }
    if (typeof c === "string") return c;
    try {
      return JSON.stringify(c);
    } catch {
      return String(c);
    }
  }
  return msg || null;
}

type RequestResult = {
  ok: boolean;
  status: number;
  statusText: string;
  text: string;
};

function isRetryableNetworkError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: unknown }).code;
  if (typeof code !== "string") return false;
  return [
    "ETIMEDOUT",
    "ECONNRESET",
    "ECONNREFUSED",
    "EHOSTUNREACH",
    "ENETUNREACH",
    "EAI_AGAIN",
    "ENOTFOUND",
  ].includes(code);
}

async function requestTextWithTimeout(
  rawUrl: string,
  init: { method: string; headers?: Record<string, string>; body?: string },
  timeoutMs: number,
): Promise<RequestResult> {
  const safeUrl = sanitizeUrl(rawUrl);
  const url = new URL(rawUrl);
  const lib = url.protocol === "https:" ? https : http;

  const attempts = Math.max(
    1,
    Number(process.env.SKILLS_AUDIT_LLM_HTTP_ATTEMPTS ?? "2"),
  );

  let lastError: unknown = null;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const family =
      attempt === 1
        ? 4
        : Number(process.env.SKILLS_AUDIT_LLM_HTTP_FAMILY_FALLBACK ?? "0");

    try {
      const result = await new Promise<RequestResult>((resolve, reject) => {
        let done = false;
        let timeoutId: NodeJS.Timeout;
        let req: http.ClientRequest;
        const finish = (fn: () => void) => {
          if (done) return;
          done = true;
          clearTimeout(timeoutId);
          fn();
        };

        timeoutId = setTimeout(() => {
          const err = new Error(`request timeout after ${timeoutMs}ms`) as Error & {
            code?: string;
          };
          err.code = "ETIMEDOUT";
          try {
            req?.destroy(err);
          } catch {
            // ignore destroy failures
          }
          finish(() => reject(err));
        }, timeoutMs);

        req = lib.request(
          {
            protocol: url.protocol,
            hostname: url.hostname,
            port: url.port,
            path: `${url.pathname}${url.search}`,
            method: init.method,
            headers: init.headers,
            family,
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on("data", (c: Buffer) => chunks.push(c));
            res.on("end", () => {
              const status = res.statusCode ?? 0;
              const statusText = STATUS_CODES[status] ?? "";
              const encodingRaw = res.headers["content-encoding"];
              const encoding = Array.isArray(encodingRaw)
                ? (encodingRaw[0] ?? "")
                : (encodingRaw ?? "");
              const buf = Buffer.concat(chunks);
              const decoded = (() => {
                const enc = String(encoding).trim().toLowerCase();
                if (!enc || enc === "identity") return buf;
                if (enc === "gzip") return zlib.gunzipSync(buf);
                if (enc === "deflate") return zlib.inflateSync(buf);
                if (enc === "br") return zlib.brotliDecompressSync(buf);
                return buf;
              })();
              const text = decoded.toString("utf8");
              finish(() =>
                resolve({
                  ok: status >= 200 && status < 300,
                  status,
                  statusText,
                  text,
                }),
              );
            });
          },
        );

        req.on("error", (err) => {
          finish(() => reject(err));
        });

        if (init.body != null) req.write(init.body);
        req.end();
      });

      return result;
    } catch (error) {
      lastError = error;
      if (attempt >= attempts || !isRetryableNetworkError(error)) {
        const cause = formatCause(error);
        const extra = cause ? `: ${cause}` : "";
        throw new Error(`request failed (${safeUrl})${extra}`);
      }
    }
  }

  const fallbackCause = formatCause(lastError);
  throw new Error(
    `request failed (${safeUrl})${fallbackCause ? `: ${fallbackCause}` : ""}`,
  );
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

  const resp = await requestTextWithTimeout(
    url,
    { method: "POST", headers, body: JSON.stringify(body) },
    120_000,
  );
  const text = resp.text;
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

  const resp = await requestTextWithTimeout(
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
  const text = resp.text;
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

  const resp = await requestTextWithTimeout(
    url,
    {
      method: "POST",
      headers: {
        "User-Agent": "skills-hub",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
    120_000,
  );
  const text = resp.text;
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
