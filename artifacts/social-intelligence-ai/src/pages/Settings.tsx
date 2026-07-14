import { useState } from "react";
import { AlertTriangle, Bot, CheckCircle2, Plus, RotateCcw, Save, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { disconnectSocialConnection, useGetAiStatus } from "@workspace/api-client-react";
import { useDataset } from "@/lib/dataEngine/DatasetContext";
import { clearAllAppData } from "@/lib/dataEngine/storage";
import { DEFAULT_SETTINGS, clearAiConsentAcknowledged, clearSettings, loadSettings, saveSettings, type AppSettings } from "@/lib/dataEngine/settings";

function PlatformListEditor({ values, onChange }: { values: string[]; onChange: (values: string[]) => void }) {
  const [draft, setDraft] = useState("");

  function addPlatform() {
    const trimmed = draft.trim();
    if (!trimmed || values.some((v) => v.toLowerCase() === trimmed.toLowerCase())) return;
    onChange([...values, trimmed]);
    setDraft("");
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {values.map((platform) => (
          <Badge key={platform} variant="secondary" className="gap-1 pr-1" data-testid={`badge-default-platform-${platform}`}>
            {platform}
            <button
              type="button"
              className="ml-0.5 rounded-sm hover-elevate"
              onClick={() => onChange(values.filter((v) => v !== platform))}
              aria-label={`Remove ${platform}`}
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
        {values.length === 0 && <span className="text-sm text-muted-foreground">No default platforms set.</span>}
      </div>
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="e.g. Instagram"
          data-testid="input-default-platform"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addPlatform();
            }
          }}
        />
        <Button type="button" variant="outline" size="icon" onClick={addPlatform} data-testid="button-add-default-platform">
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { toast } = useToast();
  const { saveLocally, setSaveLocally, clearDataset } = useDataset();
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [isDirty, setIsDirty] = useState(false);
  const aiStatus = useGetAiStatus();

  function update<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
  }

  function handleSave() {
    saveSettings(settings);
    setIsDirty(false);
    toast({ title: "Settings saved", description: "Your preferences have been updated." });
  }

  function handleResetAllData() {
    clearDataset();
    clearAllAppData();
    clearAiConsentAcknowledged();
    clearSettings();
    setSettings({ ...DEFAULT_SETTINGS });
    setIsDirty(false);
    // Disconnect any connected Instagram/Facebook accounts too -- they're stored
    // server-side (keyed by session cookie), so clearing local storage alone
    // would leave them connected. Disconnect is idempotent, so it's safe to call
    // for a platform that was never connected.
    void Promise.allSettled([
      disconnectSocialConnection("instagram"),
      disconnectSocialConnection("facebook"),
    ]);
    toast({ title: "All local data cleared", description: "Your dataset, generated reports, connected accounts, and preferences have been reset." });
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Configure AI status, local storage preferences, and default values used across the app.
        </p>
      </div>

      <Card data-testid="card-ai-status">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Bot className="h-4 w-4" />
            AI service status
          </CardTitle>
          <CardDescription>
            Whether this app is connected to Google Gemini for classification, caption analysis, and strategy
            generation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {aiStatus.isLoading ? (
            <p className="text-sm text-muted-foreground">Checking connection...</p>
          ) : aiStatus.isError || !aiStatus.data ? (
            <Badge variant="destructive" className="gap-1.5" data-testid="badge-ai-status">
              <AlertTriangle className="h-3.5 w-3.5" />
              Couldn't check status
            </Badge>
          ) : aiStatus.data.configured ? (
            <Badge className="gap-1.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" data-testid="badge-ai-status">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Connected
            </Badge>
          ) : (
            <div className="space-y-1">
              <Badge variant="destructive" className="gap-1.5" data-testid="badge-ai-status">
                <AlertTriangle className="h-3.5 w-3.5" />
                Not configured
              </Badge>
              {aiStatus.data.message && <p className="text-sm text-muted-foreground">{aiStatus.data.message}</p>}
            </div>
          )}
        </CardContent>
      </Card>

      <Card data-testid="card-defaults">
        <CardHeader>
          <CardTitle className="text-base">Defaults</CardTitle>
          <CardDescription>Used to prefill new content strategies and generated reports.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="org-name">Default organization name</Label>
            <Input
              id="org-name"
              data-testid="input-org-name"
              value={settings.defaultOrgName}
              onChange={(e) => update("defaultOrgName", e.target.value)}
              placeholder="e.g. Acme Social Team"
            />
            <p className="text-xs text-muted-foreground">Shown as a subtitle on exported monthly reports.</p>
          </div>

          <div className="space-y-1.5">
            <Label>Default platforms</Label>
            <PlatformListEditor values={settings.defaultPlatforms} onChange={(v) => update("defaultPlatforms", v)} />
            <p className="text-xs text-muted-foreground">Prefilled when starting a new content strategy.</p>
          </div>
        </CardContent>
      </Card>

      <Card data-testid="card-calculation">
        <CardHeader>
          <CardTitle className="text-base">Calculation settings</CardTitle>
          <CardDescription>Change how metrics are computed across the entire app.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="engagement-formula">Default engagement-rate formula</Label>
            <Select
              value={settings.engagementRateBasis}
              onValueChange={(value) => update("engagementRateBasis", value as AppSettings["engagementRateBasis"])}
            >
              <SelectTrigger id="engagement-formula" className="w-full sm:w-72" data-testid="select-engagement-formula">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="reach">Total engagement / reach</SelectItem>
                <SelectItem value="impressions">Total engagement / impressions</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Applies to every engagement rate shown across the dashboard, categories, and reports. Falls back to
              the other metric on posts missing your chosen one.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="confidence-threshold">Minimum confidence threshold for automatic classification</Label>
              <span className="text-sm font-medium tabular-nums" data-testid="text-confidence-value">
                {Math.round(settings.minConfidenceThreshold * 100)}%
              </span>
            </div>
            <Slider
              id="confidence-threshold"
              data-testid="slider-confidence-threshold"
              value={[settings.minConfidenceThreshold * 100]}
              min={50}
              max={99}
              step={1}
              onValueChange={([value]) => update("minConfidenceThreshold", (value ?? 80) / 100)}
            />
            <p className="text-xs text-muted-foreground">
              AI category suggestions at or above this confidence are eligible for "Accept all high-confidence" on
              the Content Categories page.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card data-testid="card-data-privacy">
        <CardHeader>
          <CardTitle className="text-base">Data &amp; privacy</CardTitle>
          <CardDescription>Everything here stays in this browser -- nothing is uploaded to a server.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <Label htmlFor="save-locally">Save dataset locally</Label>
              <p className="text-xs text-muted-foreground">
                When on, your uploaded dataset persists in this browser between visits. When off, it's cleared as
                soon as you leave or refresh.
              </p>
            </div>
            <Switch id="save-locally" data-testid="switch-save-locally" checked={saveLocally} onCheckedChange={setSaveLocally} />
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="space-y-0.5">
              <Label>Reset all data</Label>
              <p className="text-xs text-muted-foreground">
                Permanently clears your dataset, generated strategy, calendar, reports, and settings from this
                browser. This cannot be undone.
              </p>
            </div>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" size="sm" className="gap-1.5" data-testid="button-reset-all-data">
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset all data
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent data-testid="dialog-reset-confirm">
                <AlertDialogHeader>
                  <AlertDialogTitle>Reset all local data?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete your loaded dataset, generated content strategy, calendar,
                    monthly report, and settings from this browser. This cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel data-testid="button-reset-cancel">Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleResetAllData}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    data-testid="button-reset-confirm"
                  >
                    Reset everything
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={!isDirty} className="gap-1.5" data-testid="button-save-settings">
          <Save className="h-4 w-4" />
          Save settings
        </Button>
      </div>
    </div>
  );
}
