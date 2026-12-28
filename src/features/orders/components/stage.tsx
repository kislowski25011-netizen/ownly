"use client";

/* eslint-disable @next/next/no-img-element -- The pictures are small already, and a private photo must not pass an image service. */

import {
  Apple,
  Armchair,
  BookOpen,
  CookingPot,
  Dumbbell,
  Footprints,
  Lamp,
  Package,
  Plug,
  Puzzle,
  Shirt,
  SprayCan,
  ToyBrick,
  type LucideIcon,
} from "lucide-react";
import { ViewTransition, type CSSProperties, type ReactNode } from "react";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { ProductKind } from "../kind";

export type Thing = { name: string; kind: ProductKind; photo: string | null; samplePhoto: boolean };

/** The order someone just opened. Its photo is on its way to the next page. */
let opened: { id: string; things: Thing[] } | null = null;
export const rememberOpened = (id: string, things: Thing[]) => {
  opened = { id, things };
};
export const openedOrder = (id: string) => (opened?.id === id ? opened.things : null);

/** Lets the photo from a list travel to the order page and back. One per order and page. */
export const ObjectMorph = ({
  orderId,
  size,
  children,
}: {
  orderId: string;
  size: "small" | "large";
  children: ReactNode;
}) => (
  <ViewTransition name={`object-${orderId}`} share={`object-to-${size}`} default="none">
    {children}
  </ViewTransition>
);

const ICONS: Record<ProductKind, LucideIcon> = {
  fashion: Shirt,
  shoes: Footprints,
  electronics: Plug,
  home: Lamp,
  furniture: Armchair,
  kitchen: CookingPot,
  beauty: SprayCan,
  groceries: Apple,
  kids: ToyBrick,
  sports: Dumbbell,
  media: BookOpen,
  hobby: Puzzle,
  other: Package,
};

/**
 * The photos of a purchase: the first one fills the frame, up to two more lie in its corner. Without a photo the frame
 * says so and shows a plain sign for the kind of product, never a picture that could be taken for the product.
 */
export function Stage({
  things,
  size = "tile",
  place = 0,
  className,
}: {
  things: Thing[];
  size?: "tile" | "large" | "thumb";
  /** Position in a list. Neighbours arrive one after the other. */
  place?: number;
  className?: string;
}) {
  const t = useT();
  const [main, ...more] = things.filter((x) => x.photo);
  const alt = (x: Thing) =>
    x.samplePhoto
      ? t("Sample photo of {product}", { product: x.name })
      : t("Your photo of {product}", { product: x.name });
  const lazy = size === "large" ? undefined : ("lazy" as const);
  const Icon = ICONS[things[0]?.kind ?? "other"];
  return (
    <span
      className={cn(
        "relative block aspect-4/3 overflow-clip",
        size === "large" ? "rounded-xl" : size === "tile" ? "rounded-lg" : "rounded-md",
        main ? "bg-photo" : "bg-sunken",
        className,
      )}
    >
      {main ? (
        <>
          <img
            src={main.photo!}
            alt={alt(main)}
            loading={lazy}
            className={cn("absolute inset-0 size-full object-cover", size === "tile" && "tile-photo")}
            style={{ "--wait": `${(place % 8) * 45}ms` } as CSSProperties}
          />
          {size !== "thumb" && more.length > 0 && (
            <span
              className={cn("absolute flex gap-1.5", size === "large" ? "right-4 bottom-4" : "right-2.5 bottom-2.5")}
            >
              {more.slice(0, 2).map((x) => (
                <img
                  key={x.photo}
                  src={x.photo!}
                  alt={alt(x)}
                  loading={lazy}
                  className={cn(
                    "aspect-4/3 rounded-md bg-photo object-cover shadow-float ring-2 ring-photo",
                    size === "large" ? "w-28 max-sm:w-20" : "w-16 @max-3xs:w-12",
                  )}
                />
              ))}
            </span>
          )}
        </>
      ) : (
        <span
          role="img"
          aria-label={t("No photo yet")}
          className="absolute inset-0 grid place-content-center justify-items-center gap-2 text-muted"
        >
          <Icon
            aria-hidden
            strokeWidth={1.4}
            className={size === "large" ? "size-12" : size === "tile" ? "size-8" : "size-5"}
          />
          {size !== "thumb" && (
            <span aria-hidden className="text-sm">
              {t("No photo yet")}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
