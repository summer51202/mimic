import { currenciesInText, numbersInText } from './text-numbers';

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
  ])('%s', (text, value, code) => expect(of(text, value)).toEqual([code]));

  it('leaves plain amounts and unclear signs alone', () => {
    expect([of('拉麵 280', 280), of('拉麵 280元', 280), of('$280', 280), of('¥280', 280), of('5 eurostar tickets', 5)]).toEqual([[null], [null], [null], [null], [null]]);
  });
  it('gives a word between two numbers to one of them', () => {
    expect([of('coffee 5 USD 100', 5), of('coffee 5 USD 100', 100)]).toEqual([['USD'], [null]]);
    expect([of('USD 5 EUR 7', 5), of('USD 5 EUR 7', 7)]).toEqual([['USD'], ['EUR']]);
    expect([of('早餐 50，咖啡 5 美金', 50), of('早餐 50，咖啡 5 美金', 5)]).toEqual([[null], ['USD']]);
    expect(of('早餐 50，咖啡 50 美金', 50)).toEqual([null, 'USD']);
  });
});
