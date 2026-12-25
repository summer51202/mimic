/** What a main currency can be: the currencies a chest can be created in (web `money-currencies.ts`), in the same order. */
export const MONEY_CURRENCIES = ['TWD', 'USD', 'JPY', 'EUR', 'HKD', 'CNY', 'KRW', 'KWD'] as const;
export const isMoneyCurrency = (currency: string) => (MONEY_CURRENCIES as readonly string[]).includes(currency);

/**
 * The money of ISO 4217 that is in use. The rate source also lists crypto coins, metals and withdrawn currencies, some of
 * them under three letters too (ADA, BAT, SOL), so a code must be on this list to be read.
 */
const FIAT = new Set(('AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY '
  + 'COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK '
  + 'JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD '
  + 'NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL '
  + 'THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XCG XOF XPF YER ZAR ZMW ZWG').split(' '));
export const isFiat = (currency: string) => FIAT.has(currency);
