"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type RefObject } from "react";

import { pauseKey } from "@/shared/scene/use-scene-motion";

import { buddyArt, buddyMargin, drawBuddy, eyesOf, loadBuddyArt, type BuddyImages, type BuddyVariant } from "./buddy-art";
import { nextPageLine, takeTurn } from "./buddy-lines";
import { readBuddyPlace, recordSaved, saveBuddyPlace, speaksWhenSaved, useBuddyShown } from "./buddy-settings";
import { BuddySpeech, createSpeech, type Speech } from "./buddy-speech";
import {
  buddyClearance, createBuddy, lookNames, nextBuddyTime, standing, stepBuddy, viewBuddy, type BuddyEvent, type BuddyLayout,
} from "./buddy-state";
import styles from "./mimiku-buddy.module.css";

const desktopMedia = "(min-width: 768px)";
const calmMedia = "(prefers-reduced-motion: reduce)";
const clearanceProperty = "--mimic-buddy-clearance";
export const coveredBy = "dialog[open], [data-record-ledger-companion]:not([hidden])";
/** Lower than this much of the window: the on-screen keyboard is open. */
const keyboardHeight = 150;
/** Between the last content and Mimiku, as between it and the record button. */
const gap = 16;
/** The strip a page leaves free at its end reaches this far above the right rail's foot: with the record button, without. */
const stripOver = { button: 8, edge: 24 };
const textTypes = ["text", "search", "email", "password", "number", "tel", "url"];

interface MimikuBuddyProps {
  /** Whether the page has the floating record button. */
  quick: boolean;
  quickRef: RefObject<HTMLElement | null>;
  sideMenuRef: RefObject<HTMLElement | null>;
}

/**
 * Mimiku keeping company at the edge of the page. Decorative: hidden from assistive technology, never focusable; only
 * what it says is read out.
 * What it does is in `buddy-state.ts`; this component measures, listens, keeps one timer and draws. Each native pixel
 * is one CSS pixel. Nothing shows until all the art has loaded.
 */
export function MimikuBuddy(props: MimikuBuddyProps) {
  const shown = useBuddyShown();
  const [variant, setVariant] = useState<BuddyVariant | null>(null);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(desktopMedia);
    const update = () => setVariant(media.matches ? "desktop" : "small");
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return shown && variant ? <Buddy key={variant} variant={variant} {...props} /> : null;
}

export function isPaused() {
  try {
    return localStorage.getItem(pauseKey) === "true";
  } catch {
    return false;
  }
}

function isTextField(element: Element | null) {
  return element instanceof HTMLTextAreaElement
    || (element instanceof HTMLInputElement && textTypes.includes(element.type) && !element.readOnly);
}

