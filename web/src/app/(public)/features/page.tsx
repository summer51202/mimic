import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MimikuState, type MimikuSize } from "@/shared/brand/mimiku-state";
import styles from "@/shared/brand/hero.module.css";
import { featureKeys } from "@/shared/brand/public-copy";

/** Was 192 px wide and 144 px at ≤ 760 px: phone × 2 (200 px tall) and desktop × 1 (123 px). */
const mimikuSizes = [
  { media: "(max-width: 760px)", variant: "desktop", scale: 1 },
  { variant: "phone", scale: 2 },
] as const satisfies readonly MimikuSize[];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("landing.features");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default async function FeaturesPage() {
  const t = await getTranslations();
  return (
    <section className={styles.contentPage} aria-labelledby="features-title">
      <div className={styles.contentHero}>
        <div>
          <p className={styles.kicker}>
            {t("brand.speaker")}
          </p>
          <h1 id="features-title" className={styles.pageTitle}>
            {t("landing.features.title")}
          </h1>
          <p className={styles.pageLead}>{t("brand.tagline")}</p>
        </div>
        <MimikuState
          label={t("landing.features.alt")}
          sizes={mimikuSizes}
          state="working"
        />
      </div>

      <div className={styles.featureGrid}>
        {featureKeys.map((feature) => (
          <article className={styles.featureItem} key={feature}>
            <h2 className={styles.featureTitle}>{t(`landing.features.${feature}.title`)}</h2>
            <p className={styles.featureText}>{t(`landing.features.${feature}.body`)}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
