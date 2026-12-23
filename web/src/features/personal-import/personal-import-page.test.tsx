import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@/test/render-with-intl';
import { appFetch, AppClientError } from '@/shared/api/app-fetch';
import type { ImportPageData } from './import-queries';
import { saveDraft } from './import-storage';
import { textCandidates, type TextRow } from './import-text';
import { PersonalImportPage } from './personal-import-page';

// Import P2: the sentence step and AI categories on the page, with the API mocked. Made-up entries.
vi.mock('@/shared/api/app-fetch', async original => ({ ...await original<object>(), appFetch: vi.fn() }));
const SPACE = '00000000-0000-4000-8000-000000000001';
const UNC = '20000000-0000-4000-8000-000000000016';
const FOOD = '20000000-0000-4000-8000-000000000001';
const term = (id: string, name: string) => ({ id, canonical_id: id, kind: 'CATEGORY', scope: 'SYSTEM', name, status: 'ACTIVE', version: 1 });
const data = (over: Partial<ImportPageData> = {}) => ({ space: { id: SPACE, name: '測試寶箱', currency: 'TWD', timezone: 'Asia/Taipei', status: 'ACTIVE' },
  categories: [term(UNC, '未分類'), term(FOOD, '飲食')], tags: [], ai: { available: true, used: 3, limit: 20 }, mode: 'text', ...over }) as unknown as ImportPageData;
const row = (n: number, title: string, over = {}) => ({ row: n, occurred_on: '2026-01-05', title, amount_minor: '30000', amount_parts_minor: ['30000'], category_id: UNC,
  tag_ids: [], source: 'NONE', reason_key: 'NONE', reason_params: {}, flags: [], ...over });
type Reply = unknown | Error;
let replies: Record<string, Reply[]>;
const sent = (path: string) => vi.mocked(appFetch).mock.calls.filter(call => call[0].endsWith(path)).map(call => JSON.parse(call[1].body as string));

beforeEach(() => {
  window.localStorage.clear(); window.scrollTo = vi.fn() as never; replies = {};
  vi.mocked(appFetch).mockReset().mockImplementation(async path => {
    const name = path.split('/').at(-1)!;
    if (name === 'personal-imports' && !replies[name]?.length) return { data: { batches: [] } };
    const reply = replies[name]?.shift();
    if (reply instanceof Error) throw reply;
    return { data: reply };
  });
});
afterEach(cleanup);
const write = async (text: string) => { await userEvent.type(screen.getByRole('textbox'), text); };
const submit = () => screen.getByRole('button', { name: '整理成清單' });
const ack = () => userEvent.click(screen.getByRole('button', { name: '我知道了' }));

