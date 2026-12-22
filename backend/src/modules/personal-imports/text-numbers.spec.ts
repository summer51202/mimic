import { numbersInText } from './text-numbers';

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
});
