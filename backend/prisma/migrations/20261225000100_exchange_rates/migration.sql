-- Analysis totals in one currency (docs/superpowers/specs/2026-12-25-phase-fx-totals-design.md §2, §4).
-- Exchange rates by day (fawazahmed0/exchange-api), the days already asked for, and each user's main currency. Only adds;
-- existing users get TWD through the column default and nothing is rewritten.

-- AlterTable
ALTER TABLE "User" ADD COLUMN "main_currency" CHAR(3) NOT NULL DEFAULT 'TWD';

-- CreateTable
CREATE TABLE "exchange_rate_days" (
    "rate_date" DATE NOT NULL,
    "open" BOOLEAN NOT NULL,
    "fetched_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "exchange_rate_days_pkey" PRIMARY KEY ("rate_date")
);

-- CreateTable
CREATE TABLE "exchange_rates" (
    "rate_date" DATE NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "twd_per_unit" DECIMAL(24,12) NOT NULL,
    "source" TEXT NOT NULL,
    "fetched_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "exchange_rates_pkey" PRIMARY KEY ("rate_date","currency"),
    CONSTRAINT "exchange_rates_twd_per_unit_check" CHECK ("twd_per_unit" > 0)
);
