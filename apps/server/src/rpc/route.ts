import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { getRpc } from "./registry.js";
import type { RpcErr, RpcRequest, RpcResponse } from "./types.js";

const RpcRequestSchema = z.object({
  command: z.string().min(1),
  args: z.unknown().optional(),
});

function err(code: string, message: string, details?: unknown): RpcErr {
  return { ok: false, error: { code, message, details } };
}

export function registerRpcRoute(app: FastifyInstance) {
  app.post("/rpc", async (request): Promise<RpcResponse<unknown>> => {
    const parsed = RpcRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return err("BAD_REQUEST", "Invalid RPC request.", parsed.error.flatten());
    }

    const { command, args }: RpcRequest = parsed.data;
    const handler = getRpc(command);
    if (!handler) {
      return err("NOT_FOUND", `Unknown command: ${command}`);
    }

    try {
      const data = await handler(args);
      return { ok: true, data };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      return err("INTERNAL", message);
    }
  });
}
