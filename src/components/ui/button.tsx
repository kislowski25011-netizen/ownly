import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const buttonStyles = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap transition-[background-color,color,box-shadow,transform,opacity] duration-150 active:scale-[0.975] disabled:opacity-55 disabled:active:scale-100 aria-disabled:cursor-not-allowed aria-disabled:opacity-55 aria-disabled:active:scale-100 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-ink text-canvas shadow-key hover:bg-ink-lit",
        secondary: "bg-surface text-ink shadow-lift hover:shadow-raise",
        quiet: "text-ink hover:bg-sunken",
        danger: "bg-danger text-canvas shadow-key hover:opacity-90",
      },
      size: {
        md: "h-10 px-4 text-sm",
        sm: "h-9 px-3 text-sm",
        lg: "h-12 rounded-[12px] px-6 text-base",
        icon: "size-10",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type Props = ComponentProps<"button"> & VariantProps<typeof buttonStyles> & { asChild?: boolean; pending?: boolean };

export function Button({
  className,
  variant,
  size,
  asChild,
  pending,
  disabled,
  children,
  type,
  onClick,
  ...props
}: Props) {
  if (asChild)
    return (
      <Slot.Root className={cn(buttonStyles({ variant, size }), className)} onClick={onClick} {...props}>
        {children}
      </Slot.Root>
    );
  return (
    <button
      type={type ?? "button"}
      className={cn(buttonStyles({ variant, size }), className)}
      disabled={disabled}
      aria-busy={pending || undefined}
      {...props}
      // Not disabled while it works: a disabled button loses the keyboard focus, and the page starts again at the top.
      aria-disabled={pending || props["aria-disabled"]}
      onClick={pending ? (e) => e.preventDefault() : onClick}
    >
      {pending && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
