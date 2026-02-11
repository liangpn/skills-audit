import type { RpcHandler } from "./types.js";

const registry = new Map<string, RpcHandler>();

export function registerRpc(command: string, handler: RpcHandler) {
  registry.set(command, handler);
}

export function getRpc(command: string): RpcHandler | undefined {
  return registry.get(command);
}
