"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog } from "@/components/ui/dialog";
import { useT } from "@/i18n/client";
import { onSignedOut } from "@/lib/signed-out";
import { LoginAgainForm } from "./forms";

/** The session can end while a form is half filled. This asks for the password in place and then finishes the step. */
export function SignInAgain() {
  const t = useT();
  const [waiting, setWaiting] = useState<{ retry?: () => void } | null>(null);
  useEffect(() => onSignedOut((retry) => setWaiting({ retry })), []);
  return (
    <Dialog
      title={t("You are logged out")}
      description={t("What you typed stays here. Log in and it goes on where you were.")}
      open={waiting !== null}
      onOpenChange={(open) => !open && setWaiting(null)}
    >
      {() => (
        <LoginAgainForm
          onDone={() => {
            setWaiting(null);
            if (waiting?.retry) waiting.retry();
            else toast.success(t("You are logged in again."));
          }}
        />
      )}
    </Dialog>
  );
}
