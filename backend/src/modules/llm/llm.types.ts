/** Import P2 (spec §6.1). The rest of the app knows only this interface; a new vendor is a new implementation. */
export interface LlmRequest {
  system: string;
  user: string;
  /** JSON Schema of the answer. The caller checks the answer again: a provider may not enforce it. */
  schema: Record<string, unknown>;
  timeoutMs: number;
}
export interface LlmProvider {
  completeJson(request: LlmRequest): Promise<unknown>;
}

export type LlmErrorCode = 'LLM_UNAVAILABLE' | 'LLM_QUOTA_EXHAUSTED';
/** Carries a code only: never the prompt, the answer or the vendor's message. */
export class LlmError extends Error {
  constructor(readonly code: LlmErrorCode) { super(code); this.name = 'LlmError'; }
}

/** What may be logged about one call (spec §6.1): no key, prompt or answer. */
export interface LlmAttempt {
  model: string; status: number | 'TIMEOUT' | 'NETWORK' | 'INVALID_ANSWER'; ms: number;
  promptTokens?: number; completionTokens?: number;
}
