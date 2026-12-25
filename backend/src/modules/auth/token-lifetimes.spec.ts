import { tokenLifetime } from './token-lifetimes';

describe('token lifetimes', () => {
  const before = { ...process.env };
  afterEach(() => { process.env = { ...before }; });

  it('are the standard ones without a test value, or with one that is not a whole number of seconds', () => {
    for (const value of [undefined, '', ' ', '0', '-5', '5s', '1.5', 'abc']) {
      if (value === undefined) delete process.env.MIMIC_TEST_ACCESS_TOKEN_SECONDS; else process.env.MIMIC_TEST_ACCESS_TOKEN_SECONDS = value;
      expect(tokenLifetime('MIMIC_TEST_ACCESS_TOKEN_SECONDS', '15m')).toBe('15m');
    }
  });
  it('can be shortened outside production only', () => {
    process.env.MIMIC_TEST_ACCESS_TOKEN_SECONDS = '5'; process.env.MIMIC_TEST_REFRESH_TOKEN_SECONDS = '20';
    process.env.NODE_ENV = 'test';
    expect([tokenLifetime('MIMIC_TEST_ACCESS_TOKEN_SECONDS', '15m'), tokenLifetime('MIMIC_TEST_REFRESH_TOKEN_SECONDS', '30d')]).toEqual([5, 20]);
    process.env.NODE_ENV = 'production';
    expect([tokenLifetime('MIMIC_TEST_ACCESS_TOKEN_SECONDS', '15m'), tokenLifetime('MIMIC_TEST_REFRESH_TOKEN_SECONDS', '30d')]).toEqual(['15m', '30d']);
  });
});
