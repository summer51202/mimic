import "server-only";

import { z } from "zod";

import { MONEY_CURRENCIES, type MoneyCurrency } from "@/shared/finance/money-currencies";

import { authenticatedServerApi } from "./authenticated-server-api";

const moneyPreferencesSchema = z.object({ main_currency: z.enum(MONEY_CURRENCIES) });

/** Null when it cannot be read, for example from an API without this endpoint: then nothing is offered that needs it. */
export async function readMainCurrency(): Promise<MoneyCurrency | null> {
  try {
    return moneyPreferencesSchema.parse(await authenticatedServerApi("/me/preferences/money", { method: "GET" })).main_currency;
  } catch {
    return null;
  }
}
