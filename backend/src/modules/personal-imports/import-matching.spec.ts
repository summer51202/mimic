import { historyMatch, merchantKey, normalizeImportTitle, pickHistory, similarTitles } from './import-matching';

describe('import title matching', () => {
  it('trims and joins spaces without dropping the branch from the visible title', () => {
    expect(normalizeImportTitle('  全家便利商店-信義店  ')).toBe('全家便利商店-信義店');
    expect(normalizeImportTitle('UBER   EATS\t台北')).toBe('UBER EATS 台北');
  });

  it.each([
    ['全家便利商店-信義店', '全家便利商店'],
    ['星巴克（市府門市）', '星巴克'],
    ['Starbucks (Taipei 101)', 'starbucks'],
    ['家樂福 內湖店', '家樂福'],
    ['星巴克-市府門市', '星巴克'],
    ['7-11', '7-11'],
    ['UBER-TRIP', 'uber-trip'],
    ['UBER EATS 台北', 'ubereats台北'],
    ['ＮＥＴＦＬＩＸ', 'netflix'],
  ])('keys %s as %s', (title, key) => { expect(merchantKey(title)).toBe(key); });

  it('finds similar titles by the first four characters or containment', () => {
    expect(similarTitles('星巴克-市府門市', '星巴克 市府')).toBe(true);
    expect(similarTitles('全家便利商店-信義店', '全家便利商店 市府店')).toBe(true);
    expect(similarTitles('UBER EATS 台北', 'Uber Eats')).toBe(true);
    expect(similarTitles('全聯福利中心', '全家便利商店')).toBe(false);
    expect(similarTitles('', '全家')).toBe(false);
  });

  it('prefers the newest exact match, then the newest prefix match', () => {
    const records = [
      { title: '全家 市府店', categoryId: 'c1', tagIds: [] },
      { title: '全家便利商店', categoryId: 'c2', tagIds: ['t1'] },
      { title: '全家便利商店-信義店', categoryId: 'c3', tagIds: [] },
    ];
    expect(historyMatch('全家便利商店-松江店', '全家便利商店')).toBe('EXACT');
    expect(pickHistory('全家便利商店-松江店', records)).toEqual({ record: records[1], kind: 'EXACT' });
    expect(pickHistory('全家', records)).toEqual({ record: records[0], kind: 'EXACT' });
    expect(pickHistory('全家便利', [records[0], records[2]])).toEqual({ record: records[0], kind: 'PREFIX' });
    expect(pickHistory('全家便利商店', records, record => record.categoryId !== 'c2')).toEqual({ record: records[2], kind: 'EXACT' });
    expect(pickHistory('家樂福', records)).toBeNull();
  });
});
