import { useListGenerations, useRegenerateGeneration, useSaveGeneration, getListGenerationsQueryKey, getListSavedLooksQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { StorageImage } from "@/components/storage-image";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { AlertCircle, Check, Clock, ExternalLink, Loader2, RefreshCcw, Sparkles } from "lucide-react";
import { Link } from "wouter";

const STATUS_META: Record<string, { label: string; className: string; icon: React.ComponentType<{ className?: string }> }> = {
  queued: { label: "Queued", className: "text-muted-foreground bg-muted", icon: Clock },
  processing: { label: "Processing", className: "text-primary bg-primary/10", icon: Loader2 },
  completed: { label: "Completed", className: "text-emerald-700 bg-emerald-50", icon: Check },
  failed: { label: "Failed", className: "text-destructive bg-destructive/10", icon: AlertCircle },
  cancelled: { label: "Cancelled", className: "text-muted-foreground bg-muted", icon: AlertCircle },
};

export default function History() {
  const { data: generations = [], isLoading } = useListGenerations();
  const regenerate = useRegenerateGeneration();
  const saveGeneration = useSaveGeneration();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleRetry = (id: number) => {
    regenerate.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() });
          toast({ title: "Retrying", description: "We're generating a new preview." });
        },
        onError: () => {
          toast({ title: "Error", description: "Could not retry this generation.", variant: "destructive" });
        },
      },
    );
  };

  const handleSave = (id: number) => {
    saveGeneration.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getListSavedLooksQueryKey() });
          toast({ title: "Saved to Wardrobe" });
        },
        onError: () => {
          toast({ title: "Error", description: "Could not save this look.", variant: "destructive" });
        },
      },
    );
  };

  return (
    <div className="container mx-auto px-4 md:px-8 py-12 max-w-6xl animate-in fade-in duration-500">
      <div className="mb-12">
        <h1 className="text-4xl font-serif text-primary mb-3">History</h1>
        <p className="text-muted-foreground font-light max-w-2xl">
          Every generation for this profile, saved or not &mdash; including ones that failed.
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {Array(4).fill(0).map((_, i) => (
            <div key={i} className="h-24 bg-muted animate-pulse" />
          ))}
        </div>
      ) : generations.length === 0 ? (
        <div className="min-h-[40vh] flex flex-col items-center justify-center border border-dashed border-border/60 bg-white/30 p-12 text-center">
          <Sparkles className="w-8 h-8 text-primary/30 mb-4" />
          <h3 className="font-serif text-xl mb-2">No generations yet</h3>
          <p className="text-muted-foreground font-light mb-6">Start a try-on to see it appear here.</p>
          <Button asChild className="rounded-none px-8 h-12 bg-primary hover:bg-primary/90">
            <Link href="/try-on">Try Something On</Link>
          </Button>
        </div>
      ) : (
        <div className="divide-y divide-border/50 border border-border/50 bg-white/60">
          {generations.map((gen) => {
            const meta = STATUS_META[gen.status] ?? STATUS_META.queued;
            const StatusIcon = meta.icon;

            return (
              <div key={gen.id} className="flex items-center gap-4 p-4 md:p-5">
                <div className="w-16 h-20 md:w-20 md:h-24 shrink-0 bg-muted overflow-hidden border border-border/40">
                  {gen.generatedImageUrl ? (
                    <StorageImage objectPath={gen.generatedImageUrl} alt={gen.productName} className="w-full h-full object-cover" />
                  ) : (
                    <img src={gen.originalImageUrl} alt={gen.productName} className="w-full h-full object-cover opacity-80" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  {gen.items.length > 1 ? (
                    <>
                      <h3 className="font-medium text-sm md:text-base truncate">The Look ({gen.items.length} items)</h3>
                      <p className="text-xs text-muted-foreground tracking-wide mb-2 truncate">
                        {gen.items.map((item) => item.productName).join(" + ")}
                      </p>
                    </>
                  ) : (
                    <>
                      <h3 className="font-medium text-sm md:text-base truncate">{gen.productName}</h3>
                      <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">{gen.retailerName}</p>
                    </>
                  )}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide ${meta.className}`}>
                      <StatusIcon className={`w-3 h-3 ${gen.status === "processing" ? "animate-spin" : ""}`} />
                      {meta.label}
                    </span>
                    {gen.saved && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-primary bg-primary/10">
                        Saved
                      </span>
                    )}
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(gen.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                    </span>
                  </div>
                  {gen.status === "failed" && gen.errorMessage && (
                    <p className="text-xs text-destructive mt-2 font-light">{gen.errorMessage}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {gen.status === "completed" && (
                    <>
                      <Button asChild size="sm" variant="outline" className="rounded-none border-border/80 hidden sm:inline-flex">
                        <a href={gen.canonicalUrl} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </Button>
                      {!gen.saved && (
                        <Button
                          size="sm"
                          className="rounded-none bg-primary hover:bg-primary/90"
                          onClick={() => handleSave(gen.id)}
                          disabled={saveGeneration.isPending}
                        >
                          Save
                        </Button>
                      )}
                    </>
                  )}
                  {gen.status === "failed" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-none border-border/80"
                      onClick={() => handleRetry(gen.id)}
                      disabled={regenerate.isPending}
                    >
                      {regenerate.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCcw className="w-3.5 h-3.5 mr-1.5" />}
                      Retry
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
