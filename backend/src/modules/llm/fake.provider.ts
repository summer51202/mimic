import { LlmError, LlmProvider, LlmRequest } from './llm.types';

/**
 * Fixed answers for tests (MIMIC_LLM_PROVIDER=fake); no network. It reads the same JSON user message the real model
 * gets. Each part between commas or full stops is one entry; every number in it is an amount part.
 * Markers in the text: [unavailable], [quota], [invalid], [wrong-amount], [slow] (waits three seconds).
 * Category: the first one offered, or none when the title says 不明 or mystery.
 * Shared spending (the schema asks for payer_text): "<name>先付", "<name> paid" or "<name>が払った" names the payer; 我, I and 私 name nobody.
 */
export class FakeProvider implements LlmProvider {
  async completeJson(request: LlmRequest): Promise<unknown> {
    const input = JSON.parse(request.user) as { today: string; categories: Array<{ id: string }>; text?: string; titles?: string[] };
    const all = input.text ?? input.titles?.join('\n') ?? '';
    if (all.includes('[unavailable]')) throw new LlmError('LLM_UNAVAILABLE');
    if (all.includes('[quota]')) throw new LlmError('LLM_QUOTA_EXHAUSTED');
    if (all.includes('[invalid]')) return { nonsense: true };
    if (all.includes('[slow]')) await new Promise(resolve => setTimeout(resolve, 3000));
    const category = (title: string) => /不明|mystery/i.test(title) ? null : input.categories[0]?.id ?? null;
    if (input.titles) return { suggestions: input.titles.map((title, index) => ({ index, category_id: category(title) })) };
    const today = input.today.slice(0, 10);
    const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    const shared = JSON.stringify(request.schema).includes('"payer_text"');
    const entries = all.replace(/\[[a-z-]+\]/g, '').split(/[，,。；;\n]/).flatMap(part => {
      const amounts = [...part.matchAll(/\d+(?:\.\d+)?/g)].map(match => Number(match[0]));
      if (!amounts.length) return [];
      const payer = shared ? /([^\s\d]+?)\s*(?:先付|付|paid|が払った)/i.exec(part.replace(/今天|昨天|today|yesterday|今日|昨日/gi, '')) : null;
      const title = (payer ? part.replace(payer[0], '') : part).replace(/\d+(?:\.\d+)?/g, '').replace(/今天|昨天|today|yesterday|今日|昨日/gi, '').replace(/\s+/g, ' ').trim();
      if (all.includes('[wrong-amount]')) amounts[0] += 1;
      const past = /昨天|昨日|yesterday/i.test(part);
      return [{ title, amount_parts: amounts, date: past ? yesterday : today, date_stated: past || /今天|今日|today/i.test(part),
        category_id: category(title), is_refund_or_income: /退款|refund|返金/i.test(part),
        ...(shared ? { payer_text: payer && !/^(我|I|私)$/i.test(payer[1]) ? payer[1] : null } : {}) }];
    });
    return { entries };
  }
}
