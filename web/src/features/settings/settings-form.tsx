"use client";

import { useLocale, useTranslations, type Messages } from "next-intl";
import { type FormEvent, useId, useRef, useState } from "react";

import { intlLocale, resolveLocale } from "@/i18n/config";

import { AppClientError, appFetch } from "@/shared/api/app-fetch";
import { setBuddyShown, setSpeaksWhenSaved, useBuddyShown, useSpeaksWhenSaved } from "@/shared/buddy/buddy-settings";
import { MONEY_CURRENCIES } from "@/shared/finance/money-currencies";
import { LanguageSettings } from "@/shared/i18n/language-switch";
import { PixelButton } from "@/shared/ui/pixel-button";
import { PixelField } from "@/shared/ui/pixel-field";
import { PixelNotice } from "@/shared/ui/pixel-notice";
import { markFormSaved } from "@/shared/pwa/form-dirty";

import { SettingsAvatar } from "./settings-avatar";
import { displayNameSchema, type SettingsProfile } from "./settings-schema";
import styles from "./settings.module.css";

interface SettingsFormProps {
  profile: SettingsProfile;
  /** Null when it could not be read: then there is nothing to choose. */
  mainCurrency?: string | null;
  onLogout?: (path: string) => void;
}

type Notice = {
  message: keyof Messages["settings"];
  variant: "error" | "success";
};

export function SettingsForm({ profile, mainCurrency = null, onLogout }: SettingsFormProps) {
  const t = useTranslations("settings");
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [currency, setCurrency] = useState(mainCurrency);
  const [savedCurrency, setSavedCurrency] = useState(mainCurrency);
  const currencyId = useId();
  const currencyNames = new Intl.DisplayNames(intlLocale(resolveLocale(useLocale())), { type: "currency" });
  const [displayNameInvalid, setDisplayNameInvalid] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const displayNameRef = useRef<HTMLInputElement>(null);
  const mimicIdRef = useRef<HTMLElement>(null);
  const buddyShown = useBuddyShown();
  const buddySpeaks = useSpeaksWhenSaved();

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;

    if (saving || loggingOut) {
      return;
    }

    const parsed = displayNameSchema.safeParse({ displayName });

    if (!parsed.success) {
      setDisplayNameInvalid(true);
      setNotice(null);
      displayNameRef.current?.focus();
      return;
    }

    setDisplayNameInvalid(false);
    setNotice(null);
    setSaving(true);

    try {
      const result = await appFetch<{ data: SettingsProfile }>("/api/app/me", {
        body: JSON.stringify({ display_name: parsed.data.displayName }),
        method: "PATCH",
      });
      setDisplayName(result.data.display_name);
      if (currency !== savedCurrency) {
        await appFetch("/api/app/me/preferences/money", { body: JSON.stringify({ main_currency: currency }), method: "PATCH" });
        setSavedCurrency(currency);
      }
      setNotice({ message: "saved", variant: "success" });
      markFormSaved(form);
    } catch (error) {
      setNotice({ message: profileErrorMessage(error), variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  async function copyMimicId() {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(profile.mimic_id);
        setNotice({ message: "copied", variant: "success" });
        return;
      } catch {
        selectMimicId();
        return;
      }
    }

    selectMimicId();
  }

  function selectMimicId() {
    const identity = mimicIdRef.current;
    const selection = window.getSelection();

    if (identity && selection) {
      const range = document.createRange();
      range.selectNodeContents(identity);
      selection.removeAllRanges();
      selection.addRange(range);
    }

    identity?.focus();
    setNotice({
      message: "selected",
      variant: "success",
    });
  }

  async function logout() {
    if (saving || loggingOut) {
      return;
    }

    setNotice(null);
    setLoggingOut(true);

    try {
      await appFetch<{ ok: true }>("/api/auth/logout", { method: "POST" });
      navigate(onLogout, "/login");
    } catch {
      setNotice({
        message: "logoutError",
        variant: "error",
      });
      setLoggingOut(false);
    }
  }

  return (
    <div className={styles.settingsContent}>
      {notice ? (
        <PixelNotice variant={notice.variant}>{t(notice.message)}</PixelNotice>
      ) : null}

      <section className={styles.identity} aria-labelledby="account-identity-title">
        <div>
          <p className={styles.kicker}>{t("identity")}</p>
          <h2 id="account-identity-title">{t("idTitle")}</h2>
          <p>{t("idHelp")}</p>
        </div>
        <div className={styles.mimicIdRow}>
          <code ref={mimicIdRef} className={styles.mimicId} tabIndex={-1}>
            {profile.mimic_id}
          </code>
          <PixelButton emphasis="secondary" onClick={copyMimicId} type="button">
            {t("copyId")}
          </PixelButton>
        </div>
      </section>

      <SettingsAvatar initialClass={profile.avatar_class} />

      <section className={styles.identity} aria-labelledby="account-profile-title">
        <h2 id="account-profile-title">{t("profileTitle")}</h2>
      <form className={styles.form} noValidate onSubmit={saveProfile}>
        <PixelField
          label={t("email")}
          name="email"
          readOnly
          value={profile.email}
        />
        <PixelField
          ref={displayNameRef}
          error={displayNameInvalid ? t("invalidDisplayName") : undefined}
          label={t("displayName")}
          maxLength={100}
          name="displayName"
          onChange={(event) => {
            setDisplayName(event.target.value);
            setDisplayNameInvalid(false);
          }}
          required
          value={displayName}
        />
        {currency !== null && (
          <div className="pixel-field">
            <label className="pixel-field__label" htmlFor={currencyId}>{t("mainCurrency")}</label>
            <select
              aria-describedby={`${currencyId}-hint`}
              className="pixel-field__input"
              id={currencyId}
              name="mainCurrency"
              onChange={(event) => setCurrency(event.target.value)}
              value={currency}
            >
              {/* The server and the browser may know a currency by slightly different names. */}
              {MONEY_CURRENCIES.map((code) => <option key={code} suppressHydrationWarning value={code}>{`${currencyNames.of(code)} (${code})`}</option>)}
            </select>
            <p className="pixel-field__description" id={`${currencyId}-hint`}>{t("mainCurrencyHint")}</p>
          </div>
        )}
        <PixelButton emphasis="primary" disabled={saving || loggingOut} type="submit">
          {t(saving ? "saving" : "save")}
        </PixelButton>
      </form>
      </section>

      <LanguageSettings className={`${styles.identity} ${styles.language}`} />

      <section className={styles.session} aria-labelledby="session-title">
        <div>
          <h2 id="session-title">{t("session")}</h2>
          <p>{t("signoutInfo")}</p>
        </div>
        <PixelButton
          disabled={saving || loggingOut}
          emphasis="danger"
          onClick={logout}
          type="button"
        >
          {t(loggingOut ? "signingOut" : "signout")}
        </PixelButton>
      </section>

      <label className={styles.buddy}>
        <input checked={buddyShown} onChange={(event) => setBuddyShown(event.target.checked)} type="checkbox" />
        {t("buddy")}
      </label>
      <label className={styles.buddy}>
        <input checked={buddySpeaks} onChange={(event) => setSpeaksWhenSaved(event.target.checked)} type="checkbox" />
        {t("buddySpeaks")}
      </label>
    </div>
  );
}

function profileErrorMessage(error: unknown): keyof Messages["settings"] {
  if (error instanceof AppClientError && error.status === 401) {
    return "expired";
  }

  return "service";
}

function navigate(onLogout: SettingsFormProps["onLogout"], path: string) {
  if (onLogout) {
    onLogout(path);
    return;
  }

  window.location.assign(path);
}
