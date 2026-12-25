"use client";

import { useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import layout from "../../../public/pixel-ui/v1/scenes/home/layout.json";
import type { HomeCard } from "@/shared/api/home-contracts";
import type { AvatarClass } from "@/shared/avatar/avatar-classes";
import { boxStyle, layersWithArchitecture, sceneAssetRoot } from "@/shared/scene/geometry";
import { BuddySpeech } from "@/shared/buddy/buddy-speech";
import { ScenePauseButton } from "@/shared/scene/scene-pause-button";
import { useSceneMotion, type SceneVariant } from "@/shared/scene/use-scene-motion";
import { PixelDialogue } from "@/shared/ui/pixel-dialogue";
import { QuickExpense } from "../quick-expense/quick-expense";
import type { QuickExpenseContext } from "../quick-expense/quick-expense-sections";
import { useHomeMimiku } from "./home-mimiku";
import { homeAvatarMotion, homeMotion, homePlayback } from "./home-scene-motion";
import { useHomeWalk } from "./use-home-walk";
import styles from "./home-scene.module.css";

const desktopVariant = layout.desktop;
const phoneVariant = layout.phone;
const dimensions = Object.fromEntries(Object.entries(layout).flatMap(([variant, scene]) => {
  const [x, y, width] = scene.safeZones.card;
  const [, dialogueY, , dialogueHeight] = scene.safeZones.dialogue;
  return Object.entries({
    width: scene.width, height: scene.height, "card-x": x, "card-y": y,
    "card-width": width, "dialogue-y": dialogueY, "dialogue-height": dialogueHeight,
  }).map(([key, value]) => [`--${variant}-${key}`, `${value}px`]);
})) as CSSProperties;

function HomeRoom({ variant, avatarClass }: { variant: SceneVariant; avatarClass: AvatarClass | null }) {
  const t = useTranslations();
  const scene = layout[variant];
  // The keys move the avatar while the desktop scene has the focus (use-home-walk.ts). What is drawn stays hidden.
  const focusable = variant === "desktop" && avatarClass ? { tabIndex: 0, role: "group", "aria-label": t("nav.home") } : { "aria-hidden": true };
  return <div data-home-viewport={variant} className={styles.viewport} {...focusable}>
    <div data-home-scene={variant} className={styles.scene} aria-hidden="true" style={{ width: scene.width, height: scene.height }}>
      {avatarClass && <div data-layer="avatar" data-avatar-class={avatarClass}
        className={`${styles.layer} ${styles.avatar}`}
        style={{ ...boxStyle(scene.avatarSlots[avatarClass]), zIndex: scene.avatarSlots[avatarClass].depth }}>
        <div className={styles.sheet} data-home-sheet="avatar" style={{
          "--sheet-frames": homeAvatarMotion[variant][avatarClass].frames,
          backgroundImage: `url(${sceneAssetRoot}/${homeAvatarMotion[variant][avatarClass].asset_id})`,
        } as CSSProperties} />
        {/* Shown while it walks, and not loaded before. */}
        <div className={styles.walk} data-home-walk="" />
      </div>}
      {layersWithArchitecture(scene).map((layer) => {
        const sheets = layer.id === "mimiku" ? ["idle", "ledger"] as const
          : layer.id === "fire" ? ["fire"] as const : [];
        return <div key={layer.id} data-layer={layer.id} className={styles.layer} style={{
          ...boxStyle(layer),
          zIndex: layer.depth,
          backgroundImage: `url(${sceneAssetRoot}/${layer.asset_id})`,
        }}>
          {sheets.map((name) => <div key={name} className={styles.sheet} data-home-sheet={name} style={{
            "--sheet-frames": homeMotion[variant][name].frames,
            backgroundImage: `url(${sceneAssetRoot}/${homeMotion[variant][name].asset_id})`,
          } as CSSProperties} />)}
          {/* Mimiku looking at the walking avatar. */}
          {layer.id === "mimiku" && <canvas className={styles.look} data-home-look="" width={layer.width} height={layer.height} />}
          {/* Shown while Mimiku speaks (home-mimiku.ts), and not loaded before. */}
          {layer.id === "mimiku" && <div className={styles.happy} data-home-happy={`${sceneAssetRoot}/${homeMotion[variant].celebration.asset_id}`} style={{
            "--sheet-frames": homeMotion[variant].celebration.frames,
            backgroundImage: `url(${sceneAssetRoot}/${homeMotion[variant].celebration.asset_id})`,
          } as CSSProperties} />}
        </div>;
      })}
    </div>
  </div>;
}

export function HomeScene({ avatarClass = null, cards, quickContexts, quickCurrent = null, online, taskCount, context, activityKey, adventure, openQuick }: {
  avatarClass?: AvatarClass | null;
  cards: HomeCard[];
  /** Every context quick expense may list (read when it opens); without it, only this context's cards. */
  quickContexts?: QuickExpenseContext[];
  /** The context `cards` belong to: a group id, or null for personal. */
  quickCurrent?: string | null;
  online: boolean;
  taskCount: number;
  context: string;
  activityKey: string | null;
  adventure: ReactNode;
  openQuick: boolean;
}) {
  const t = useTranslations();
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const dialogueRef = useRef<HTMLDivElement>(null);
  const textScaleRef = useRef<HTMLSpanElement>(null);
  const playback = useMemo(() => homePlayback(context, activityKey, avatarClass), [context, activityKey, avatarClass]);
  const paused = useSceneMotion(stageRef, null, playback);
  const speechRef = useRef<HTMLDivElement>(null);
  const mimikuRef = useHomeMimiku(stageRef, speechRef);
  useHomeWalk(stageRef, mimikuRef, avatarClass);
  const line = !online ? t("home.scene.offline")
    : !cards.length ? t("home.scene.empty")
      : taskCount > 0 ? t("home.scene.quests", { count: taskCount }) : t("home.scene.ready");

  useLayoutEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const stage = stageRef.current!;
    const card = cardRef.current!;
    const dialogue = dialogueRef.current!;
    const textScale = textScaleRef.current!;
    const desktopRoom = stage.querySelector<HTMLElement>('[data-home-scene="desktop"]')!;

    function syncLayout() {
      const desktop = desktopRoom.getClientRects().length > 0;
      const scene = desktop ? desktopVariant : phoneVariant;
      const scale = desktop ? desktopRoom.getBoundingClientRect().width / scene.width : 1;
      const [, y, , cardHeight] = scene.safeZones.card;
      const [, dy, , dh] = scene.safeZones.dialogue;
      stage.toggleAttribute("data-pixelated", scale >= 1);
      stage.dataset.scale = String(scale);

      const enlargedText = textScale.getBoundingClientRect().width >= 32;
      // Desktop actors are beside the card. On mobile the card is above them.
      // The chosen class's cell stands left of the fire, above it: keep the card clear of the whole cell.
      const nextContentTop = desktop ? dy
        : Math.min(...scene.layers.filter(({ id }) => id === "fire" || id === "mimiku").map((layer) => layer.y),
          ...(avatarClass ? [scene.avatarSlots[avatarClass].y] : []));
      const cardLimit = Math.max(cardHeight, nextContentTop - y - 8) * scale;
      stage.toggleAttribute("data-card-flow", enlargedText || card.getBoundingClientRect().height > cardLimit);
      stage.toggleAttribute("data-dialogue-flow", enlargedText || dialogue.getBoundingClientRect().height > dh * scale + 0.05);
    }

    syncLayout();
    const observer = new ResizeObserver(syncLayout);
    for (const target of [stage.parentElement!, stage, card, dialogue, textScale]) observer.observe(target);
    window.addEventListener("resize", syncLayout);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", syncLayout);
    };
  }, [avatarClass]);

  return (
    <div className={styles.content} data-home-content style={dimensions}>
      <div ref={stageRef} data-home-stage className={styles.stage}>
        <HomeRoom variant="desktop" avatarClass={avatarClass} />
        <HomeRoom variant="phone" avatarClass={avatarClass} />
        <span ref={textScaleRef} className={styles.textScale} aria-hidden="true" />
        <div ref={cardRef} className={styles.card} data-home-card>{adventure}</div>
        <div ref={dialogueRef} className={styles.dialogue} data-home-dialogue>
          <PixelDialogue speaker={t("brand.speaker")} actions={<QuickExpense cards={cards} contexts={quickContexts} current={quickCurrent} initiallyOpen={openQuick} />}>
            <p className={styles.line}>{line}</p>
          </PixelDialogue>
        </div>
        <ScenePauseButton className={styles.pause} paused={paused} />
      </div>
      <BuddySpeech ref={speechRef} />
    </div>
  );
}
