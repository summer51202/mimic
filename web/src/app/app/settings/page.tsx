import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SettingsForm } from "@/features/settings/settings-form";
import { getSettingsProfile } from "@/features/settings/settings-queries";
import styles from "@/features/settings/settings.module.css";
import { readMainCurrency } from "@/shared/api/money-preferences";
import { AppReadFailure } from "@/shared/ui/app-read-failure";
import { PixelFrame } from "@/shared/ui/pixel-frame";

export default async function SettingsPage() {
  const t = await getTranslations("settings");
  const log = await getTranslations("adventureLog");
  let profile;
  let mainCurrency;

  try {
    [profile, mainCurrency] = await Promise.all([getSettingsProfile(), readMainCurrency()]);
  } catch (error) {
    return <AppReadFailure error={error} />;
  }

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p>{t("kicker")}</p>
        <h1>{t("title")}</h1>
      </header>
      <PixelFrame>
        <SettingsForm profile={profile} mainCurrency={mainCurrency} />
      </PixelFrame>
      <p className={styles.adventureLog}><Link className="mimic-text-button" href="/app/adventure-log">{log("link")}</Link></p>
    </section>
  );
}
