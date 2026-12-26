"use client";

import { useT } from "@/i18n/client";
import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Input, Select } from "@/components/ui/field";
import { DOCUMENT_KINDS, DOCUMENT_LABELS } from "../kinds";

export function DocumentSearch() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [text, setText] = useState(params.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    next.delete("upload");
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  };
  return (
    <div className="mb-5 flex gap-2">
      <div className="relative flex-1 sm:max-w-md">
        <Search aria-hidden className="pointer-events-none absolute top-3 left-3 size-4 text-muted" />
        <Input
          type="search"
          aria-label={t("Search documents")}
          placeholder={t("Search name or shop")}
          className="pl-9"
          value={text}
          onChange={(e) => {
            const q = e.target.value;
            setText(q);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => update("q", q.trim()), 250);
          }}
        />
      </div>
      <Select
        aria-label={t("Type")}
        className="w-40 sm:w-52"
        value={params.get("kind") ?? ""}
        onChange={(e) => update("kind", e.target.value)}
      >
        <option value="">{t("All types")}</option>
        {DOCUMENT_KINDS.map((k) => (
          <option key={k} value={k}>
            {t(DOCUMENT_LABELS[k])}
          </option>
        ))}
      </Select>
    </div>
  );
}
