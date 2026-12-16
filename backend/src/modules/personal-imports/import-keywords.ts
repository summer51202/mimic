/**
 * Import P1 keyword table (spec §6.2): common merchants and words mapped to system categories and system tags.
 * Pure data plus a pure matcher; no database access. Entries are tried in order and the first match wins, so
 * the more specific entries (delivery before taxi, subscriptions before shopping) come first.
 *
 * Matching runs on the NFKC, lower-cased title. A keyword with Latin letters or digits must stand alone
 * (no Latin letter or digit right before or after it), so "uber" does not match "ubereats" and "tax" does not
 * match "taxi". CJK keywords match anywhere.
 */
export interface ImportKeywordEntry {
  /** A short id for tests and the reason text. */
  id: string;
  category: `category.${string}`;
  tags: Array<`tag.${string}`>;
  keywords: string[];
}

export const IMPORT_KEYWORDS: ImportKeywordEntry[] = [
  { id: 'delivery', category: 'category.food', tags: ['tag.delivery'], keywords: [
    'uber eats', 'ubereats', 'foodpanda', 'food panda', '熊貓外送', '外送', '外賣', 'deliveroo', 'doordash', 'wolt',
    '出前館', 'デリバリー', 'menu外送', 'lalamove food',
  ] },
  { id: 'subscriptions', category: 'category.subscriptions', tags: [], keywords: [
    'netflix', 'spotify', 'youtube premium', 'youtube', 'disney+', 'disney plus', 'apple.com/bill', 'apple.com', 'icloud',
    'google one', 'google storage', 'chatgpt', 'openai', 'kkbox', 'friday影音', 'line music', 'amazon prime', 'prime video',
    'hulu', 'u-next', 'nintendo online', 'playstation plus', 'xbox game pass', 'adobe', 'microsoft 365', 'dropbox',
    'notion', 'catchplay', 'abema', 'dazn', '訂閱', '月費會員', 'サブスク',
  ] },
  { id: 'coffee', category: 'category.food', tags: ['tag.coffee'], keywords: [
    '星巴克', 'starbucks', 'スターバックス', 'スタバ', '路易莎', 'louisa', '85度c', '85°c', 'cama', '伯朗', 'mr. brown',
    'ドトール', 'doutor', 'タリーズ', "tully's", 'tullys', 'blue bottle', 'コメダ', '咖啡', 'coffee', 'cafe', 'café',
    'コーヒー', 'カフェ', '珈琲',
  ] },
  { id: 'convenience', category: 'category.food', tags: [], keywords: [
    '全家', 'familymart', 'family mart', 'ファミリーマート', 'ファミマ', '7-eleven', '7-11', '7eleven', 'セブンイレブン',
    'セブン-イレブン', '統一超商', '萊爾富', 'hi-life', 'ok超商', 'ok mart', 'okmart', 'ローソン', 'lawson', 'ミニストップ',
    'ministop', '超商', '便利商店', 'コンビニ',
  ] },
  { id: 'meal', category: 'category.food', tags: [], keywords: [
    '麥當勞', "mcdonald's", 'mcdonalds', 'mcdonald', 'マクドナルド', '摩斯', 'mos burger', 'モスバーガー', '肯德基', 'kfc',
    'ケンタッキー', '漢堡王', 'burger king', '必勝客', 'pizza hut', '達美樂', "domino's", 'dominos', '吉野家', 'yoshinoya',
    'すき家', '松屋', '鼎泰豐', 'サイゼリヤ', '便當', '弁当', '餐廳', '餐飲', '小吃', '拉麵', 'ラーメン', '牛丼', '食堂',
    'restaurant', '早餐', '午餐', '晚餐',
  ] },
  { id: 'supermarket', category: 'category.household', tags: ['tag.supermarket'], keywords: [
    '全聯', 'pxmart', 'px mart', '家樂福', 'carrefour', '好市多', 'costco', 'コストコ', '美廉社', 'simple mart', '頂好',
    'wellcome', '愛買', '楓康', 'イオン', 'aeon', '西友', 'seiyu', '業務スーパー', '超市', 'supermarket', 'スーパー',
  ] },
  { id: 'public-transit', category: 'category.transportation', tags: ['tag.public_transit'], keywords: [
    '捷運', '台北捷運', 'mrt', 'metro', '台鐵', '臺鐵', '台灣鐵路', 'tra', '高鐵', '台灣高鐵', 'thsr', '公車', '客運',
    '悠遊卡', 'easycard', 'easy card', '一卡通', 'ipass', '地下鉄', '電車', 'jr東日本', 'jr西日本', 'jr', 'suica', 'pasmo',
    'icoca', '新幹線', 'バス', 'bus',
  ] },
  { id: 'taxi', category: 'category.transportation', tags: ['tag.taxi'], keywords: [
    '台灣大車隊', '大車隊', '55688', '計程車', '小黃', 'yoxi', 'line taxi', 'uber', 'lyft', 'grab', 'go taxi', 'taxi',
    'タクシー', 'go タクシー',
  ] },
  { id: 'fuel', category: 'category.transportation', tags: ['tag.fuel'], keywords: [
    '台灣中油', '中油', '台塑石油', '台亞', '全國加油', '加油站', '加油', 'gas station', 'shell', 'esso', 'eneos', '出光',
    'idemitsu', 'ガソリン', '給油',
  ] },
  { id: 'parking', category: 'category.transportation', tags: ['tag.parking'], keywords: [
    '停車', 'parking', '嘟嘟房', '俥亭', '城市車旅', '駐車', 'パーキング', 'タイムズ', 'times car',
  ] },
  { id: 'utilities', category: 'category.utilities', tags: [], keywords: [
    '中華電信', '台灣大哥大', '台哥大', 'taiwan mobile', '遠傳', 'fetnet', '亞太電信', '台灣之星', '電信', '電話費', '網路費',
    '台電', '台灣電力', '電費', '自來水', '水費', '瓦斯', '天然氣', 'docomo', 'ドコモ', 'softbank', 'ソフトバンク', '楽天モバイル',
    '東京電力', '電気代', '水道', 'ガス代', 'electricity', 'water bill', 'phone bill', 'internet bill',
  ] },
  { id: 'insurance-taxes', category: 'category.insurance_taxes', tags: [], keywords: [
    '人壽', '產險', '保險', '保費', '健保', '勞保', '國稅', '地價稅', '牌照稅', '房屋稅', '所得稅', '燃料稅', '稅',
    'insurance', 'tax', '保険', '税',
  ] },
  { id: 'books', category: 'category.education', tags: [], keywords: [
    '誠品', 'eslite', '博客來', 'books.com.tw', '金石堂', '紀伊國屋', 'kinokuniya', 'ジュンク堂', '蔦屋', 'tsutaya',
    '書店', '書局', 'bookstore', '本屋', '學費', '補習', 'tuition', 'udemy', 'coursera', 'hahow',
  ] },
  { id: 'pets', category: 'category.pets', tags: [], keywords: [
    '寵物', '飼料', '動物醫院', '獸醫', '貓砂', '毛孩', 'petco', 'pet', 'ペット', '動物病院',
  ] },
  { id: 'health', category: 'category.health', tags: [], keywords: [
    '診所', '醫院', '藥局', '牙醫', '眼科', '杏一', 'clinic', 'hospital', 'pharmacy', 'dental', 'クリニック',
    '病院', '薬局', '歯科',
  ] },
  { id: 'housing', category: 'category.housing', tags: [], keywords: [
    '房租', '租金', '管理費', 'rent', '家賃',
  ] },
  { id: 'entertainment', category: 'category.entertainment', tags: [], keywords: [
    '威秀', 'vieshow', '秀泰', '國賓影城', '電影', 'cinema', '影城', 'ktv', '錢櫃', '好樂迪', 'steam', '映画', 'カラオケ',
  ] },
  { id: 'travel', category: 'category.travel', tags: [], keywords: [
    '飯店', '旅館', '民宿', 'hotel', 'agoda', 'booking.com', 'airbnb', '航空', 'airlines', 'airways', 'ホテル',
  ] },
  { id: 'shopping', category: 'category.shopping', tags: [], keywords: [
    'momo購物', 'pchome', '蝦皮', 'shopee', 'amazon', '樂天市場', 'rakuten', 'uniqlo', 'ユニクロ', '無印良品', 'muji',
    'ikea', 'zara', 'h&m', '百貨', 'mall',
  ] },
];

