/** Internal async-scoped capability; never exposed as an MCP argument. */
import { AsyncLocalStorage } from "node:async_hooks";
const bookkeeping = new AsyncLocalStorage<object>();
export function isBookkeeping(vault: object): boolean { return bookkeeping.getStore() === vault; }
export function withBookkeeping<T>(vault: object, action: () => Promise<T>): Promise<T> {
  return bookkeeping.run(vault, action);
}
