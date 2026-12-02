import timing from "../../../public/pixel-ui/v1/motion/motion-timing.json";
import type { AvatarClass } from "@/shared/avatar/avatar-classes";
import { sceneAssetRoot } from "@/shared/scene/geometry";
import { homeActivityStorageKey, isNewerHomeActivity } from "@/shared/scene/home-activity";
import { drawFrame, loadSheet, playSceneFrames } from "@/shared/scene/sprite";
import { celebrationActive, celebrationEvent, homePrimaryEndEvent } from "../milestones/milestone-signal";
import type { ScenePlayback, SceneVariant } from "@/shared/scene/use-scene-motion";

export const homeMotion = timing.variants;
export const homeAvatarMotion = timing.avatars;

/** Avatar motion, spec §4 (Phase Avatar motion). Frames: 0–1 breath, 2 blink, 3+ class feature. */
export const avatarPlayback = {
  breathFrames: [0, 1],
  blinkFrame: 2,
  blinkIntervalMs: [3000, 6000],
  /** A blink this close to Mimiku's blink (start to start) waits until this long after Mimiku's. */
  blinkSeparationMs: 600,
  featureIntervalMs: [9000, 16000],
} as const;

const between = ([min, max]: readonly [number, number]) => min + Math.random() * (max - min);

/** Mimiku's blink schedule as the avatar sees it, on the `performance.now()` clock. */
type BlinkClock = { last: number | null; next: number | null };

function playAvatar(sheet: HTMLElement, motion: { frame_ms: number[]; feature_frames: number[] }, options: {
  mimikuBlink: BlinkClock;
  featureSuppressed: () => boolean;
}) {
  const { breathFrames, blinkFrame, blinkSeparationMs } = avatarPlayback;
  let mode: "idle" | "blink" | "feature" = "idle";
  let stopBreath: (() => void) | undefined;
  let stopFeature: (() => void) | undefined;
  let blinkTimer: ReturnType<typeof setTimeout> | undefined;
  let featureTimer: ReturnType<typeof setTimeout> | undefined;
  let blinkPending = false;
  let featurePending = false;

  function breathe(first: number) {
    const durations = breathFrames.map((_, index) => motion.frame_ms[breathFrames[(first + index) % breathFrames.length]]);
    stopBreath = playSceneFrames(durations, (index) => drawFrame(sheet, breathFrames[(first + index) % breathFrames.length]));
  }

  function backToIdle() {
    mode = "idle";
    drawFrame(sheet, breathFrames[0]);
    breathe(0);
    // Whatever waited goes after one breath frame, so the pose always passes through frame 0.
    const rest = motion.frame_ms[breathFrames[0]];
    if (blinkPending) {
      blinkPending = false;
      blinkTimer = setTimeout(tryBlink, rest);
    } else if (featurePending) {
      featurePending = false;
      featureTimer = setTimeout(tryFeature, rest);
    }
  }

  function scheduleBlink() {
    blinkTimer = setTimeout(tryBlink, between(avatarPlayback.blinkIntervalMs));
  }

  function tryBlink() {
    blinkPending = false;
    if (mode !== "idle") {
      blinkPending = true;
      return;
    }
    const now = performance.now();
    const clash = [options.mimikuBlink.last, options.mimikuBlink.next]
      .filter((at): at is number => at !== null && Math.abs(at - now) < blinkSeparationMs);
    if (clash.length) {
      blinkTimer = setTimeout(tryBlink, Math.max(...clash) + blinkSeparationMs - now);
      return;
    }
    mode = "blink";
    stopBreath?.();
    drawFrame(sheet, blinkFrame);
    blinkTimer = setTimeout(() => {
      scheduleBlink();
      backToIdle();
    }, motion.frame_ms[blinkFrame]);
  }

  function scheduleFeature() {
    featureTimer = setTimeout(tryFeature, between(avatarPlayback.featureIntervalMs));
  }

  function tryFeature() {
    featurePending = false;
    if (options.featureSuppressed()) {
      scheduleFeature();
      return;
    }
    if (mode !== "idle") {
      featurePending = true;
      return;
    }
    mode = "feature";
    stopBreath?.();
    const frames = motion.feature_frames;
    stopFeature = playSceneFrames(frames.map((frame) => motion.frame_ms[frame]), (index) => drawFrame(sheet, frames[index]), () => {
      stopFeature = undefined;
      scheduleFeature();
      backToIdle();
    });
  }

  breathe(Math.floor(Math.random() * breathFrames.length));
  scheduleBlink();
  scheduleFeature();

  return {
    /** A primary action started: end a running feature now; breathing goes on. */
    interruptFeature() {
      featurePending = false;
      if (mode !== "feature") return;
      stopFeature?.();
      stopFeature = undefined;
      scheduleFeature();
      backToIdle();
    },
    stop() {
      clearTimeout(blinkTimer);
      clearTimeout(featureTimer);
      stopBreath?.();
      stopFeature?.();
      drawFrame(sheet, 0);
    },
  };
}

