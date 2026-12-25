import { currenciesInText, numbersInText, withoutCurrency } from './text-numbers';

const has = (text: string, ...values: number[]) => {
  const found = numbersInText(text);
  return values.map(value => found.has(String(value)));
};

describe('numbers in a sentence', () => {
  it.each([
    ['拉麵 280', 280], ['拉麵２８０元', 280], ['房租 12,000', 12000], ['咖啡 12.50', 12.5], ['¥1,280', 1280],
    ['拉麵兩百八', 280], ['一千二', 1200], ['三萬五', 35000], ['一百零五元', 105], ['一百二十五塊', 125], ['十五塊', 15], ['二十', 20],
    ['兩千三百四十', 2340], ['一二〇元', 120], ['壹仟貳佰', 1200], ['3千5', 3500], ['1.5萬', 15000], ['1萬2千円', 12000],
    ['千二百円', 1200], ['千円', 1000], ['taxi 2k', 2000], ['五塊', 5], ['兩千零五十', 2050], ['一萬零五百', 10500],
  ])('%s holds %d', (text, value) => expect(has(text, value)).toEqual([true]));

  it('keeps every amount of a sentence, and both readings of a comma', () => {
    expect(has('今天午餐拉麵 280，晚上全聯買牛奶 95、雞蛋 120', 280, 95, 120)).toEqual([true, true, true]);
    expect(has('牛奶95,120雞蛋', 95, 120, 95120)).toEqual([true, true, true]);
  });

  it('does not accept sums, dates, store names or unit words', () => {
    expect(has('牛奶 95、雞蛋 120', 215)).toEqual([false]);
    expect(has('12/20 拉麵 280', 20, 12, 280)).toEqual([false, false, true]);
    expect(has('12月20日和 2026-12-19 拉麵', 20, 12, 19, 2026)).toEqual([false, false, false, false]);
    expect(has('7-11 飯糰 35', 11, 35)).toEqual([false, true]);
    expect(has('百貨公司買千層蛋糕', 100, 1000)).toEqual([false, false]);
    expect(has('一百零五元', 150)).toEqual([false]);
    expect(numbersInText('沒有數字').size).toBe(0);
  });

  it('does not take 日圓 or 日幣 for a day of the month', () => {
    expect(has('拉麵 50 日圓', 50)).toEqual([true]);
    expect(has('拉麵 1200日幣', 1200)).toEqual([true]);
    expect(has('12月20日 拉麵 50 日圓', 20, 50)).toEqual([false, true]);
  });
  it('does not take 日元 for one either, but keeps the day before 元旦 and 元宵 (fix round 7)', () => {
    expect([has('午餐 80 日元', 80), has('80日元', 80), has('12月20日 拉麵 50 日元', 20, 50), has('80 日元宵夜', 80)]).toEqual([[true], [true], [false, true], [true]]);
    expect([has('12 日元旦 聚餐 300', 12, 300), has('1月1日元旦 聚餐 300', 1, 300), has('12日元宵 湯圓 60', 12, 60)]).toEqual([[false, true], [false, true], [false, true]]);
    expect(has('12 日 拉麵 80', 12, 80)).toEqual([false, true]);
  });
});