const latin = /[a-z0-9]/;

export function normalizeForKeywords(title: string): string {
  return title.normalize('NFKC').toLocaleLowerCase('en-US').replace(/\s+/g, ' ').trim();
}

function findKeyword(text: string, keyword: string): number {
  if (!latin.test(keyword)) return text.indexOf(keyword);
  let from = 0;
  while (from <= text.length) {
    const at = text.indexOf(keyword, from);
    if (at < 0) return -1;
    const before = at > 0 ? text[at - 1] : '';
    const after = text[at + keyword.length] ?? '';
    const startsLatin = latin.test(keyword[0]);
    const endsLatin = latin.test(keyword[keyword.length - 1]);
    if (!(startsLatin && latin.test(before)) && !(endsLatin && latin.test(after))) return at;
    from = at + 1;
  }
  return -1;
}

export interface KeywordMatch { entry: ImportKeywordEntry; keyword: string }

/** The first entry whose keyword appears in the title, and the text that matched (as written in the title). */
export function matchImportKeyword(title: string, entries: ImportKeywordEntry[] = IMPORT_KEYWORDS): KeywordMatch | null {
  const display = title.normalize('NFKC').replace(/\s+/g, ' ').trim();
  const text = normalizeForKeywords(title);
  for (const entry of entries) {
    for (const keyword of entry.keywords) {
      const at = findKeyword(text, keyword);
      if (at < 0) continue;
      const shown = display.length === text.length ? display.slice(at, at + keyword.length) : keyword;
      return { entry, keyword: shown };
    }
  }
  return null;
}