export function homePlayback(context: string, activityKey: string | null, avatarClass: AvatarClass | null = null): ScenePlayback {
  let entered = false;
  let pendingLedger = false;
  const avatarSheet = (scene: HTMLElement) => avatarClass
    ? scene.querySelector<HTMLElement>('[data-home-sheet="avatar"]')
    : null;
  const avatarMotion = (variant: SceneVariant) => avatarClass ? homeAvatarMotion[variant][avatarClass] : null;
  return {
    viewport: "data-home-viewport",
    scene: "data-home-scene",
    enter(paused) {
      if (entered) return;
      entered = true;
      try {
        localStorage.removeItem(`mimic.home.latest-activity.${context}`);
        if (activityKey === null) return;
        const key = homeActivityStorageKey(context);
        const previous = localStorage.getItem(key);
        localStorage.setItem(key, activityKey);
        pendingLedger = !paused && previous !== null && isNewerHomeActivity(activityKey, previous);
      } catch {
        // The scene still works when browser storage is unavailable.
      }
    },
    load(scene, variant) {
      const cancel = (["fire", "idle", "ledger"] as const).map((name) => {
        const sheet = scene.querySelector<HTMLElement>(`[data-home-sheet="${name}"]`)!;
        return loadSheet(sheet, `${sceneAssetRoot}/${homeMotion[variant][name].asset_id}`,
          name === "ledger" ? () => sheet.dispatchEvent(new Event("scene-sheet-loaded")) : undefined);
      });
      // Only the chosen class, only the active variant: one avatar sheet per page.
      const avatar = avatarSheet(scene);
      const motion = avatarMotion(variant);
      if (avatar && motion) cancel.push(loadSheet(avatar, `${sceneAssetRoot}/${motion.asset_id}`));
      return () => cancel.forEach((unload) => unload());
    },
    play(scene, variant, reduced) {
      const { fire, idle, ledger } = homeMotion[variant];
      const fireSheet = scene.querySelector<HTMLElement>('[data-home-sheet="fire"]')!;
      const idleSheet = scene.querySelector<HTMLElement>('[data-home-sheet="idle"]')!;
      const ledgerSheet = scene.querySelector<HTMLElement>('[data-home-sheet="ledger"]')!;
      const avatarLayer = avatarSheet(scene);
      const avatarFrames = avatarMotion(variant);
      const stopFire = reduced ? undefined : playSceneFrames(fire.frame_ms, (frame) => drawFrame(fireSheet, frame));
      let stopIdle: (() => void) | undefined;
      let stopLedger: (() => void) | undefined;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const mimikuBlink: BlinkClock = { last: null, next: null };
      // Reduced motion holds frame 0 (spec §4.2): no breath, blink or feature.
      if (avatarLayer) drawFrame(avatarLayer, 0);
      const avatar = avatarLayer && avatarFrames && !reduced ? playAvatar(avatarLayer, avatarFrames, {
        mimikuBlink,
        featureSuppressed: () => timing.primary_exclusion.idle_suppressed_by.some((name) => name in scene.dataset),
      }) : undefined;

      // primary_exclusion: a milestone celebration pauses Mimiku idle and class features (spec §5.1).
      let celebrating = celebrationActive();
      let ledgerAfterCelebration = false;
      if (celebrating) scene.dataset.celebration = "";

      function holdIdle() {
        clearTimeout(timer);
        mimikuBlink.next = null;
        stopIdle?.();
        stopIdle = undefined;
        drawFrame(idleSheet, 0);
      }

      function startIdle() {
        if (reduced) return;
        if (celebrating) {
          holdIdle();
          return;
        }
        stopIdle = playSceneFrames(idle.frame_ms.slice(0, 2), (frame) => drawFrame(idleSheet, frame));
        const [min, max] = timing.playback.idle.blink_interval_ms;
        const delay = min + Math.random() * (max - min);
        mimikuBlink.next = performance.now() + delay;
        timer = setTimeout(() => {
          stopIdle?.();
          const blink = timing.playback.idle.blink_frame;
          mimikuBlink.last = performance.now();
          mimikuBlink.next = null;
          drawFrame(idleSheet, blink);
          timer = setTimeout(startIdle, idle.frame_ms[blink]);
        }, delay);
      }

      function endLedger() {
        delete scene.dataset.ledger;
        window.dispatchEvent(new Event(homePrimaryEndEvent));
        startIdle();
      }

      function startLedger() {
        pendingLedger = false;
        // Finish the current primary before starting the next one: a ledger waits for the celebration.
        if (celebrating) {
          ledgerAfterCelebration = true;
          return;
        }
        clearTimeout(timer);
        mimikuBlink.next = null;
        stopIdle?.();
        drawFrame(idleSheet, 0);
        scene.dataset.ledger = "";
        avatar?.interruptFeature();
        if (reduced) {
          drawFrame(ledgerSheet, Number(ledger.reduced_motion_final.split(" ").at(-1)));
          timer = setTimeout(endLedger, 1500);
        } else {
          stopLedger = playSceneFrames(ledger.frame_ms, (frame) => drawFrame(ledgerSheet, frame), endLedger);
        }
      }

      function onCelebration(event: Event) {
        const active = (event as CustomEvent<{ active?: boolean }>).detail?.active === true;
        if (active === celebrating) return;
        celebrating = active;
        if (active) {
          scene.dataset.celebration = "";
          avatar?.interruptFeature();
          // A running ledger finishes first; endLedger then holds idle.
          if (!("ledger" in scene.dataset)) holdIdle();
          return;
        }
        delete scene.dataset.celebration;
        if (ledgerAfterCelebration) {
          ledgerAfterCelebration = false;
          startLedger();
        } else if (!("ledger" in scene.dataset)) {
          startIdle();
        }
      }
      window.addEventListener(celebrationEvent, onCelebration);

      if (pendingLedger && ledgerSheet.hasAttribute("data-loaded")) {
        startLedger();
      } else {
        startIdle();
        if (pendingLedger) ledgerSheet.addEventListener("scene-sheet-loaded", startLedger, { once: true });
      }

      return () => {
        window.removeEventListener(celebrationEvent, onCelebration);
        delete scene.dataset.celebration;
        ledgerSheet.removeEventListener("scene-sheet-loaded", startLedger);
        clearTimeout(timer);
        stopIdle?.();
        stopLedger?.();
        stopFire?.();
        avatar?.stop();
        delete scene.dataset.ledger;
        for (const sheet of [fireSheet, idleSheet, ledgerSheet]) drawFrame(sheet, 0);
        if (avatarLayer) drawFrame(avatarLayer, 0);
      };
    },
  };
}
