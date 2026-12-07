import { afterEach, describe, expect, it } from 'vitest';
import { homeContextCookie, rememberHomeContext, resolveHomeGroup } from './home-context';

const a = '00000000-0000-4000-8000-00000000000a';
const b = '00000000-0000-4000-8000-00000000000b';
const groups = [{ id: a, status: 'active' }, { id: b, status: 'active' }];

function cookie(name: string) {
  return document.cookie.split(';').map((entry) => entry.trim()).find((entry) => entry.startsWith(`${name}=`))?.slice(name.length + 1);
}

afterEach(() => { document.cookie = `${homeContextCookie}=; Max-Age=0; Path=/`; });

describe('Home context memory (V2)', () => {
  it('opens the personal context on first use', () => {
    expect(resolveHomeGroup({ quick: false, groups })).toBeNull();
  });

  it('returns to the remembered group', () => {
    expect(resolveHomeGroup({ quick: false, homeContext: b, groups })).toBe(b);
  });

  it('returns to the personal context when that was remembered, even with groups', () => {
    expect(resolveHomeGroup({ quick: false, homeContext: 'personal', groups, quickGroup: a })).toBeNull();
  });

  it('falls back to the personal context when the remembered group is gone or no longer active', () => {
    expect(resolveHomeGroup({ quick: false, homeContext: '00000000-0000-4000-8000-0000000000ff', groups })).toBeNull();
    expect(resolveHomeGroup({ quick: false, homeContext: a, groups: [{ id: a, status: 'archived' }] })).toBeNull();
    expect(resolveHomeGroup({ quick: false, homeContext: a, groups: [] })).toBeNull();
  });

  it('lets ?group win and keeps its existing fallback', () => {
    expect(resolveHomeGroup({ urlGroup: a, quick: false, homeContext: b, groups })).toBe(a);
    expect(resolveHomeGroup({ urlGroup: 'gone', quick: false, homeContext: 'personal', groups })).toBe(a);
  });

  it('keeps quick expense on mimic_group, ignoring the Home memory', () => {
    expect(resolveHomeGroup({ quick: true, quickGroup: b, homeContext: 'personal', groups })).toBe(b);
    expect(resolveHomeGroup({ quick: true, homeContext: b, groups })).toBe(a);
    expect(resolveHomeGroup({ quick: true, groups: [] })).toBeNull();
  });

  it('remembers groups and the personal context in its own cookie', () => {
    rememberHomeContext(b);
    expect(cookie(homeContextCookie)).toBe(b);
    rememberHomeContext('personal');
    expect(cookie(homeContextCookie)).toBe('personal');
    expect(cookie('mimic_group')).toBeUndefined();
  });
});
