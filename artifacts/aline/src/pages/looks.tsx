import { useState } from "react";
import { 
  useListSavedLooks, 
  useClearSavedLooks, 
  getListSavedLooksQueryKey 
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { StorageImage } from "@/components/storage-image";
import { Trash2, ExternalLink, Sparkles, Download, Loader2 } from "lucide-react";
import { Link } from "wouter";
import { downloadImageAsJpeg, slugifyFilename } from "@/lib/downloadImage";
import { useToast } from "@/hooks/use-toast";

export default function Looks() {
  const { data: looks = [], isLoading } = useListSavedLooks();
  const clearLooks = useClearSavedLooks();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [imageBlobs, setImageBlobs] = useState<Record<number, Blob>>({});
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const handleClear = () => {
    if (confirm("Are you sure you want to clear all saved looks?")) {
      clearLooks.mutate(undefined, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListSavedLooksQueryKey() });
        }
      });
    }
  };

  const handleDownload = async (look: (typeof looks)[number]) => {
    const blob = imageBlobs[look.id];
    if (!blob) return;
    setDownloadingId(look.id);
    try {
      const filename = `${slugifyFilename(look.productName || "look")}.jpg`;
      // JPEG is the format Instagram re-encodes photo uploads to anyway, and
      // produces a much smaller file than PNG for a photographic try-on image.
      await downloadImageAsJpeg(blob, filename);
    } catch (err) {
      toast({
        title: "Couldn't download this look",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="container mx-auto px-4 md:px-8 py-12 max-w-7xl animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-6">
        <div>
          <h1 className="text-4xl font-serif text-primary mb-3">Your Looks</h1>
          <p className="text-muted-foreground font-light max-w-xl">
            A curated archive of the garments you've explored. Save your favorite tries here to build your virtual wardrobe.
          </p>
        </div>
        
        {looks.length > 0 && (
          <Button 
            variant="ghost" 
            onClick={handleClear}
            disabled={clearLooks.isPending}
            className="text-muted-foreground hover:text-destructive shrink-0"
          >
            <Trash2 className="w-4 h-4 mr-2" />
            Clear Archive
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 md:gap-8">
          {Array(8).fill(0).map((_, i) => (
            <div key={i} className="aspect-[3/4] bg-muted animate-pulse border border-border/40" />
          ))}
        </div>
      ) : looks.length === 0 ? (
        <div className="min-h-[40vh] flex flex-col items-center justify-center border border-dashed border-border/60 bg-white/30 p-12 text-center">
          <Sparkles className="w-8 h-8 text-primary/30 mb-4" />
          <h3 className="font-serif text-xl mb-2">Your archive is empty</h3>
          <p className="text-muted-foreground font-light mb-6">You haven't saved any try-on results yet.</p>
          <Button asChild className="rounded-none px-8 h-12 bg-primary hover:bg-primary/90">
            <Link href="/try-on">Try Something On</Link>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 md:gap-8">
          {looks.map((look, i) => (
            <div 
              key={look.id} 
              className="group flex flex-col animate-in fade-in slide-in-from-bottom-4"
              style={{ animationDelay: `${i * 100}ms`, animationFillMode: "both" }}
            >
              <div className="relative aspect-[3/4] mb-4 overflow-hidden bg-muted border border-border/50">
                {look.generatedImageUrl ? (
                  <StorageImage
                    objectPath={look.generatedImageUrl}
                    alt={look.productName}
                    className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-105"
                    onBlobLoaded={(blob) =>
                      setImageBlobs((prev) => (prev[look.id] ? prev : { ...prev, [look.id]: blob }))
                    }
                  />
                ) : (
                  <img
                    src={look.originalImageUrl}
                    alt={look.productName}
                    className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-105"
                  />
                )}
                
                {/* Overlay actions */}
                <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center gap-3">
                  {look.generatedImageUrl && (
                    <button
                      type="button"
                      onClick={() => handleDownload(look)}
                      disabled={!imageBlobs[look.id] || downloadingId === look.id}
                      title="Download for Instagram (JPEG)"
                      className="h-10 px-4 bg-white text-primary flex items-center justify-center text-sm font-medium hover:bg-white/90 transition-colors shadow-lg disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {downloadingId === look.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          Save <Download className="ml-2 w-3 h-3" />
                        </>
                      )}
                    </button>
                  )}
                  <a 
                    href={look.canonicalUrl} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="h-10 px-4 bg-white text-primary flex items-center justify-center text-sm font-medium hover:bg-white/90 transition-colors shadow-lg"
                  >
                    Buy <ExternalLink className="ml-2 w-3 h-3" />
                  </a>
                </div>
              </div>
              
              <div className="px-1">
                {look.items.length > 1 ? (
                  <>
                    <h3 className="font-medium text-sm leading-tight mb-1 text-primary group-hover:text-black transition-colors">
                      The Look ({look.items.length} items)
                    </h3>
                    <div className="mt-2 space-y-1.5">
                      {look.items.map((item) => (
                        <div key={item.productId} className="flex items-center gap-2">
                          <div className="w-6 h-8 bg-muted overflow-hidden border border-border/50 shrink-0">
                            <img src={item.imageUrl} className="w-full h-full object-cover opacity-80" />
                          </div>
                          <span className="text-[10px] text-muted-foreground/70 uppercase tracking-wider line-clamp-1">
                            {item.productName}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <h3 className="font-medium text-sm leading-tight mb-1 text-primary group-hover:text-black transition-colors">{look.productName}</h3>
                    <p className="text-xs text-muted-foreground font-light tracking-wide uppercase">{look.retailerName}</p>
                    <div className="mt-3 flex items-center gap-2">
                      <div className="w-6 h-8 bg-muted overflow-hidden border border-border/50 shrink-0">
                         <img src={look.originalImageUrl} className="w-full h-full object-cover opacity-80" />
                      </div>
                      <span className="text-[10px] text-muted-foreground/60 uppercase tracking-wider">Original Item</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
