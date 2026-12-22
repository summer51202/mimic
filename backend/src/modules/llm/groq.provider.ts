import { LlmAttempt, LlmError, LlmProvider, LlmRequest } from './llm.types';

export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
export const DEFAULT_MODEL = 'qwen/qwen3.8-27b';
export const DEFAULT_FALLBACK_MODEL = 'openai/gpt-oss-20b';
const MAX_ANSWER_TOKENS = 3000;

/** Reasoning is off (or as low as the model allows) and never part of the answer. */
function reasoning(model: string): Record<string, unknown> {
  if (model.startsWith('openai/gpt-oss')) return { reasoning_effort: 'low', include_reasoning: false };
  if (model.startsWith('qwen/qwen3')) return { reasoning_effort: 'none', reasoning_format: 'hidden' };
  return {};
}

type Outcome = { ok: true; value: unknown } | { ok: false; status: LlmAttempt['status'] };

export interface GroqOptions {
  apiKey: string;
  /** Tried in order; the next one only after a 429, a 5xx, a timeout or a network failure. */
  models: string[];
  fetch?: typeof fetch;
  onAttempt?: (attempt: LlmAttempt) => void;
}

export class GroqProvider implements LlmProvider {
  constructor(private readonly options: GroqOptions) {}

  async completeJson(request: LlmRequest): Promise<unknown> {
    let last: LlmAttempt['status'] = 'NETWORK';
    for (const model of this.options.models) {
      const outcome = await this.attempt(model, request);
      if (outcome.ok) return outcome.value;
      last = outcome.status;
      const retry = last === 'TIMEOUT' || last === 'NETWORK' || last === 429 || (typeof last === 'number' && last >= 500);
      if (!retry) break;
    }
    throw new LlmError(last === 429 ? 'LLM_QUOTA_EXHAUSTED' : 'LLM_UNAVAILABLE');
  }

  private async attempt(model: string, request: LlmRequest): Promise<Outcome> {
    const started = Date.now();
    const report = (status: LlmAttempt['status'], usage?: { prompt_tokens?: number; completion_tokens?: number }) =>
      this.options.onAttempt?.({ model, status, ms: Date.now() - started,
        promptTokens: usage?.prompt_tokens, completionTokens: usage?.completion_tokens });
    const failed = (status: LlmAttempt['status']): Outcome => ({ ok: false, status });
    try {
      const response = await (this.options.fetch ?? fetch)(GROQ_URL, {
        method: 'POST', signal: AbortSignal.timeout(request.timeoutMs),
        headers: { authorization: `Bearer ${this.options.apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model, temperature: 0, max_completion_tokens: MAX_ANSWER_TOKENS, ...reasoning(model),
          messages: [{ role: 'system', content: request.system }, { role: 'user', content: request.user }],
          response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema: request.schema } } }),
      });
      if (!response.ok) {
        await response.body?.cancel();
        report(response.status);
        return failed(response.status);
      }
      // The body is read under the same timeout.
      const body = JSON.parse(await response.text()) as { choices?: Array<{ message?: { content?: unknown } }>; usage?: object };
      const content = body.choices?.[0]?.message?.content;
      let value: unknown;
      try { value = JSON.parse(content as string); } catch { report('INVALID_ANSWER', body.usage); return failed('INVALID_ANSWER'); }
      report(response.status, body.usage);
      return { ok: true, value };
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      const status = name === 'TimeoutError' || name === 'AbortError' ? 'TIMEOUT' : name === 'SyntaxError' ? 'INVALID_ANSWER' : 'NETWORK';
      report(status);
      return failed(status);
    }
  }
}