describe('writing a sentence', () => {
  it('asks for the notice once, keeps the draft, and opens the review list', async () => {
    replies['parse-text'] = [{ usage: { used: 4, limit: 20 }, rows: [row(1, '木盒', { category_id: FOOD, source: 'AI', reason_key: 'AI', flags: ['DATE_ASSUMED'] }),
      row(2, '竹籃', { flags: ['AMOUNT_UNVERIFIED'] })] }];
    render(<PersonalImportPage data={data()} />);
    expect(screen.getByText('今天還可以用 17 次')).toBeInTheDocument();
    await write('木盒 300');
    expect(submit()).toBeDisabled();
    expect(screen.getByRole('textbox').closest('form')).toHaveAttribute('data-dirty', 'true');
    expect(window.localStorage.getItem(`mimic.importText.${SPACE}`)).toBe('木盒 300');
    await ack();
    await userEvent.click(submit());
    expect(await screen.findByText('AI 建議')).toBeInTheDocument();
    expect(screen.getByText('日期請確認')).toBeInTheDocument();
    expect(screen.getByText('金額請確認')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: '匯入「木盒」' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: '匯入「竹籃」' })).not.toBeChecked();
    expect(window.localStorage.getItem(`mimic.importText.${SPACE}`)).toBeNull();
    expect(window.localStorage.getItem('mimic.importAiNotice')).toBe('1');
    expect(sent('parse-text')[0]).toEqual({ request_id: expect.any(String), text: '木盒 300', locale: 'zh-TW' });
    replies['personal-imports'] = [new AppClientError(503, 'UPSTREAM_UNAVAILABLE')];
    await userEvent.click(screen.getByRole('button', { name: '匯入' }));
    await waitFor(() => expect(sent('personal-imports')[0]).toMatchObject({ source: { kind: 'TEXT', name: '木盒 300' }, rows: [{ title: '木盒' }] }));
  });

  it('keeps the request id for a retry and explains failures, small talk and the limit', async () => {
    window.localStorage.setItem('mimic.importAiNotice', '1');
    replies['parse-text'] = [new AppClientError(503, 'LLM_UNAVAILABLE'), { usage: { used: 4, limit: 20 }, rows: [] }, new AppClientError(429, 'AI_DAILY_LIMIT')];
    render(<PersonalImportPage data={data()} />);
    await write('你好');
    await userEvent.click(submit());
    expect(await screen.findByRole('alert')).toHaveTextContent('AI 服務暫時不能用，請稍後再試。');
    await userEvent.click(submit());
    expect(await screen.findByText(/沒有找到可以記的帳目/)).toBeInTheDocument();
    const [first, second] = sent('parse-text');
    expect(second.request_id).toBe(first.request_id);
    await write('嗎');
    await userEvent.click(submit());
    expect(await screen.findByRole('alert')).toHaveTextContent('今天的 AI 次數用完了');
    expect(sent('parse-text')[2].request_id).not.toBe(first.request_id);
    expect(submit()).toBeDisabled();
  });

  it('stays "coming soon" while AI is off, even with mode=text', () => {
    render(<PersonalImportPage data={data({ ai: { available: false, used: 0, limit: 20 } })} />);
    expect(screen.getByText('即將推出')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '開始寫' })).not.toBeInTheDocument();
  });
});

describe('AI categories in the review list', () => {
  it('fills the rows the reader has not touched, and does not ask again about the rest', async () => {
    replies['parse-text'] = [{ usage: { used: 4, limit: 20 }, rows: [row(1, '木盒'), row(2, '竹籃'), row(3, '不明物')] }];
    replies['suggest-categories'] = [{ usage: { used: 5, limit: 20 }, suggestions: [{ title: '木盒', category_id: FOOD }, { title: '不明物', category_id: null }] }];
    render(<PersonalImportPage data={data()} />);
    await write('一二三'); await ack(); await userEvent.click(submit());
    await userEvent.click(await screen.findByRole('button', { name: '修改「竹籃」' }));
    const editor = screen.getByRole('button', { name: '修改「竹籃」' }).closest('li')!;
    await userEvent.selectOptions(within(editor).getByLabelText('類別'), FOOD);
    await userEvent.selectOptions(within(editor).getByLabelText('類別'), UNC);
    await userEvent.click(screen.getByRole('button', { name: '用 AI 補類別（2 筆）' }));
    expect(await screen.findByText('AI 補了 1 筆的類別，請確認。')).toBeInTheDocument();
    expect(sent('suggest-categories')[0]).toEqual({ request_id: expect.any(String), titles: ['木盒', '不明物'], locale: 'zh-TW' });
    expect(within(screen.getByRole('checkbox', { name: '匯入「木盒」' }).closest('li')!).getByText('AI 建議')).toBeInTheDocument();
    expect(within(editor).getByText('你選的')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /用 AI 補類別/ })).not.toBeInTheDocument();
  });
});

describe('a list handed over from the expense dialog (P2.1)', () => {
  it('opens on the review list without asking the AI, and only a later visit calls it restored', async () => {
    saveDraft(SPACE, { version: 1, kind: 'TEXT', fileName: '木盒 300', encoding: 'UTF-8', candidates: textCandidates([row(1, '木盒') as TextRow, row(2, '竹籃') as TextRow], '木盒 300'),
      filter: 'all', previewFailed: false, attempt: null, fresh: true });
    const { unmount } = render(<PersonalImportPage data={data()} />);
    expect(await screen.findByRole('heading', { name: '要匯入的帳目' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: '匯入「竹籃」' })).toBeChecked();
    expect(screen.queryByText('已恢復上次還沒匯入的清單。')).not.toBeInTheDocument();
    expect(sent('parse-text')).toHaveLength(0);
    unmount();
    render(<PersonalImportPage data={data()} />);
    expect(await screen.findByText('已恢復上次還沒匯入的清單。')).toBeInTheDocument();
  });
});
