import { Action } from "./action";
import { Skeleton } from "@/components/ui/skeleton";

/** What a screen shows while its data is on the way, or if it never arrives */
export function LoadState({ error, retry }: { error: Error | null; retry: () => void }) {
  if (error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="font-semibold">That didn&apos;t load. {error.message}</p>
        <Action variant="outline" onClick={retry}>
          Try again
        </Action>
      </div>
    );
  }
  return (
    <div aria-busy="true" aria-label="Loading" className="flex flex-col gap-3">
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-14 w-full" />
    </div>
  );
}
