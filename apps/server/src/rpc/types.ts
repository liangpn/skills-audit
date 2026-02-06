export type RpcRequest = {
  command: string;
  args?: unknown;
};

export type RpcOk<T> = {
  ok: true;
  data: T;
};

export type RpcErr = {
  ok: false;
  error: { code: string; message: string; details?: unknown };
};

export type RpcResponse<T> = RpcOk<T> | RpcErr;

export type RpcHandler = (args: unknown) => Promise<unknown> | unknown;

