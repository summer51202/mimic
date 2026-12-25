import { useTranslations } from "next-intl";
import { useEffect, type RefObject } from "react";

import { nextPageLine } from "@/shared/buddy/buddy-lines";
import { isBuddyShown } from "@/shared/buddy/buddy-settings";
import { createSpeech } from "@/shared/buddy/buddy-speech";
import { buddyTiming } from "@/shared/buddy/buddy-state";
import { coveredBy, isPaused } from "@/shared/buddy/mimiku-buddy";
import { drawFrame, playSceneFrames } from "@/shared/scene/sprite";

const hop = ["translateY(0)", "translateY(-8px)", "translateY(0)"].map((transform) => ({ transform }));

/**
 * Home has no floating Mimiku: the one in its scene says something at a tap, with the same bubble and a happy face.
 * Switching the floating one off in the settings makes this one silent as well.
 */
export function useHomeMimiku(stageRef: RefObject<HTMLElement | null>, speechRef: RefObject<HTMLDivElement | null>) {
  const idle = useTranslations("buddy.say")("idle");

  useEffect(() => {
    const speech = createSpeech(speechRef.current!);
    let endCheer: (() => void) | undefined;

    function cheer(layer: HTMLElement, calm: boolean) {
      endCheer?.();
      const happy = layer.querySelector<HTMLElement>("[data-home-happy]")!;
      const image = new Image();
      let stopFrames: (() => void) | undefined;
      image.onload = () => {
        // The scene is writing down a record: that goes on.
        if (layer.closest("[data-ledger]")) return;
        layer.dataset.happy = "";
        if (calm) drawFrame(happy, 0);
        else stopFrames = playSceneFrames([buddyTiming.happyFrame, buddyTiming.happyFrame], (frame) => drawFrame(happy, frame));
      };
      image.src = happy.dataset.homeHappy!;
      const timer = setTimeout(() => endCheer?.(), buddyTiming.happy);
      endCheer = () => {
        clearTimeout(timer);
        image.onload = null;
        stopFrames?.();
        delete layer.dataset.happy;
        endCheer = undefined;
      };
      if (!calm) layer.animate?.(hop, { duration: 320, easing: "steps(4)" });
    }

    function tap(event: Event) {
      if (!isBuddyShown() || document.querySelector(coveredBy)) return;
      const layer = event.currentTarget as HTMLElement;
      const calm = isPaused() || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
      speech.say(nextPageLine(idle), () => layer.getBoundingClientRect(), calm);
      cheer(layer, calm);
    }

    const listening = new AbortController();
    const passive = { signal: listening.signal, passive: true };
    for (const layer of stageRef.current!.querySelectorAll('[data-layer="mimiku"]')) layer.addEventListener("click", tap, passive);
    window.addEventListener("scroll", speech.place, passive);
    window.addEventListener("resize", speech.place, passive);
    const covers = new MutationObserver(() => { if (document.querySelector(coveredBy)) speech.hush(); });
    covers.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open", "hidden"] });
    return () => {
      listening.abort();
      covers.disconnect();
      speech.hush();
      endCheer?.();
    };
  }, [idle, stageRef, speechRef]);
}
