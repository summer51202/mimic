import { GroqProvider } from './groq.provider';
import { FakeProvider } from './fake.provider';
import { providerFromEnv } from './llm.service';
import { LlmAttempt } from './llm.types';

const request = { system: 'SYSTEM-PROMPT', user: 'USER-TEXT', schema: { type: 'object' }, timeoutMs: 50 };
const answer = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 10, completion_tokens: 5 } }));

function setup(...steps: Array<() => Promise<Response> | Response>) {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = []; const attempts: LlmAttempt[] = [];
  const fetchMock = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(init.body as string) });
    const signal = init.signal!;
    return Promise.race([steps[calls.length - 1](), new Promise<Response>((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)))]);
  }) as unknown as typeof fetch;
  const provider = new GroqProvider({ apiKey: 'KEY-VALUE', models: ['qwen/qwen3.8-27b', 'openai/gpt-oss-20b'], fetch: fetchMock, onAttempt: a => attempts.push(a) });
  return { provider, calls, attempts };
}
const status = (code: number) => () => new Response('{"error":{"message":"vendor text"}}', { status: code });

describe('GroqProvider', () => {
  it('asks the main model with a strict schema and reads the JSON', async () => {
    const { provider, calls, attempts } = setup(() => answer('{"entries":[]}'));
    expect(await provider.completeJson(request)).toEqual({ entries: [] });
    expect(calls).toHaveLength(1);
    expect(calls[0].body).toMatchObject({ model: 'qwen/qwen3.8-27b', reasoning_effort: 'none',
      response_format: { type: 'json_schema', json_schema: { strict: true, schema: request.schema } } });
    expect(attempts).toEqual([{ model: 'qwen/qwen3.8-27b', status: 200, ms: expect.any(Number), promptTokens: 10, completionTokens: 5 }]);
  });
  it.each([
    ['429', status(429)], ['503', status(503)], ['a timeout', () => new Promise<Response>(() => undefined)],
    ['a network failure', () => Promise.reject(new TypeError('fetch failed'))],
  ])('tries the fallback once after %s', async (_name, first) => {
    const { provider, calls } = setup(first, () => answer('{"ok":true}'));
    expect(await provider.completeJson(request)).toEqual({ ok: true });
    expect(calls.map(call => call.body.model)).toEqual(['qwen/qwen3.8-27b', 'openai/gpt-oss-20b']);
    expect(calls[1].body).toMatchObject({ reasoning_effort: 'low', include_reasoning: false });
  });
  it('maps the last failure to a code and keeps texts and the key out of errors and reports', async () => {
    const both429 = setup(status(429), status(429));
    await expect(both429.provider.completeJson(request)).rejects.toMatchObject({ code: 'LLM_QUOTA_EXHAUSTED' });
    const down = setup(status(429), status(500));
    const error = await down.provider.completeJson(request).catch((caught: Error) => caught);
    expect(error).toMatchObject({ code: 'LLM_UNAVAILABLE' });
    expect(JSON.stringify([down.attempts, String(error)])).not.toMatch(/KEY-VALUE|USER-TEXT|SYSTEM-PROMPT|vendor text/);
  });
  it.each([['400', status(400)], ['401', status(401)], ['an answer that is not JSON', () => answer('hello')]])('does not retry %s', async (_name, first) => {
    const { provider, calls } = setup(first, () => answer('{}'));
    await expect(provider.completeJson(request)).rejects.toMatchObject({ code: 'LLM_UNAVAILABLE' });
    expect(calls).toHaveLength(1);
  });
});

describe('providerFromEnv', () => {
  it('follows the key and the switch', () => {
    expect(providerFromEnv({})).toBeNull();
    expect(providerFromEnv({ GROQ_API_KEY: ' ' })).toBeNull();
    expect(providerFromEnv({ MIMIC_LLM_PROVIDER: 'groq' })).toBeNull();
    expect(providerFromEnv({ MIMIC_LLM_PROVIDER: 'other', GROQ_API_KEY: 'k' })).toBeNull();
    expect(providerFromEnv({ GROQ_API_KEY: 'k' })).toBeInstanceOf(GroqProvider);
    expect(providerFromEnv({ MIMIC_LLM_PROVIDER: 'fake', GROQ_API_KEY: 'k' })).toBeInstanceOf(FakeProvider);
  });
});
