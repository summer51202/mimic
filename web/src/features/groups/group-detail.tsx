"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useId, useState } from "react";

import { SharedSpaceList } from "@/features/shared-expenses/shared-space-list";
import { PooledSpaceList } from "@/features/pooled-funds/pooled-space-list";
import type { FinancialSpace } from "@/shared/api/financial-space-contracts";
import type { GroupDetail, Member } from "@/shared/api/domain-contracts";
import { PixelButton } from "@/shared/ui/pixel-button";
import { PixelDialog } from "@/shared/ui/pixel-dialog";
import { PixelFrame } from "@/shared/ui/pixel-frame";

import { ArchiveEmptyGroupDialog } from "./archive-empty-group-dialog";
import { GroupForm } from "./group-form";
import { LeaveGroupDialog } from "./leave-group-dialog";
import { MemberRoster } from "./member-roster";
import styles from "./group-management.module.css";

interface GroupDetailViewProps {
  group: GroupDetail;
  members: Member[];
  sharedSpaces?: FinancialSpace[];
  pooledSpaces?: FinancialSpace[];
  onRefresh?: () => void;
}

export function GroupDetailView({
  group,
  members,
  sharedSpaces = [],
  pooledSpaces = [],
  onRefresh,
}: GroupDetailViewProps) {
  const t = useTranslations("groups");
  const [renaming, setRenaming] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const common = useTranslations("common");
  const dangerZoneHeadingId = useId();
  const isOwner = group.role.toLowerCase() === "owner";

  function refresh() {
    setRenaming(false);

    if (onRefresh) {
      onRefresh();
      return;
    }

    window.location.reload();
  }

  return (
    <section className={styles.page}>
      <header className={styles.header} data-frame="group-detail-header">
        <p>{t("details")}</p>
        <h1 className={styles.groupName} data-contain-text>{group.name}</h1>
        <p>
          {t("typeAndCurrency", { type: t(group.group_type.toLowerCase() === "couple" ? "duo" : "party"), currency: group.default_currency })}
        </p>
        <div className={styles.actions}>
          <Link className="pixel-button" data-emphasis="secondary" href={`/app/groups/${group.id}/invite`}>
            {t("inviteMembers")}
          </Link>
          {isOwner ? (
            <PixelButton emphasis="secondary" onClick={() => setRenaming(true)} type="button">
              {t("rename")}
            </PixelButton>
          ) : null}
        </div>
      </header>

      <div className={styles.grid}>
        <PixelFrame>
          <h2>{t("members")}</h2>
          <MemberRoster members={members} />
        </PixelFrame>
        <div className={styles.chests}>
          <SharedSpaceList groupId={group.id} spaces={sharedSpaces} defaultCurrency={group.default_currency} />
          <PooledSpaceList groupId={group.id} spaces={pooledSpaces} defaultCurrency={group.default_currency} />
        </div>
      </div>

      <section aria-labelledby={dangerZoneHeadingId} className={`mimic-card ${styles.dangerZone}`}>
        <h2 id={dangerZoneHeadingId}>{t("dangerZone")}</h2>
        <div className={styles.dangerRow}>
          <p>{t("leaveDescription")}</p>
          <PixelButton emphasis="danger" onClick={() => setLeaving(true)} type="button">
            {t("leave")}
          </PixelButton>
        </div>
        {isOwner ? (
          <OwnerArchiveControls
            groupId={group.id}
            groupName={group.name}
            key={`${group.id}${group.name}`}
          />
        ) : null}
      </section>

      {isOwner ? (
        <PixelDialog
          closeLabel={common("close")}
          onClose={() => setRenaming(false)}
          open={renaming}
          title={t("renameParty")}
        >
          {renaming ? <GroupForm group={group} mode="rename" onSuccess={refresh} /> : null}
        </PixelDialog>
      ) : null}

      <LeaveGroupDialog
        groupId={group.id}
        groupName={group.name}
        onClose={() => setLeaving(false)}
        open={leaving}
      />
    </section>
  );
}

function OwnerArchiveControls({
  groupId,
  groupName,
}: {
  groupId: string;
  groupName: string;
}) {
  const t = useTranslations("groups");
  const [archiving, setArchiving] = useState(false);

  return (
    <>
      <div className={styles.dangerRow}>
        <p>{t("dangerDescription")}</p>
        <PixelButton
          emphasis="danger"
          onClick={() => setArchiving(true)}
          type="button"
        >
          {t("deleteEmpty")}
        </PixelButton>
      </div>
      <ArchiveEmptyGroupDialog
        groupId={groupId}
        groupName={groupName}
        onClose={() => setArchiving(false)}
        open={archiving}
      />
    </>
  );
}