function Buddy({ variant, quick, quickRef, sideMenuRef }: MimikuBuddyProps & { variant: BuddyVariant }) {
  const [images, setImages] = useState<BuddyImages | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  const { width, height } = buddyArt[variant];
  const margin = buddyMargin[variant];
  const t = useTranslations("buddy.say");
  const [idle, saved1, saved2, saved3] = [t("idle"), t("saved.1"), t("saved.2"), t("saved.3")];
  const speechRef = useRef<HTMLDivElement>(null);
  const speaker = useRef<Speech | null>(null);
  const pathname = usePathname();

  // What it was saying was about the page before.
  useEffect(() => () => speaker.current?.hush(), [pathname]);

  useEffect(() => loadBuddyArt(variant, setImages), [variant]);

  useEffect(() => {
    const root = rootRef.current!;
    const context = canvasRef.current!.getContext("2d");
    if (!images || !context) return;
    const shell = root.parentElement!;
    const speech = createSpeech(speechRef.current!);
    speaker.current = speech;
    const calmQuery = window.matchMedia(calmMedia);
    const isCalm = () => calmQuery.matches || isPaused();

    // The two rails are laid out by CSS (safe areas, the measured button) and give the room at each side.
    function measure(): BuddyLayout {
      const left = leftRef.current!.getBoundingClientRect();
      const right = rightRef.current!.getBoundingClientRect();
      const x = { left: Math.round(left.left), right: Math.round(right.right) - width };
      const bottom = { left: Math.floor(left.bottom) - height, right: Math.floor(right.bottom) - height };
      const button = quickRef.current?.getBoundingClientRect();
      // Large text can make the record button so wide that there is no room beside it.
      if (variant === "small" && button && button.width > 0 && button.left < x.left + width) bottom.left = bottom.right;
      return {
        width: document.documentElement.clientWidth, height: window.innerHeight, size: { width, height }, eyes: eyesOf(variant),
        x, bottom, top: Math.ceil(left.top), menu: variant === "desktop",
      };
    }

    let layout = measure();
    let state = createBuddy({ layout, place: readBuddyPlace(), calm: isCalm(), now: performance.now(), random: Math.random() });
    let timer: ReturnType<typeof setTimeout> | undefined;
    let drawn = "";
    let clearance = "";

    function render(now: number) {
      const view = viewBuddy(state, now);
      root.hidden = state.covered;
      root.dataset.pose = view.pose;
      root.dataset.side = state.place.side;
      root.dataset.look = view.face.sheet === "look" ? lookNames[view.face.look] : "";
      root.dataset.face = view.face.sheet;
      root.dataset.dots = view.dots ?? "";
      // On whole device pixels, or the browser smooths the art.
      const ratio = window.devicePixelRatio || 1;
      const sharp = (value: number) => Math.round(value * ratio) / ratio;
      root.style.transform = `translate(${sharp(view.x)}px, ${sharp(view.y)}px)`;
      const face = JSON.stringify(view.face);
      if (face !== drawn) {
        drawBuddy(context!, variant, images!, view.face);
        drawn = face;
      }
      // Kept while a dialog covers the page, so that the page behind it does not move.
      const strip = layout.height - layout.bottom.right - height + (rightRef.current!.dataset.quick ? stripOver.button : stripOver.edge);
      const room = `${buddyClearance(state, strip, gap)}px`;
      if (room !== clearance) {
        shell.style.setProperty(clearanceProperty, room);
        clearance = room;
      }
    }

    function speak() {
      const { said } = state;
      if (!said || (said.about === "saved" && !speaksWhenSaved())) return speech.hush();
      const line = said.about === "saved" ? takeTurn("saved", [saved1, saved2, saved3]) : nextPageLine(idle);
      speech.say(line, () => { const { x, y } = standing(state); return { left: x, top: y, width, height }; }, state.calm);
    }

    function schedule(now: number) {
      clearTimeout(timer);
      if (document.hidden) return;
      const next = nextBuddyTime(state, now);
      if (next !== null) timer = setTimeout(() => send({ type: "tick" }), Math.ceil(next - now));
    }

    function send(event: BuddyEvent) {
      const now = performance.now();
      const { place, said } = state;
      state = stepBuddy(state, event, now, Math.random());
      if (state.place !== place) saveBuddyPlace(state.place);
      render(now);
      if (state.said !== said) speak();
      schedule(now);
    }

    function isCovered() {
      if (document.querySelector(coveredBy)) return true;
      const view = window.visualViewport;
      if (view && window.innerHeight - view.height * view.scale >= keyboardHeight) return true;
      if (variant === "small") return isTextField(document.activeElement);
      // A window so low that Mimiku would stand on the menu's links.
      const links = sideMenuRef.current?.querySelector("ul")?.getBoundingClientRect();
      return state.place.side === "left" && links !== undefined && links.height > 0 && layout.bottom.left < links.bottom;
    }
    function cover() {
      const covered = isCovered();
      if (covered !== state.covered) send({ type: "cover", covered });
    }
    function resize() {
      layout = measure();
      send({ type: "layout", layout });
      speech.place();
      cover();
    }

    const pointOf = (event: PointerEvent) => ({ x: event.clientX, y: event.clientY });
    const onBuddy = (event: Event) => event.target instanceof Node && root.contains(event.target);
    function down(event: PointerEvent) {
      if (state.covered) return;
      const on = onBuddy(event);
      if (on && event.button !== 0) return;
      if (on) {
        // The page must not take this for a tap beside its menus.
        event.stopPropagation();
        root.setPointerCapture?.(event.pointerId);
      }
      send({ type: "down", on, id: event.pointerId, point: pointOf(event) });
    }
    function move(event: PointerEvent) {
      if (state.covered) return;
      if (state.press) send({ type: "move", id: event.pointerId, point: pointOf(event) });
      else if (event.pointerType === "mouse" && !onBuddy(event)) send({ type: "hover", point: pointOf(event) });
    }
    function up(event: PointerEvent) {
      if (!state.press) return;
      send({ type: "up", id: event.pointerId, point: pointOf(event) });
      // It may have come back to a menu too low for it.
      cover();
    }
    function cancel(event: PointerEvent) {
      if (state.press) send({ type: "cancel", id: event.pointerId });
    }
    const swallow = (event: Event) => event.stopPropagation();
    // Keeps the focus where it is.
    const keepFocus = (event: Event) => { event.preventDefault(); event.stopPropagation(); };
    const active = () => { if (!state.covered) send({ type: "activity" }); };
    const saved = () => send({ type: "recorded" });
    const calmChanged = () => send({ type: "calm", calm: isCalm() });
    const visibility = () => send({ type: document.hidden ? "tick" : "activity" });

    const listening = new AbortController();
    const passive = { signal: listening.signal, passive: true };
    window.addEventListener("pointerdown", down, { ...passive, capture: true });
    window.addEventListener("pointermove", move, passive);
    window.addEventListener("pointerup", up, { ...passive, capture: true });
    window.addEventListener("pointercancel", cancel, { ...passive, capture: true });
    window.addEventListener("keydown", active, passive);
    window.addEventListener("scroll", active, passive);
    window.addEventListener(recordSaved, saved, passive);
    window.addEventListener("storage", calmChanged, passive);
    window.addEventListener("resize", resize, passive);
    window.visualViewport?.addEventListener("resize", cover, passive);
    document.addEventListener("focusin", cover, passive);
    document.addEventListener("focusout", focusLeft, passive);
    document.addEventListener("visibilitychange", visibility, passive);
    calmQuery.addEventListener("change", calmChanged, passive);
    root.addEventListener("click", swallow, passive);
    root.addEventListener("mousedown", keepFocus, { signal: listening.signal });
    let left: ReturnType<typeof setTimeout> | undefined;
    // The next field gets the focus right after this event.
    function focusLeft() {
      clearTimeout(left);
      left = setTimeout(cover);
    }

    const covers = new MutationObserver(cover);
    covers.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open", "hidden"] });
    const rails = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(resize);
    // Also changes with the page: the right rail ends above the record button where there is one.
    rails?.observe(leftRef.current!);
    rails?.observe(rightRef.current!);
    send({ type: "tick" });
    cover();
    return () => {
      clearTimeout(timer);
      clearTimeout(left);
      listening.abort();
      speech.hush();
      speaker.current = null;
      covers.disconnect();
      rails?.disconnect();
      root.hidden = true;
      shell.style.removeProperty(clearanceProperty);
    };
  }, [images, variant, width, height, quickRef, sideMenuRef, idle, saved1, saved2, saved3]);

  return (
    <>
      <div aria-hidden="true" className={styles.rail} ref={leftRef} />
      <div aria-hidden="true" className={styles.rail} data-quick={quick || undefined} data-side="right" ref={rightRef} />
      <div aria-hidden="true" className={styles.buddy} data-mimiku-buddy={variant} hidden ref={rootRef} style={{ width, height }}>
        <canvas className={styles.art} height={height + margin.y} ref={canvasRef} style={{ left: -margin.x, top: -margin.y }} width={width + 2 * margin.x} />
        <span className={styles.dot} />
        <span className={styles.dot} />
      </div>
      <BuddySpeech ref={speechRef} />
    </>
  );
}
