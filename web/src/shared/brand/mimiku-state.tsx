"use client";

import { useEffect, useRef, type CSSProperties } from "react";

import timing from "../../../public/pixel-ui/v1/motion/motion-timing.json";
import { sceneAssetRoot } from "@/shared/scene/geometry";
import { drawFrame, playSceneFrames } from "@/shared/scene/sprite";
import type { SceneVariant } from "@/shared/scene/use-scene-motion";

import styles from "./mimiku-state.module.css";

export type MimikuStateName = "idle" | "serious" | "reminder" | "concerned" | "working";

/** One breakpoint: the native variant shown at an integer scale. The last rule has no media query. */
export type MimikuSize = {
  media?: string;
  variant: SceneVariant;
  scale: 1 | 2;
};

/** Native sizes, shared with the Home Mimiku actor and its idle sheet. */
export const mimikuNativeSize = {
  desktop: { width: 118, height: 123 },
  phone: { width: 96, height: 100 },
} as const satisfies Record<SceneVariant, { width: number; height: number }>;

const idle = timing.playback.idle;

export function mimikuStateSource(state: MimikuStateName, variant: SceneVariant) {
  return state === "idle"
    ? `${sceneAssetRoot}/${timing.variants[variant].idle.asset_id}`
    : `${sceneAssetRoot}/mimiku/state-${state}-${variant}.png`;
}

/**
 * Plays the idle sheet the way Home does: breath frames 0–1, a blink every few seconds.
 * Stops on a hidden page; reduced motion holds frame 0.
 */
function playIdle(image: HTMLElement, variant: () => SceneVariant) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let stopBreath: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function stop() {
    clearTimeout(timer);
    stopBreath?.();
    stopBreath = undefined;
    drawFrame(image, 0);
  }

  function breathe() {
    const { frame_ms } = timing.variants[variant()].idle;
    stopBreath = playSceneFrames(frame_ms.slice(0, 2), (frame) => drawFrame(image, frame));
    const [min, max] = idle.blink_interval_ms;
    timer = setTimeout(() => {
      stopBreath?.();
      drawFrame(image, idle.blink_frame);
      timer = setTimeout(breathe, frame_ms[idle.blink_frame]);
    }, min + Math.random() * (max - min));
  }

  function update() {
    stop();
    if (!document.hidden && !reduced.matches) breathe();
  }

  update();
  reduced.addEventListener("change", update);
  document.addEventListener("visibilitychange", update);
  return () => {
    reduced.removeEventListener("change", update);
    document.removeEventListener("visibilitychange", update);
    stop();
  };
}

export function MimikuState({ state, label, sizes, className }: {
  state: MimikuStateName;
  label: string;
  sizes: readonly [...MimikuSize[], MimikuSize];
  className?: string;
}) {
  const imageRef = useRef<HTMLImageElement>(null);
  const fallback = sizes[sizes.length - 1];
  const frames = state === "idle" ? timing.variants[fallback.variant].idle.frames : 1;
  const queries = sizes.map(({ media }) => media).join("|");

  useEffect(() => {
    if (state !== "idle" || typeof window.matchMedia !== "function") return;
    const media = queries.split("|").map((query, index) => ({ query, index }));
    // The active variant follows the <source> the browser picked.
    const variant = () => sizes[media.find(({ query }) => !query || window.matchMedia(query).matches)?.index ?? 0].variant;
    return playIdle(imageRef.current!, variant);
    // `sizes` is described by `queries`; a new array with the same rules keeps playing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, queries]);

  const box = ({ variant, scale }: MimikuSize) => ({
    width: mimikuNativeSize[variant].width * scale,
    height: mimikuNativeSize[variant].height * scale,
  });

  return (
    <picture className={styles.picture} data-mimiku-state={state}>
      {sizes.slice(0, -1).map((size) => (
        <source key={size.media} media={size.media} srcSet={mimikuStateSource(state, size.variant)} {...box(size)} />
      ))}
      <img
        ref={imageRef}
        alt={label}
        className={`${styles.image}${className ? ` ${className}` : ""}`}
        data-frames={frames > 1 ? frames : undefined}
        decoding="async"
        src={mimikuStateSource(state, fallback.variant)}
        style={frames > 1 ? { "--sheet-frames": frames } as CSSProperties : undefined}
        {...box(fallback)}
      />
    </picture>
  );
}
