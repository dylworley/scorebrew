import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

// Buttons sized for thumbs, with the same raised edge as the tiles
const actionVariants = cva(
  "inline-flex min-h-12 items-center justify-center rounded-xl px-6 text-base font-semibold disabled:opacity-60",
  {
    variants: {
      variant: {
        primary: "bg-primary font-extrabold text-primary-foreground shadow-[0_4px_0_var(--tile-lilac-edge)] active:translate-y-0.5",
        outline: "border-[1.5px] border-edge",
        link: "min-h-11 px-0 underline underline-offset-4",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

export function Action({
  variant,
  className,
  asChild,
  type = "button",
  ...props
}: ComponentProps<"button"> & VariantProps<typeof actionVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot.Root : "button";
  return <Component className={cn(actionVariants({ variant }), className)} type={asChild ? undefined : type} {...props} />;
}
