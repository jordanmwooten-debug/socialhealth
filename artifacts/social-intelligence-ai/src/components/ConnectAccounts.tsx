// "Connect Instagram" / "Connect Facebook" entry points: OAuth via the Meta Graph API,
// connection status, eligibility messaging, and a manual "Sync now" action.
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { AlertTriangle, CheckCircle2, Facebook, Instagram, Loader2, RefreshCw, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  useDisconnectSocialConnection,
  useGetSocialConnectionsStatus,
  useListSocialConnections,
  useSyncSocialConnection,
  type SocialConnection,
} from "@workspace/api-client-react";
import { useDataset } from "@/lib/dataEngine/DatasetContext";
import { cleanRows } from "@/lib/dataEngine/cleaning";
import type { ColumnMapping } from "@/lib/dataEngine/types";

const PLATFORM_LABEL: Record<string, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
};

function connectionFor(connections: SocialConnection[] | undefined, platform: string) {
  return connections?.find((c) => c.platform === platform);
}

function AccountRow({
  platform,
  connection,
  configured,
  onSynced,
}: {
  platform: "instagram" | "facebook";
  connection: SocialConnection | undefined;
  configured: boolean;
  onSynced: () => void;
}) {
  const { toast } = useToast();
  const { setDataset } = useDataset();
  const [, navigate] = useLocation();
  const disconnect = useDisconnectSocialConnection();
  const sync = useSyncSocialConnection();

  const Icon = platform === "instagram" ? Instagram : Facebook;
  const label = PLATFORM_LABEL[platform];

  function startConnect() {
    window.location.href = `/api/social-connections/${platform}/authorize`;
  }

  function handleSync() {
    sync.mutate(
      { platform },
      {
        onSuccess: (result) => {
          const mapping: ColumnMapping = {};
          for (const field of result.headers) {
            mapping[field as keyof ColumnMapping] = field;
          }
          const { posts, report } = cleanRows(result.rows as Record<string, unknown>[], mapping, result.headers);
          setDataset({
            id: `social-${platform}-${Date.now()}`,
            source: "social",
            fileName: `${result.accountName} (${label})`,
            uploadedAt: result.fetchedAt,
            columnMapping: mapping,
            originalHeaders: result.headers,
            originalRows: result.rows as Record<string, unknown>[],
            cleanedPosts: posts,
            qualityReport: report,
          });
          onSynced();
          navigate("/data-quality");
        },
        onError: (error) => {
          toast({
            variant: "destructive",
            title: `Couldn't sync ${label}`,
            description: error instanceof Error ? error.message : "Something went wrong.",
          });
        },
      },
    );
  }

  function handleDisconnect() {
    disconnect.mutate({ platform }, { onSuccess: onSynced });
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border p-4" data-testid={`connect-row-${platform}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4" />
          <span className="text-sm font-medium">{label}</span>
          {connection?.status === "connected" && (
            <Badge variant="secondary" className="gap-1 text-[10px] px-1.5 py-0">
              <CheckCircle2 className="h-3 w-3" />
              Connected
            </Badge>
          )}
          {connection?.status === "ineligible" && (
            <Badge variant="outline" className="gap-1 text-[10px] px-1.5 py-0 text-amber-600 border-amber-300">
              <AlertTriangle className="h-3 w-3" />
              Not eligible
            </Badge>
          )}
        </div>

        {!connection && (
          <Button size="sm" onClick={startConnect} disabled={!configured} data-testid={`button-connect-${platform}`}>
            Connect {label}
          </Button>
        )}
        {connection?.status === "connected" && (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleSync}
              disabled={sync.isPending}
              data-testid={`button-sync-${platform}`}
            >
              {sync.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Sync now
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={handleDisconnect}
              disabled={disconnect.isPending}
              data-testid={`button-disconnect-${platform}`}
            >
              <Unlink className="h-3.5 w-3.5" />
              Disconnect
            </Button>
          </div>
        )}
        {connection?.status === "ineligible" && (
          <Button
            size="sm"
            variant="ghost"
            onClick={handleDisconnect}
            disabled={disconnect.isPending}
            data-testid={`button-disconnect-${platform}`}
          >
            <Unlink className="h-3.5 w-3.5" />
            Remove
          </Button>
        )}
      </div>

      {connection?.status === "connected" && (
        <p className="text-xs text-muted-foreground">
          {connection.accountName ?? "Connected account"}
          {connection.lastSyncedAt
            ? ` \u00b7 Last synced ${new Date(connection.lastSyncedAt).toLocaleString()}`
            : " \u00b7 Not synced yet"}
        </p>
      )}
      {connection?.status === "ineligible" && (
        <p className="text-xs text-amber-700">{connection.ineligibleReason}</p>
      )}
    </div>
  );
}

export function ConnectAccounts() {
  const { toast } = useToast();
  const statusQuery = useGetSocialConnectionsStatus();
  const connectionsQuery = useListSocialConnections();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const connectError = params.get("connectError");
    if (connected || connectError) {
      if (connected) {
        toast({ title: `${PLATFORM_LABEL[connected] ?? connected} connected` });
      } else if (connectError) {
        toast({ variant: "destructive", title: "Couldn't connect", description: connectError });
      }
      params.delete("connected");
      params.delete("connectError");
      const rest = params.toString();
      window.history.replaceState({}, "", window.location.pathname + (rest ? `?${rest}` : ""));
      void connectionsQuery.refetch();
    }
    // Only run once on mount to consume the OAuth redirect result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const configured = statusQuery.data?.configured ?? false;
  const connections = connectionsQuery.data;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Or connect an account</CardTitle>
        <CardDescription>
          Connect Instagram (Business/Creator, linked to a Facebook Page) or a Facebook Page to pull in recent
          posts and metrics automatically -- no export needed.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!configured && !statusQuery.isLoading && (
          <Alert data-testid="alert-meta-not-configured">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Not set up yet</AlertTitle>
            <AlertDescription>{statusQuery.data?.message}</AlertDescription>
          </Alert>
        )}
        <AccountRow
          platform="instagram"
          connection={connectionFor(connections, "instagram")}
          configured={configured}
          onSynced={() => void connectionsQuery.refetch()}
        />
        <AccountRow
          platform="facebook"
          connection={connectionFor(connections, "facebook")}
          configured={configured}
          onSynced={() => void connectionsQuery.refetch()}
        />
      </CardContent>
    </Card>
  );
}
