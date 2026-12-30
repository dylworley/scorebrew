import { useId, type ComponentProps, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** A labelled input with one line underneath: a hint, or what is wrong */
export function Field({
  label,
  hint,
  error,
  ...props
}: ComponentProps<typeof Input> & { label: string; hint?: ReactNode; error?: string }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-[15px] font-semibold">
        {label}
      </Label>
      <Input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={note ? `${id}-note` : undefined}
        className="h-12 rounded-xl border-[1.5px] px-3 text-base md:text-base"
        {...props}
      />
      {note && (
        <p id={`${id}-note`} className={cn("text-[13px]", error ? "font-semibold text-destructive" : "text-soft")}>
          {note}
        </p>
      )}
    </div>
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl border-[1.5px] border-destructive p-3 text-sm font-semibold text-destructive">
      {message}
    </p>
  );
}
