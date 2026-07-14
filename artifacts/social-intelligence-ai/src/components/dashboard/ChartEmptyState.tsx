import { BarChart3 } from "lucide-react";

export function ChartEmptyState({ message }: { message: string }) {
  return (
    <div
      className="flex h-[260px] flex-col items-center justify-center gap-2 rounded-md border border-dashed text-center px-6"
      data-testid="chart-empty-state"
    >
      <BarChart3 className="h-6 w-6 text-muted-foreground" />
      <p className="text-sm text-muted-foreground max-w-xs">{message}</p>
    </div>
  );
}
