import { CATEGORY_CATALOG, TAG_CATALOG } from '../taxonomy/system-taxonomy';
import { IMPORT_KEYWORDS, matchImportKeyword } from './import-keywords';

const match = (title: string) => {
  const found = matchImportKeyword(title);
  return found ? [found.entry.category, found.entry.tags, found.keyword] : null;
};

describe('import keyword table', () => {
  it('only names system categories and system tags', () => {
    const categories = new Set(CATEGORY_CATALOG.map(term => term.systemKey));
    const tags = new Set(TAG_CATALOG.map(term => term.systemKey));
    for (const entry of IMPORT_KEYWORDS) {
      expect(categories.has(entry.category)).toBe(true);
      for (const tag of entry.tags) expect(tags.has(tag)).toBe(true);
      expect(entry.keywords.length).toBeGreaterThan(0);
      for (const keyword of entry.keywords) expect(keyword).toBe(keyword.normalize('NFKC').toLocaleLowerCase('en-US'));
    }
    expect(new Set(IMPORT_KEYWORDS.map(entry => entry.id)).size).toBe(IMPORT_KEYWORDS.length);
  });

  it.each([
    // The prototype's sample rows.
    ['全家便利商店-信義店', 'category.food', [], '全家'],
    ['UBER EATS 台北', 'category.food', ['tag.delivery'], 'UBER EATS'],
    ['台北捷運公司', 'category.transportation', ['tag.public_transit'], '捷運'],
    ['星巴克-市府門市', 'category.food', ['tag.coffee'], '星巴克'],
    ['NETFLIX.COM', 'category.subscriptions', [], 'NETFLIX'],
    ['中華電信 月租', 'category.utilities', [], '中華電信'],
    ['家樂福 內湖店', 'category.household', ['tag.supermarket'], '家樂福'],
    ['台灣大車隊', 'category.transportation', ['tag.taxi'], '台灣大車隊'],
    ['誠品書店 信義店', 'category.education', [], '誠品'],
    ['全聯福利中心', 'category.household', ['tag.supermarket'], '全聯'],
    ['台灣中油 加油站', 'category.transportation', ['tag.fuel'], '台灣中油'],
    ['繳費 國泰人壽', 'category.insurance_taxes', [], '人壽'],
    ['麥當勞 南京店', 'category.food', [], '麥當勞'],
    ['寵物公園 飼料', 'category.pets', [], '寵物'],
    // English and Japanese spellings.
    ['STARBUCKS COFFEE #123', 'category.food', ['tag.coffee'], 'STARBUCKS'],
    ['UBER *TRIP', 'category.transportation', ['tag.taxi'], 'UBER'],
    ['UberEats order', 'category.food', ['tag.delivery'], 'UberEats'],
    ['ファミリーマート 新宿店', 'category.food', [], 'ファミリーマート'],
    ['セブン-イレブン', 'category.food', [], 'セブン-イレブン'],
    ['7-ELEVEN 統一', 'category.food', [], '7-ELEVEN'],
    ['ＪＲ東日本 モバイルSuica', 'category.transportation', ['tag.public_transit'], 'JR東日本'],
    ['タクシー', 'category.transportation', ['tag.taxi'], 'タクシー'],
    ['Times Parking Shinjuku', 'category.transportation', ['tag.parking'], 'Parking'],
    ['路邊停車費', 'category.transportation', ['tag.parking'], '停車'],
    ['ENEOS 給油', 'category.transportation', ['tag.fuel'], 'ENEOS'],
    ['台電 電費', 'category.utilities', [], '台電'],
    ['Spotify P1234', 'category.subscriptions', [], 'Spotify'],
    ['APPLE.COM/BILL', 'category.subscriptions', [], 'APPLE.COM/BILL'],
    ['地價稅', 'category.insurance_taxes', [], '地價稅'],
    ['博客來網路書店', 'category.education', [], '博客來'],
    ['大樹藥局', 'category.health', [], '藥局'],
    ['〇〇クリニック', 'category.health', [], 'クリニック'],
    ['好市多 COSTCO', 'category.household', ['tag.supermarket'], '好市多'],
    ['ｃｏｆｆｅｅ ｂｅａｎ', 'category.food', ['tag.coffee'], 'coffee'],
  ])('%s', (title, category, tags, keyword) => {
    expect(match(title)).toEqual([category, tags, keyword]);
  });

  it('keeps Latin keywords whole', () => {
    expect(match('TAXI-ish')).toEqual(['category.transportation', ['tag.taxi'], 'TAXI']);
    expect(match('Taxidermy supplies')).toBeNull();
    expect(match('MY BUSINESS LUNCH')).toBeNull();
    expect(match('Okonomiyaki')).toBeNull();
  });

  it('leaves unknown titles alone', () => {
    expect(match('某某有限公司')).toBeNull();
    expect(match('')).toBeNull();
  });
});
