"use client";

import { useT } from "@/i18n/client";
import { X } from "lucide-react";
import { AlertDialog as Alert, Dialog as Radix } from "radix-ui";
import { useState, type ReactNode } from "react";
import type { PlainMessage } from "@/i18n/translate";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { FormError } from "./field";
import { useAction } from "./use-action";

const overlay = "fixed inset-0 z-50 bg-overlay animate-fade data-[state=closed]:animate-fade-out";
/** A sheet from the bottom on phones, a centred panel from the sm breakpoint up. */
const panel =
  "fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] overflow-y-auto rounded-t-xl bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-float animate-sheet data-[state=closed]:animate-sheet-out sm:inset-0 sm:m-auto sm:h-fit sm:w-full sm:max-w-md sm:animate-pop sm:rounded-xl sm:p-7 sm:data-[state=closed]:animate-pop-out";

export function Dialog({
  trigger,
  title,
  description,
  children,
  open,
  onOpenChange,
  className,
}: {
  trigger?: ReactNode;
  title: string;
  description?: string;
  children: (close: () => void) => ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}) {
  const t = useT();
  const [own, setOwn] = useState(false);
  const isOpen = open ?? own;
  const change = (next: boolean) => {
    setOwn(next);
    onOpenChange?.(next);
  };
  return (
    <Radix.Root open={isOpen} onOpenChange={change}>
      {trigger && <Radix.Trigger asChild>{trigger}</Radix.Trigger>}
      <Radix.Portal>
        <Radix.Overlay className={overlay} />
        <Radix.Content className={cn(panel, className)} {...(description ? {} : { "aria-describedby": undefined })}>
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <Radix.Title className="text-lg font-semibold">{title}</Radix.Title>
              {description && <Radix.Description className="mt-1 text-sm text-muted">{description}</Radix.Description>}
            </div>
            <Radix.Close asChild>
              <Button variant="quiet" size="icon" aria-label={t("Close")} className="-mt-2 -mr-2">
                <X />
              </Button>
            </Radix.Close>
          </div>
          {children(() => change(false))}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

/** Asks before something is deleted. The button names exactly what happens. */
export function ConfirmButton({
  trigger,
  title,
  description,
  confirm,
  action,
  onDone,
  success,
  open: shown,
  onOpenChange,
  returnFocus,
}: {
  /** Left out when something else opens it, such as a menu entry. */
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Where the keyboard goes on after closing when there is no trigger. */
  returnFocus?: () => void;
  title: string;
  description: string;
  confirm: string;
  action: () => Promise<ActionResult>;
  onDone?: () => void;
  success?: PlainMessage;
}) {
  const t = useT();
  const [own, setOwn] = useState(false);
  const open = shown ?? own;
  const setOpen = (next: boolean) => {
    setOwn(next);
    onOpenChange?.(next);
  };
  const { run, pending, error } = useAction();
  return (
    <Alert.Root open={open} onOpenChange={setOpen}>
      {trigger && <Alert.Trigger asChild>{trigger}</Alert.Trigger>}
      <Alert.Portal>
        <Alert.Overlay className={overlay} />
        <Alert.Content
          className={panel}
          onCloseAutoFocus={(e) => {
            if (!returnFocus) return;
            e.preventDefault();
            returnFocus();
          }}
        >
          <Alert.Title className="text-lg font-semibold">{title}</Alert.Title>
          <Alert.Description className="mt-2 text-sm text-muted">{description}</Alert.Description>
          <div className="mt-4 grid gap-4">
            <FormError>{error}</FormError>
            <div className="flex flex-wrap justify-end gap-2">
              <Alert.Cancel asChild>
                <Button variant="secondary">{t("Keep it")}</Button>
              </Alert.Cancel>
              <Button
                variant="danger"
                pending={pending}
                onClick={() =>
                  run(action, {
                    success,
                    onSuccess: () => {
                      setOpen(false);
                      onDone?.();
                    },
                  })
                }
              >
                {confirm}
              </Button>
            </div>
          </div>
        </Alert.Content>
      </Alert.Portal>
    </Alert.Root>
  );
}
