type RpcOk<T> = { ok: true; data: T };
type RpcErr = { ok: false; error: { code: string; message: string; details?: unknown } };
type RpcResponse<T> = RpcOk<T> | RpcErr;

export async function invokeRpc<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const resp = await fetch("/rpc", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command, args: args ?? {} }),
  });

  const json = (await resp.json()) as RpcResponse<T>;
  if (!json.ok) {
    throw new Error(json.error.message);
  }
  return json.data;
}

