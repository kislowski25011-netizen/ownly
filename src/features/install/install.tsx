"use client";

import { Smartphone } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/client";

/** Chrome and Edge announce that the page can be installed. TypeScript does not know this event. */
type InstallPrompt = Event & { prompt: () => Promise<unknown> };

let offer: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const setOffer = (next: InstallPrompt | null) => {
  offer = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Registers the offline page and keeps the browser's install offer until someone opens Settings. */
export function InstallSupport() {
  const { language } = useT();
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
      // The worker can't read the language of the account, so the page leaves it in the worker's own store.
      caches
        .open("ownly-offline-2")
        .then((cache) => cache.put("/offline-language", new Response(language)))
        .catch(() => {});
    }
  }, [language]);
  useEffect(() => {
    const onOffer = (event: Event) => {
      event.preventDefault();
      setOffer(event as InstallPrompt);
    };
    const onInstalled = () => setOffer(null);
    window.addEventListener("beforeinstallprompt", onOffer);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onOffer);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}

const standalone = "(display-mode: standalone)";
const subscribeDisplay = (listener: () => void) => {
  const query = window.matchMedia(standalone);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};

export function InstallApp() {
  const t = useT();
  const prompt = useSyncExternalStore(
    subscribe,
    () => offer,
    () => null,
  );
  const installed = useSyncExternalStore(
    subscribeDisplay,
    () => window.matchMedia(standalone).matches,
    () => false,
  );
  if (installed) return <p className="text-sm text-muted">{t("You are using the installed app.")}</p>;
  if (prompt) {
    return (
      <Button
        variant="secondary"
        onClick={async () => {
          await prompt.prompt();
          // The browser allows each offer to be used once.
          setOffer(null);
        }}
      >
        <Smartphone aria-hidden />
        {t("Install app")}
      </Button>
    );
  }
  return (
    <ul className="grid max-w-prose list-disc gap-1.5 pl-5 text-sm text-muted">
      <li>{t("iPhone and iPad: tap Share in Safari, then Add to Home Screen.")}</li>
      <li>{t("Android and computer: open the menu in Chrome or Edge, then choose Install.")}</li>
    </ul>
  );
}
