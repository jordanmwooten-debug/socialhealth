import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface MetricCardProps {
  label: string;
  value: string;
  formula?: string;
  icon: LucideIcon;
  unavailable?: boolean;
  unavailableReason?: string;
  testId?: string;
}

export function MetricCard({
  label,
  value,
  formula,
  icon: Icon,
  unavailable,
  unavailableReason,
  testId,
}: MetricCardProps) {
  return (
    <Card data-testid={testId}>
      <CardContent className="pt-6">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-medium text-muted-foreground truncate">{label}</div>
            {unavailable ? (
              <div className="mt-1 text-sm text-muted-foreground italic">
                {unavailableReason ?? "Not available"}
              </div>
            ) : (
              <div className="mt-1 text-2xl font-semibold tabular-nums truncate">{value}</div>
            )}
          </div>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
            <Icon className={cn("h-4 w-4", unavailable ? "text-muted-foreground" : "text-primary")} />
          </div>
        </div>
        {formula && !unavailable && (
          <div className="mt-2 text-[11px] text-muted-foreground truncate" title={formula}>
            {formula}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
