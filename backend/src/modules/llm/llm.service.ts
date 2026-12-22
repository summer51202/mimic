import { Injectable, Logger } from '@nestjs/common';
import { FakeProvider } from './fake.provider';
import { DEFAULT_FALLBACK_MODEL, DEFAULT_MODEL, GroqProvider } from './groq.provider';
import { LlmAttempt, LlmError, LlmProvider, LlmRequest } from './llm.types';

export const LLM_TIMEOUT_MS = 20_000;

/** Picks the provider from the environment (spec §6.1); null when AI is off. */
export function providerFromEnv(env: NodeJS.ProcessEnv, onAttempt?: (attempt: LlmAttempt) => void): LlmProvider | null {
  const choice = env.MIMIC_LLM_PROVIDER?.trim();
  const apiKey = env.GROQ_API_KEY?.trim();
  if (choice === 'fake') return new FakeProvider();
  if ((choice && choice !== 'groq') || !apiKey) return null;
  const models = [env.MIMIC_LLM_MODEL?.trim() || DEFAULT_MODEL, env.MIMIC_LLM_FALLBACK_MODEL?.trim() || DEFAULT_FALLBACK_MODEL];
  return new GroqProvider({ apiKey, models: [...new Set(models)], onAttempt });
}

@Injectable()
export class LlmService {
  private readonly logger = new Logger('Llm');

  private provider() {
    return providerFromEnv(process.env, attempt => {
      const line = `model=${attempt.model} status=${attempt.status} ms=${attempt.ms} ` +
        `prompt_tokens=${attempt.promptTokens ?? '-'} completion_tokens=${attempt.completionTokens ?? '-'}`;
      if (attempt.status === 200) this.logger.log(line); else this.logger.warn(line);
    });
  }

  get available(): boolean { return this.provider() !== null; }

  async completeJson(request: Omit<LlmRequest, 'timeoutMs'>): Promise<unknown> {
    const provider = this.provider();
    if (!provider) throw new LlmError('LLM_UNAVAILABLE');
    return provider.completeJson({ ...request, timeoutMs: LLM_TIMEOUT_MS });
  }
}
