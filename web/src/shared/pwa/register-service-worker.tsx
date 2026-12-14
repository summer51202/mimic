"use client";

import { Serwist } from "@serwist/window";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { type FormDirtyTracker, trackFormDirty } from "./form-dirty";

import { UpdateNotice } from "./update-notice";

declare global {
  interface Window {
    serwist?: Serwist;
  }
}

const isProduction = process.env.NODE_ENV === "production";

/**
 * The "new version" notice belongs to the signed-in app only. Public pages (landing, sign-in,
 * register, features, invites…) never show it; a waiting worker there takes over on a later full load.
 */
export function showsUpdateNotice(pathname: string | null) {
  return pathname === "/app" || Boolean(pathname?.startsWith("/app/"));
}

export function shouldReloadForControllerChange(wasControlled: boolean, dirty: boolean) {
  return wasControlled && !dirty;
}

export function RegisterServiceWorker() {
  const pathname = usePathname();
  const [isUpdateWaiting, setIsUpdateWaiting] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const tracker = useRef<FormDirtyTracker | null>(null);

  // Fix round 3: only input the reader has not sent yet counts (see form-dirty.ts).
  const refreshDirtyState = useCallback(() => {
    const nextDirtyState = tracker.current?.isDirty() ?? false;

    setIsDirty(nextDirtyState);
    return nextDirtyState;
  }, []);

  useEffect(() => {
    if (!isProduction || !("serviceWorker" in navigator)) {
      return;
    }

    const dirtyTracker = trackFormDirty(document, refreshDirtyState);
    tracker.current = dirtyTracker;
    const wasControlled = Boolean(navigator.serviceWorker.controller);
    const serwist =
      window.serwist ?? new Serwist("/sw.js", { scope: "/", type: "module" });
    window.serwist = serwist;

    const onWaiting = () => {
      refreshDirtyState();
      setIsUpdateWaiting(true);
    };

    const onControlling = () => {
      const dirty = dirtyTracker.isDirty();
      if (shouldReloadForControllerChange(wasControlled, dirty)) {
        window.location.reload();
      } else if (wasControlled && dirty) {
        setIsDirty(true);
        setIsUpdateWaiting(true);
      }
    };

    serwist.addEventListener("waiting", onWaiting);
    serwist.addEventListener("controlling", onControlling);

    void serwist
      .register()
      .then((registration) => {
        if (registration?.waiting) {
          onWaiting();
        }

        return registration?.update();
      })
      .catch(() => {
        setIsUpdateWaiting(false);
      });

    return () => {
      dirtyTracker.dispose();
      tracker.current = null;
      serwist.removeEventListener("waiting", onWaiting);
      serwist.removeEventListener("controlling", onControlling);
    };
  }, [refreshDirtyState]);

  // A new page: the old page's forms are gone.
  useEffect(() => {
    refreshDirtyState();
  }, [pathname, refreshDirtyState]);

  // While the notice waits on unsent input, a form leaving the page (a dialog unmounting after a
  // successful save) also clears it.
  useEffect(() => {
    if (!isUpdateWaiting || !isDirty || typeof MutationObserver === "undefined") return;
    let frame: number | undefined;
    const observer = new MutationObserver(() => {
      if (frame !== undefined) return;
      frame = window.requestAnimationFrame(() => {
        frame = undefined;
        refreshDirtyState();
      });
    });
    observer.observe(document.body, { attributeFilter: ["open", "hidden"], attributes: true, childList: true, subtree: true });
    return () => {
      observer.disconnect();
      if (frame !== undefined) window.cancelAnimationFrame(frame);
    };
  }, [isDirty, isUpdateWaiting, refreshDirtyState]);

  const activateWaitingWorker = useCallback(() => {
    if (refreshDirtyState()) {
      return;
    }

    window.serwist?.messageSkipWaiting();
  }, [refreshDirtyState]);

  return (
    <UpdateNotice
      isDirty={isDirty}
      isVisible={isUpdateWaiting && showsUpdateNotice(pathname)}
      onUpdate={activateWaitingWorker}
    />
  );
}