describe('the currency beside an amount', () => {
  const of = (text: string, value: number) => currenciesInText(text).get(String(value));
  it.each([
    ['咖啡 50 美金', 50, 'USD'], ['咖啡 50美元', 50, 'USD'], ['coffee 5 USD', 5, 'USD'], ['coffee US$5', 5, 'USD'], ['五十塊美金', 50, 'USD'],
    ['拉麵 980 日圓', 980, 'JPY'], ['拉麵 980日幣', 980, 'JPY'], ['ラーメン 980円', 980, 'JPY'], ['JPY 980', 980, 'JPY'],
    ['咖啡 3 歐元', 3, 'EUR'], ['EUR 3', 3, 'EUR'], ['€3.50', 3.5, 'EUR'], ['3.50 €', 3.5, 'EUR'],
    ['計程車 30 人民幣', 30, 'CNY'], ['30元人民幣', 30, 'CNY'], ['30 rmb', 30, 'CNY'], ['CNY30', 30, 'CNY'],
    ['奶茶 25 港幣', 25, 'HKD'], ['HKD 25', 25, 'HKD'], ['烤肉 2萬韓元', 20000, 'KRW'], ['KRW 20,000', 20000, 'KRW'],
    ['便當 100 台幣', 100, 'TWD'], ['新台幣 100', 100, 'TWD'], ['TWD 100', 100, 'TWD'], ['NT$100', 100, 'TWD'], ['ＮＴ＄１００', 100, 'TWD'], ['2k USD', 2000, 'USD'],
    // Fix round 6: one sentence per word of the table.
    ['飯糰 300 yen', 300, 'JPY'], ['Ramen 980 YEN', 980, 'JPY'], ['飯糰300円', 300, 'JPY'], ['拉麵 ¥980', 980, 'JPY'], ['拉麵 ￥980', 980, 'JPY'],
    ['taxi 350 NTD', 350, 'TWD'], ['ntd350 taxi', 350, 'TWD'], ['taxi NT$350', 350, 'TWD'], ['計程車 350 台幣', 350, 'TWD'],
    ['計程車 350 新台幣', 350, 'TWD'], ['計程車 350 元', 350, 'TWD'], ['計程車350元', 350, 'TWD'],
    ['coffee 5 usd', 5, 'USD'], ['coffee us$5', 5, 'USD'], ['咖啡 5 美元', 5, 'USD'], ['咖啡 5 美金', 5, 'USD'],
    // Fix round 7.
    ['80 日元', 80, 'JPY'], ['午餐 80 日元', 80, 'JPY'], ['午餐 3000日圓', 3000, 'JPY'], ['日元 3000 午餐', 3000, 'JPY'], ['80 日元宵夜', 80, 'JPY'],
    ['ticket 18 eur', 18, 'EUR'], ['ticket €18', 18, 'EUR'], ['門票 18 歐元', 18, 'EUR'],
    ['lunch 12000 krw', 12000, 'KRW'], ['lunch ₩12000', 12000, 'KRW'], ['午餐 12000 韓元', 12000, 'KRW'], ['午餐 12000 韓幣', 12000, 'KRW'],
    ['奶茶 25 hkd', 25, 'HKD'], ['奶茶 HK$25', 25, 'HKD'], ['奶茶 25 港幣', 25, 'HKD'], ['車票 30 rmb', 30, 'CNY'], ['車票 30 人民幣', 30, 'CNY'],
  ])('%s', (text, value, code) => expect(of(text, value)).toEqual([code]));

  it('leaves plain amounts and unclear signs alone', () => {
    expect([of('拉麵 280', 280), of('拉麵 280塊', 280), of('$280', 280), of('5 eurostar tickets', 5)]).toEqual([[null], [null], [null], [null]]);
  });
  it('does not find a currency inside another word', () => {
    expect([of('3 yenta tickets', 3), of('買 2 元宵', 2), of('狀元 100', 100), of('5 hkds', 5)]).toEqual([[null], [null], [null], [null]]);
  });
  it('reads a sign that currencies share as the one of the chest', () => {
    const inChest = (text: string, value: number, own: string) => currenciesInText(text, own).get(String(value));
    expect(['CNY', 'JPY', 'TWD'].map(own => inChest('拉麵 ¥980', 980, own))).toEqual([['CNY'], ['JPY'], ['JPY']]);
    expect(['CNY', 'HKD', 'TWD', 'JPY'].map(own => inChest('拉麵 98元', 98, own))).toEqual([['CNY'], ['HKD'], ['TWD'], ['TWD']]);
    expect(inChest('拉麵 98 円', 98, 'CNY')).toEqual(['JPY']);
    expect(['TWD', 'CNY'].map(own => inChest('拉麵 98 日元', 98, own))).toEqual([['JPY'], ['JPY']]);
  });
  it('gives a word between two numbers to one of them', () => {
    expect([of('coffee 5 USD 100', 5), of('coffee 5 USD 100', 100)]).toEqual([['USD'], [null]]);
    expect([of('USD 5 EUR 7', 5), of('USD 5 EUR 7', 7)]).toEqual([['USD'], ['EUR']]);
    expect([of('早餐 50，咖啡 5 美金', 50), of('早餐 50，咖啡 5 美金', 5)]).toEqual([[null], ['USD']]);
    expect(of('早餐 50，咖啡 50 美金', 50)).toEqual([null, 'USD']);
  });
});

describe('a title without its currency', () => {
  it.each([
    ['晚餐 美金', '晚餐 50 美金', '晚餐'], ['晚餐美金', '晚餐50美金', '晚餐'], ['USD coffee', 'USD 5 coffee', 'coffee'], ['coffee usd', 'coffee 5 usd', 'coffee'],
    ['Lunch ₩', 'Lunch ₩12000', 'Lunch'], ['NT$ taxi', 'NT$ 350 taxi', 'taxi'], ['計程車 元 台幣', '計程車 30元 台幣', '計程車'], ['便當元', '便當100元', '便當'],
    ['  拉麵  日圓 ', '拉麵 980 日圓', '拉麵'], ['美金', '50 美金', ''], ['晚餐USD', '晚餐USD50', '晚餐'], ['拉麵 日元', '拉麵 80 日元', '拉麵'],
  ])('%s from "%s"', (title, text, clean) => expect(withoutCurrency(title, text)).toBe(clean));
  it.each([
    ['元宵', '元宵 120'], ['狀元糕', '狀元糕 80'], ['拜狀元', '拜狀元 100'], ['換美金', '換美金 3000'], ['yenta show', 'yenta show 300'], ['Eurostar', 'Eurostar 90'],
    ['元旦聚餐', '12 日元旦聚餐 300'], ['晚餐', '晚餐 50 美金'], ['ＡＢＣ 晚餐', 'ＡＢＣ 晚餐 50'],
  ])('keeps %s', (title, text) => expect(withoutCurrency(title, text)).toBe(title));
});
