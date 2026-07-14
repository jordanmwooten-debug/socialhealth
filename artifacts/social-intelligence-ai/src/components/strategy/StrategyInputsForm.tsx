import { useState } from "react";
import { Loader2, Plus, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export interface StrategyInputs {
  monthLabel: string;
  startDate: string;
  endDate: string;
  plannedPostCount: number;
  platforms: string[];
  goals: string;
  importantDates: string[];
  requiredCategories: string[];
  campaignThemes: string[];
  notes: string;
}

interface StrategyInputsFormProps {
  value: StrategyInputs;
  onChange: (value: StrategyInputs) => void;
  availablePlatforms: string[];
  availableCategories: string[];
  onSubmit: () => void;
  isSubmitting: boolean;
  canSubmit: boolean;
}

function TagListEditor({
  label,
  placeholder,
  values,
  onChange,
  testId,
}: {
  label: string;
  placeholder: string;
  values: string[];
  onChange: (values: string[]) => void;
  testId: string;
}) {
  const [draft, setDraft] = useState("");

  function addTag() {
    const trimmed = draft.trim();
    if (!trimmed || values.includes(trimmed)) return;
    onChange([...values, trimmed]);
    setDraft("");
  }

  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="flex gap-2">
        <Input
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addTag();
            }
          }}
          data-testid={`input-${testId}`}
        />
        <Button type="button" variant="outline" size="icon" onClick={addTag} data-testid={`button-add-${testId}`}>
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {values.map((v) => (
            <Badge key={v} variant="secondary" className="gap-1 pr-1" data-testid={`badge-${testId}-${v.toLowerCase().replace(/\s+/g, "-")}`}>
              {v}
              <button
                type="button"
                className="rounded-full hover-elevate"
                onClick={() => onChange(values.filter((x) => x !== v))}
                aria-label={`Remove ${v}`}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

export function StrategyInputsForm({
  value,
  onChange,
  availablePlatforms,
  availableCategories,
  onSubmit,
  isSubmitting,
  canSubmit,
}: StrategyInputsFormProps) {
  function togglePlatform(platform: string) {
    const next = value.platforms.includes(platform)
      ? value.platforms.filter((p) => p !== platform)
      : [...value.platforms, platform];
    onChange({ ...value, platforms: next });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Plan your next content period</CardTitle>
        <CardDescription>
          These inputs, plus your historical performance summaries, are sent to the AI to ground the strategy in
          what has actually worked.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          data-testid="form-strategy-inputs"
        >
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="strategy-month">Month / period label</Label>
              <Input
                id="strategy-month"
                placeholder="e.g. March 2026"
                value={value.monthLabel}
                onChange={(e) => onChange({ ...value, monthLabel: e.target.value })}
                data-testid="input-month-label"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="strategy-start">Start date</Label>
              <Input
                id="strategy-start"
                type="date"
                value={value.startDate}
                onChange={(e) => onChange({ ...value, startDate: e.target.value })}
                data-testid="input-start-date"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="strategy-end">End date</Label>
              <Input
                id="strategy-end"
                type="date"
                value={value.endDate}
                min={value.startDate || undefined}
                onChange={(e) => onChange({ ...value, endDate: e.target.value })}
                data-testid="input-end-date"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="strategy-post-count">Number of planned posts</Label>
              <Input
                id="strategy-post-count"
                type="number"
                min={1}
                max={90}
                value={value.plannedPostCount}
                onChange={(e) => onChange({ ...value, plannedPostCount: Number(e.target.value) || 1 })}
                data-testid="input-planned-post-count"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Platforms</Label>
              <div className="flex flex-wrap gap-3 pt-1.5">
                {availablePlatforms.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No platforms found in your dataset yet.</p>
                ) : (
                  availablePlatforms.map((platform) => (
                    <label key={platform} className="flex items-center gap-1.5 text-sm">
                      <Checkbox
                        checked={value.platforms.includes(platform)}
                        onCheckedChange={() => togglePlatform(platform)}
                        data-testid={`checkbox-platform-${platform.toLowerCase()}`}
                      />
                      {platform}
                    </label>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="strategy-goals">Primary organizational goals</Label>
            <Textarea
              id="strategy-goals"
              placeholder="e.g. Grow follower count, drive newsletter signups, launch our new product line"
              value={value.goals}
              onChange={(e) => onChange({ ...value, goals: e.target.value })}
              rows={3}
              data-testid="input-goals"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <TagListEditor
              label="Important dates"
              placeholder="e.g. Product launch, March 15"
              values={value.importantDates}
              onChange={(v) => onChange({ ...value, importantDates: v })}
              testId="important-date"
            />
            <TagListEditor
              label="Campaign themes"
              placeholder="e.g. Spring refresh"
              values={value.campaignThemes}
              onChange={(v) => onChange({ ...value, campaignThemes: v })}
              testId="campaign-theme"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Required content categories</Label>
            {availableCategories.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {availableCategories.map((cat) => {
                  const active = value.requiredCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...value,
                          requiredCategories: active
                            ? value.requiredCategories.filter((c) => c !== cat)
                            : [...value.requiredCategories, cat],
                        })
                      }
                      className={`text-xs rounded-full border px-2.5 py-1 hover-elevate ${active ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground"}`}
                      data-testid={`chip-required-category-${cat.toLowerCase().replace(/\s+/g, "-")}`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            )}
            <TagListEditor
              label="Add a category not shown above"
              placeholder="e.g. Behind the scenes"
              values={value.requiredCategories.filter((c) => !availableCategories.includes(c))}
              onChange={(newOnes) =>
                onChange({
                  ...value,
                  requiredCategories: [...value.requiredCategories.filter((c) => availableCategories.includes(c)), ...newOnes],
                })
              }
              testId="custom-category"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="strategy-notes">Notes (optional)</Label>
            <Textarea
              id="strategy-notes"
              placeholder="Anything else the strategist should know..."
              value={value.notes}
              onChange={(e) => onChange({ ...value, notes: e.target.value })}
              rows={2}
              data-testid="input-notes"
            />
          </div>

          <Button type="submit" disabled={!canSubmit || isSubmitting} className="gap-2" data-testid="button-generate-strategy">
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {isSubmitting ? "Generating strategy..." : "Generate content strategy"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
