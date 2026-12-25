import { useTranslations } from "next-intl";
import { useEffect, useRef, type RefObject } from "react";

import { nextPageLine } from "@/shared/buddy/buddy-lines";
import { isBuddyShown } from "@/shared/buddy/buddy-settings";
import { createSpeech } from "@/shared/buddy/buddy-speech";
import { buddyTiming } from "@/shared/buddy/buddy-state";
import { coveredBy, isPaused } from "@/shared/buddy/mimiku-buddy";
import { drawFrame, playSceneFrames } from "@/shared/scene/sprite";
import type { SceneVariant } from "@/shared/scene/use-scene-motion";

import { drawHomeLook, loadHomeLook } from "./home-walk-art";

const hop = ["translateY(0)", "translateY(-8px)", "translateY(0)"].map((transform) => ({ transform }));

/** What the walking avatar asks of the Mimiku in the scene (`layer`). */
export type HomeMimiku = {
  /** Says something and is happy, as at a tap. */
  greet: (layer: HTMLElement) => void;
  /** Looks in one of the directions of `lookNames`; null: back to its idle animation. */
  look: (layer: HTMLElement, variant: SceneVariant, look: number | null) => void;
};

/** The art is asked for at the first look. Until it is there, and without it, Mimiku stays in its idle animation. */
function createLook() {
  const cancels: (() => void)[] = [];
  const images = new Map<SceneVariant, HTMLImageElement | null>();
  let wanted: number | null = null;

  function show(layer: HTMLElement, variant: SceneVariant) {
    const image = images.get(variant);
    if (wanted === null || !image) {
      delete layer.dataset.looking;
      return;
    }
    if (layer.dataset.looking === String(wanted)) return;
    const context = layer.querySelector<HTMLCanvasElement>("[data-home-look]")!.getContext("2d");
    if (!context) return;
    drawHomeLook(context, variant, image, wanted);
    layer.dataset.looking = String(wanted);
  }

  function look(layer: HTMLElement, variant: SceneVariant, next: number | null) {
    wanted = next;
    if (next !== null && !images.has(variant)) {
      images.set(variant, null);
      cancels.push(loadHomeLook(variant, (image) => {
        images.set(variant, image);
        show(layer, variant);
      }));
    }
    show(layer, variant);
  }
  return { look, stop: () => cancels.forEach((cancel) => cancel()) };
}

/**
 * Home has no floating Mimiku: the one in its scene says something at a tap, with the same bubble and a happy face.
 * Switching the floating one off in the settings makes this one silent as well.
 */
export function useHomeMimiku(stageRef: RefObject<HTMLElement | null>, speechRef: RefObject<HTMLDivElement | null>) {
  const mimikuRef = useRef<HomeMimiku | null>(null);
  const idle = useTranslations("buddy.say")("idle");

  useEffect(() => {
    const speech = createSpeech(speechRef.current!);
    const { look, stop: stopLook } = createLook();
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

    function greet(layer: HTMLElement) {
      if (!isBuddyShown() || document.querySelector(coveredBy)) return;
      const calm = isPaused() || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
      speech.say(nextPageLine(idle), () => layer.getBoundingClientRect(), calm);
      cheer(layer, calm);
    }

    const tap = (event: Event) => greet(event.currentTarget as HTMLElement);
    mimikuRef.current = { greet, look };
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
      stopLook();
      mimikuRef.current = null;
    };
  }, [idle, stageRef, speechRef]);

  return mimikuRef;
}
