"use client";

import { useT } from "@/i18n/client";
import type { PlainMessage } from "@/i18n/translate";
import { Ellipsis, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/dialog";
import { Menu, MenuItem } from "@/components/ui/menu";
import type { ActionResult } from "@/lib/action-result";

/** Rare and final things sit behind one button, away from what people come for. */
export function MoreMenu({
  editHref,
  remove,
}: {
  editHref?: string;
  remove: {
    label: string;
    title: string;
    description: string;
    success: PlainMessage;
    action: () => Promise<ActionResult>;
    then: string;
  };
}) {
  const t = useT();
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Menu
        trigger={
          <Button ref={button} variant="secondary" size="icon" aria-label={t("More actions")}>
            <Ellipsis aria-hidden />
          </Button>
        }
      >
        {editHref && (
          <MenuItem asChild>
            <Link href={editHref}>
              <Pencil aria-hidden />
              {t("Edit")}
            </Link>
          </MenuItem>
        )}
        <MenuItem onSelect={() => setAsking(true)}>
          <Trash2 aria-hidden />
          {remove.label}
        </MenuItem>
      </Menu>
      <ConfirmButton
        open={asking}
        onOpenChange={setAsking}
        returnFocus={() => button.current?.focus()}
        title={remove.title}
        description={remove.description}
        confirm={remove.label}
        success={remove.success}
        action={remove.action}
        onDone={() => router.push(remove.then)}
      />
    </>
  );
}
