import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { DashboardFilters as Filters, FilterOptions } from "@/lib/dataEngine/dashboardMetrics";
import { DEFAULT_FILTERS } from "@/lib/dataEngine/dashboardMetrics";

interface DashboardFiltersProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
  options: FilterOptions;
  resultCount: number;
  totalCount: number;
}

function DimensionSelect({
  label,
  value,
  values,
  onChange,
  testId,
}: {
  label: string;
  value: string;
  values: string[];
  onChange: (value: string) => void;
  testId: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger data-testid={testId}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All {label.toLowerCase()}</SelectItem>
          {values.map((v) => (
            <SelectItem key={v} value={v}>
              {v}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function DashboardFilters({ filters, onChange, options, resultCount, totalCount }: DashboardFiltersProps) {
  const isDefault = JSON.stringify(filters) === JSON.stringify(DEFAULT_FILTERS);

  return (
    <Card>
      <CardContent className="pt-6 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">From date</Label>
            <Input
              type="date"
              value={filters.dateFrom ?? ""}
              min={options.minDate ?? undefined}
              max={filters.dateTo ?? options.maxDate ?? undefined}
              onChange={(e) => onChange({ ...filters, dateFrom: e.target.value || null })}
              data-testid="input-filter-date-from"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">To date</Label>
            <Input
              type="date"
              value={filters.dateTo ?? ""}
              min={filters.dateFrom ?? options.minDate ?? undefined}
              max={options.maxDate ?? undefined}
              onChange={(e) => onChange({ ...filters, dateTo: e.target.value || null })}
              data-testid="input-filter-date-to"
            />
          </div>
          <DimensionSelect
            label="Platform"
            value={filters.platform}
            values={options.platforms}
            onChange={(v) => onChange({ ...filters, platform: v })}
            testId="select-filter-platform"
          />
          <DimensionSelect
            label="Content category"
            value={filters.contentCategory}
            values={options.contentCategories}
            onChange={(v) => onChange({ ...filters, contentCategory: v })}
            testId="select-filter-category"
          />
          <DimensionSelect
            label="Content purpose"
            value={filters.contentPurpose}
            values={options.contentPurposes}
            onChange={(v) => onChange({ ...filters, contentPurpose: v })}
            testId="select-filter-purpose"
          />
          <DimensionSelect
            label="Post type"
            value={filters.postType}
            values={options.postTypes}
            onChange={(v) => onChange({ ...filters, postType: v })}
            testId="select-filter-post-type"
          />
        </div>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-xs text-muted-foreground" data-testid="text-filter-result-count">
            Showing <span className="font-medium text-foreground">{resultCount.toLocaleString()}</span> of{" "}
            {totalCount.toLocaleString()} posts
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-muted-foreground"
            disabled={isDefault}
            onClick={() => onChange(DEFAULT_FILTERS)}
            data-testid="button-reset-filters"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset filters
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
