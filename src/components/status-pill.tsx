import { cn } from "@/lib/utils";
import type { AttendanceStatus } from "@/lib/types";

export function StatusPill({
  status,
  className,
}: {
  status: AttendanceStatus | null | undefined;
  className?: string;
}) {
  if (!status) {
    return (
      <span
        className={cn(
          "inline-flex items-center rounded-full border border-border bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-muted-foreground",
          className
        )}
      >
        Unmarked
      </span>
    );
  }

  const styles: Record<AttendanceStatus, string> = {
    Present:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300",
    Late: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300",
    Absent:
      "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-300",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        styles[status],
        className
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "Present" && "bg-emerald-600 dark:bg-emerald-400",
          status === "Late" && "bg-amber-500 dark:bg-amber-400",
          status === "Absent" && "bg-rose-600 dark:bg-rose-400"
        )}
        aria-hidden="true"
      />
      {status}
    </span>
  );
}

export function RiskBadge({ percentage }: { percentage: number | null | undefined }) {
  if (percentage === null || percentage === undefined) {
    return (
      <span className="inline-flex items-center rounded-full border border-border bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
        No Data
      </span>
    );
  }

  if (percentage < 75) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-300">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-600 dark:bg-rose-400" aria-hidden="true" />
        At Risk (&lt;75%)
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300">
      <span
        className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400"
        aria-hidden="true"
      />
      Good Standing
    </span>
  );
}
