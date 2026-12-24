"use client";

import { useEffect, useRef, useState } from "react";

import timing from "../../../public/pixel-ui/v1/motion/motion-timing.json";
import { mimikuNativeSize, mimikuStateSource } from "@/shared/brand/mimiku-state";
import { sceneAssetRoot } from "@/shared/scene/geometry";

import styles from "./mimiku-buddy.module.css";

const desktopMedia = "(min-width: 768px)";
const blinkIntervalMs = [2600, 5800] as const;
const blinkMs = 130;
const blinkFrame = timing.playback.idle.blink_frame;
/** Phones get the art drawn for 64×67; the 96×100 of the scenes is too large there. */
const art = {
  desktop: { ...mimikuNativeSize.desktop, idle: mimikuStateSource("idle", "desktop") },
  small: { width: 64, height: 67, idle: `${sceneAssetRoot}/mimiku/buddy/idle-small.png` },
} as const;
type BuddyVariant = keyof typeof art;

/**
 * Mimiku keeping company in the bottom left corner. Decorative: hidden from assistive technology, never focusable.
 * Each native pixel is one CSS pixel; the canvas holds native pixels only. Nothing shows until the art has loaded.
 */
export function MimikuBuddy() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [variant, setVariant] = useState<BuddyVariant | null>(null);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(desktopMedia);
    const update = () => setVariant(media.matches ? "desktop" : "small");
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !variant) return;
    const { width, height, idle: source } = art[variant];
    let timer: ReturnType<typeof setTimeout> | undefined;

    function draw(frame: number) {
      const context = canvas!.getContext("2d");
      if (!context) return;
      context.clearRect(0, 0, width, height);
      context.drawImage(sheet, frame * width, 0, width, height, 0, 0, width, height);
      canvas!.dataset.frame = String(frame);
    }

    function idle() {
      draw(0);
      const [min, max] = blinkIntervalMs;
      timer = setTimeout(() => {
        draw(blinkFrame);
        timer = setTimeout(idle, blinkMs);
      }, min + Math.random() * (max - min));
    }

    // No timer runs on a hidden page.
    function update() {
      clearTimeout(timer);
      if (document.hidden) draw(0);
      else idle();
    }

    const sheet = new Image();
    sheet.onload = () => {
      canvas.hidden = false;
      update();
      document.addEventListener("visibilitychange", update);
    };
    sheet.src = source;
    return () => {
      sheet.onload = null;
      canvas.hidden = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [variant]);

  if (!variant) return null;
  return <canvas ref={canvasRef} aria-hidden="true" className={styles.buddy} data-mimiku-buddy={variant} height={art[variant].height} hidden width={art[variant].width} />;
}
