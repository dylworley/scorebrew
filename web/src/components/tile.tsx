import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// Coloured tiles stand up off the page. Flat and empty ones don't, so rank never rests on colour alone
export const tileVariants = cva("relative grid place-items-center font-extrabold", {
  variants: {
    tone: {
      blue: "bg-(--tile-blue) text-on shadow-[0_4px_0_var(--tile-blue-edge)]",
      peach: "bg-(--tile-peach) text-on shadow-[0_4px_0_var(--tile-peach-edge)]",
      lilac: "bg-(--tile-lilac) text-on shadow-[0_4px_0_var(--tile-lilac-edge)]",
      rose: "bg-(--tile-rose) text-on shadow-[0_4px_0_var(--tile-rose-edge)]",
      mist: "bg-(--mist) text-(--on-mist) shadow-[0_4px_0_var(--mist-edge)]",
      flat: "border-[1.5px] border-line",
      empty: "border-2 border-dashed border-(--dash) text-soft",
    },
  },
  defaultVariants: { tone: "flat" },
});

export function Tile({ tone, className, ...props }: ComponentProps<"span"> & VariantProps<typeof tileVariants>) {
  return <span className={cn(tileVariants({ tone }), className)} {...props} />;
}
