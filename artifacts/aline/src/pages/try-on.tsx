import { useState, useEffect } from "react";
import { 
  useImportProduct, 
  useCreateManualProduct, 
  useListReferencePhotos,
  useCreateGeneration,
  useGetGeneration,
  useSaveGeneration,
  useCreateFeedback,
  useRegenerateGeneration,
  getGetGenerationQueryKey,
  Product,
  TryOnGeneration,
  FeedbackInputCategory,
  ReferencePhoto,
} from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { StorageImage } from "@/components/storage-image";
import { Link } from "wouter";
import { Loader2, Sparkles, Check, ArrowRight, X, AlertCircle, ShoppingBag, Plus } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";

// A single item the user has added to the outfit before generating.
type OutfitItem = { product: Product; imageUrl: string };

// Helper component for polling generation status
function GenerationResult({ 
  generationId, 
  onReset,
  onRetry,
}: { 
  generationId: number; 
  onReset: () => void;
  onRetry: (newGenerationId: number) => void;
}) {
  const { data: gen, isLoading, isError } = useGetGeneration(generationId, {
    query: {
      queryKey: getGetGenerationQueryKey(generationId),
      refetchInterval: (query) => {
        // Stop polling if completed, failed, or cancelled
        if (query.state.data && ['completed', 'failed', 'cancelled'].includes(query.state.data.status)) {
          return false;
        }
        return 2000; // poll every 2s
      }
    }
  });

  const { toast } = useToast();
  const saveGeneration = useSaveGeneration();
  const createFeedback = useCreateFeedback();
  const regenerate = useRegenerateGeneration();
  const { data: photos = [] } = useListReferencePhotos();
  const [isRetrying, setIsRetrying] = useState(false);

  const [isSaved, setIsSaved] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackCategory, setFeedbackCategory] = useState<string>("");
  const [feedbackComment, setFeedbackComment] = useState("");
  const [showChangePhoto, setShowChangePhoto] = useState(false);
  const [isSwappingPhoto, setIsSwappingPhoto] = useState(false);

  useEffect(() => {
    if (gen?.saved) setIsSaved(true);
  }, [gen?.saved]);

  const handleSave = () => {
    if (!gen) return;
    saveGeneration.mutate({ id: gen.id }, {
      onSuccess: () => {
        setIsSaved(true);
        toast({ title: "Saved to Wardrobe", description: "You can view this in your Looks." });
      }
    });
  };

  const handleChangePhoto = (photoId: number) => {
    if (!gen || photoId === gen.referencePhotoId) {
      setShowChangePhoto(false);
      return;
    }
    setIsSwappingPhoto(true);
    regenerate.mutate(
      { id: gen.id, data: { referencePhotoId: photoId } },
      {
        onSuccess: (newGen) => {
          setIsSwappingPhoto(false);
          setShowChangePhoto(false);
          onRetry(newGen.id);
        },
        onError: (err: any) => {
          setIsSwappingPhoto(false);
          toast({
            title: "Couldn't switch photo",
            description: err?.data?.error || "Please try again.",
            variant: "destructive",
          });
        },
      },
    );
  };

  const submitFeedback = () => {
    if (!gen || !feedbackCategory) return;
    createFeedback.mutate({
      data: {
        generationId: gen.id,
        category: feedbackCategory as FeedbackInputCategory,
        comment: feedbackComment || null
      }
    }, {
      onSuccess: () => {
        setShowFeedback(false);
        toast({ title: "Feedback submitted", description: "Thank you for helping improve Aline." });
      }
    });
  };

  if (isLoading || !gen || gen.status === 'queued' || gen.status === 'processing') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] animate-in fade-in duration-700">
        <div className="relative w-64 h-96 bg-muted mb-8 overflow-hidden border border-border/50">
           {/* Shimmer effect */}
           <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-shimmer" style={{ backgroundSize: "200% 100%" }} />
           <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/40 backdrop-blur-sm p-6 text-center">
             <Sparkles className="w-8 h-8 text-primary animate-pulse mb-4" />
             <h3 className="font-serif text-lg text-primary mb-1">Tailoring your look</h3>
             <p className="text-xs text-muted-foreground">This takes about 10-15 seconds. We are analyzing the garment drape and fit...</p>
           </div>
        </div>
      </div>
    );
  }

  if (gen.status === 'failed') {
    const handleRetry = () => {
      setIsRetrying(true);
      regenerate.mutate(
        { id: gen.id },
        {
          onSuccess: (newGen) => {
            setIsRetrying(false);
            onRetry(newGen.id);
          },
          onError: (err: any) => {
            setIsRetrying(false);
            toast({
              title: "Retry failed",
              description: err?.data?.error || "Could not start a new attempt. Please try again.",
              variant: "destructive",
            });
          },
        },
      );
    };

    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-center max-w-md mx-auto">
        <AlertCircle className="w-10 h-10 text-destructive mb-4" />
        <h3 className="font-serif text-2xl mb-2">Generation Failed</h3>
        <p className="text-muted-foreground font-light mb-8">
          {gen.errorMessage || "We couldn't process this image. The garment might be too complex or the reference photo wasn't clear enough."}
        </p>
        <div className="flex gap-4">
          <Button onClick={handleRetry} disabled={isRetrying} className="rounded-none h-12 px-8 bg-primary hover:bg-primary/90">
            {isRetrying ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
            Retry
          </Button>
          <Button onClick={onReset} variant="outline" className="rounded-none h-12 px-8">Start Over</Button>
        </div>
      </div>
    );
  }

  const items = gen.items;
  const isMultiItem = items.length > 1;

  return (
    <div className="w-full animate-in fade-in slide-in-from-bottom-8 duration-700">
      <div className="flex flex-col lg:flex-row gap-12">
        {/* Result Image */}
        <div className="lg:w-2/3">
          <div className="relative aspect-[3/4] bg-muted border border-border/50 shadow-sm overflow-hidden">
            {gen.generatedImageUrl && (
              <StorageImage objectPath={gen.generatedImageUrl} alt="Generated Result" className="w-full h-full object-cover" />
            )}
            <div className="absolute top-4 right-4 px-3 py-1.5 bg-black/40 backdrop-blur-md text-white text-xs font-medium tracking-widest uppercase rounded-sm flex items-center gap-2">
              <Sparkles className="w-3 h-3" />
              AI Preview
            </div>
          </div>
          <p className="text-center text-xs text-muted-foreground mt-4 font-light italic">
            * This is an AI-generated composite of your photo and the {isMultiItem ? "items" : "garment"}. Fit and colors are estimations, not a guarantee of final appearance.
          </p>
        </div>

        {/* Details & Actions */}
        <div className="lg:w-1/3 flex flex-col pt-4">
          <div className="mb-8 space-y-4">
            <h2 className="text-2xl font-serif text-primary leading-tight">
              {isMultiItem ? `The Look (${items.length} items)` : items[0]?.productName}
            </h2>
            {!isMultiItem && (
              <p className="text-sm uppercase tracking-widest text-muted-foreground">{items[0]?.retailerName}</p>
            )}

            {isMultiItem && (
              <div className="space-y-3">
                {items.map((item) => (
                  <div key={item.productId} className="flex items-center gap-3 border border-border/50 bg-white p-2">
                    <div className="w-12 h-16 bg-muted overflow-hidden border border-border/40 shrink-0">
                      <img src={item.imageUrl} alt={item.productName} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium leading-tight line-clamp-1">{item.productName}</p>
                      <p className="text-[11px] text-muted-foreground uppercase tracking-wider">{item.retailerName}</p>
                    </div>
                    <a
                      href={item.canonicalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 text-muted-foreground hover:text-primary transition-colors"
                      aria-label={`Shop ${item.productName}`}
                    >
                      <ShoppingBag className="w-4 h-4" />
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-4 mb-12">
            <Button 
              className="w-full rounded-none h-14 text-base bg-primary hover:bg-primary/90"
              onClick={handleSave}
              disabled={isSaved || saveGeneration.isPending}
            >
              {isSaved ? <><Check className="w-4 h-4 mr-2" /> Saved to Wardrobe</> : "Save Look"}
            </Button>
            {!isMultiItem && items[0] && (
              <Button 
                asChild
                variant="outline" 
                className="w-full rounded-none h-14 text-base border-border/80 hover:bg-muted"
              >
                <a href={items[0].canonicalUrl} target="_blank" rel="noopener noreferrer">
                  <ShoppingBag className="w-4 h-4 mr-2" />
                  Shop on {items[0].retailerName}
                </a>
              </Button>
            )}
          </div>

          <div className="mt-auto space-y-4 pt-8 border-t border-border/50">
            {photos.length > 1 && (
              <Button
                variant="outline"
                onClick={() => setShowChangePhoto(true)}
                className="w-full rounded-none h-12 border-border/80"
              >
                Change Photo
              </Button>
            )}
            <div className="flex gap-4">
              <Button variant="ghost" onClick={onReset} className="flex-1 rounded-none text-muted-foreground">
                Start Over
              </Button>
              <Button variant="ghost" onClick={() => setShowFeedback(true)} className="flex-1 rounded-none text-muted-foreground">
                Give Feedback
              </Button>
            </div>
          </div>
        </div>
      </div>

      <Dialog open={showFeedback} onOpenChange={setShowFeedback}>
        <DialogContent className="rounded-none border-border/80 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Feedback</DialogTitle>
            <DialogDescription className="font-light">Help us improve Aline's generation quality.</DialogDescription>
          </DialogHeader>
          <div className="space-y-6 py-4">
            <div className="space-y-3">
              <Label>Issue Category</Label>
              <Select onValueChange={setFeedbackCategory} value={feedbackCategory}>
                <SelectTrigger className="rounded-none bg-white">
                  <SelectValue placeholder="Select an issue..." />
                </SelectTrigger>
                <SelectContent className="rounded-none">
                  <SelectItem value="not_like_me">Doesn't look like me</SelectItem>
                  <SelectItem value="garment_changed">Garment looks different</SelectItem>
                  <SelectItem value="wrong_color">Wrong color</SelectItem>
                  <SelectItem value="body_shape_changed">Body shape distorted</SelectItem>
                  <SelectItem value="artifacts">AI artifacts/glitches</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-3">
              <Label>Additional Comments (Optional)</Label>
              <Textarea 
                className="rounded-none resize-none bg-white min-h-[100px]" 
                placeholder="What exactly was off?"
                value={feedbackComment}
                onChange={e => setFeedbackComment(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowFeedback(false)} className="rounded-none">Cancel</Button>
            <Button onClick={submitFeedback} disabled={!feedbackCategory || createFeedback.isPending} className="rounded-none bg-primary hover:bg-primary/90">
              Submit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showChangePhoto} onOpenChange={(open) => !isSwappingPhoto && setShowChangePhoto(open)}>
        <DialogContent className="rounded-none border-border/80 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Change Photo</DialogTitle>
            <DialogDescription className="font-light">
              Pick a different reference photo to regenerate this look on.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 py-2">
            {photos.map((photo: ReferencePhoto) => (
              <button
                key={photo.id}
                onClick={() => handleChangePhoto(photo.id)}
                disabled={isSwappingPhoto}
                className={`relative aspect-[3/4] bg-muted border overflow-hidden transition-all duration-300 disabled:opacity-60 ${photo.id === gen.referencePhotoId ? "border-primary ring-2 ring-primary ring-offset-2" : "border-border/50 hover:border-primary/50"}`}
              >
                <StorageImage objectPath={photo.objectPath} className="w-full h-full object-cover" />
                {photo.id === gen.referencePhotoId && (
                  <div className="absolute top-2 right-2 w-6 h-6 bg-primary rounded-full flex items-center justify-center text-white shadow-md">
                    <Check className="w-3 h-3" />
                  </div>
                )}
                {isSwappingPhoto && photo.id !== gen.referencePhotoId && (
                  <div className="absolute inset-0 flex items-center justify-center bg-background/40">
                    <Loader2 className="w-5 h-5 animate-spin text-primary" />
                  </div>
                )}
                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-2 pt-6">
                  <span className="text-[10px] text-white uppercase tracking-wider">{photo.label}</span>
                </div>
              </button>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowChangePhoto(false)} disabled={isSwappingPhoto} className="rounded-none">
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function TryOn() {
  const { toast } = useToast();
  const { data: photos = [], isLoading: isLoadingPhotos } = useListReferencePhotos();
  
  const importProduct = useImportProduct();
  const manualProduct = useCreateManualProduct();
  const createGeneration = useCreateGeneration();

  // State
  const [step, setStep] = useState<"url" | "manual" | "select-image" | "builder" | "photo" | "result">("url");
  const [urlInput, setUrlInput] = useState("");
  // The product just imported/created, awaiting an image pick before it's added to the outfit.
  const [pendingProduct, setPendingProduct] = useState<Product | null>(null);
  const [pendingImage, setPendingImage] = useState<string>("");
  // The outfit being built -- one or more items.
  const [items, setItems] = useState<OutfitItem[]>([]);
  const [selectedPhotoId, setSelectedPhotoId] = useState<number | null>(null);
  const [generationId, setGenerationId] = useState<number | null>(null);

  // Auto Import
  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput) return;

    importProduct.mutate({ data: { url: urlInput } }, {
      onSuccess: (data) => {
        setPendingProduct(data);
        setPendingImage(data.imageUrls[0] ?? "");
        setStep("select-image");
      },
      onError: (err: any) => {
        const serverMessage: string | undefined = err?.data?.error;
        if (err.status === 422) {
          toast({
            title: "Couldn't import that link",
            description: serverMessage || "We couldn't extract the product details from that page. Please enter them manually or try a different link.",
          });
          setStep("manual");
        } else if (err.status === 429) {
          toast({
            title: "Too many attempts",
            description: "You've hit the import rate limit. Wait a moment and try again.",
            variant: "destructive",
          });
        } else {
          toast({
            title: "Import failed",
            description: serverMessage || "Something went wrong reaching that store. Check the link and try again.",
            variant: "destructive",
          });
        }
      }
    });
  };

  // Manual Import form
  const handleManualSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const data = {
      productName: formData.get("productName") as string,
      retailerName: formData.get("retailerName") as string,
      imageUrl: formData.get("imageUrl") as string,
      canonicalUrl: urlInput || null
    };

    manualProduct.mutate({ data }, {
      onSuccess: (prod) => {
        setPendingProduct(prod);
        setPendingImage(prod.imageUrls[0] ?? "");
        setStep("select-image");
      },
      onError: (err: any) => {
        toast({
          title: "Couldn't save product",
          description: err?.data?.error || "Please check the fields and try again.",
          variant: "destructive",
        });
      }
    });
  };

  // Confirms the pending product + chosen image as an outfit item.
  const handleAddToLook = () => {
    if (!pendingProduct || !pendingImage) return;
    setItems(prev => [...prev, { product: pendingProduct, imageUrl: pendingImage }]);
    setPendingProduct(null);
    setPendingImage("");
    setUrlInput("");
    setStep("builder");
  };

  const handleRemoveItem = (productId: number) => {
    setItems(prev => prev.filter(item => item.product.id !== productId));
  };

  const startAddAnother = () => {
    setUrlInput("");
    setStep("url");
  };

  // Trigger Generation
  const handleGenerate = () => {
    if (items.length === 0 || !selectedPhotoId) return;

    createGeneration.mutate({
      data: {
        items: items.map(item => ({ productId: item.product.id, imageUrl: item.imageUrl })),
        referencePhotoId: selectedPhotoId, // the user's photo to composite onto
        quality: "preview"
      }
    }, {
      onSuccess: (gen) => {
        setGenerationId(gen.id);
        setStep("result");
      },
      onError: (err: any) => {
        toast({
          title: "Failed to start",
          description: err?.data?.error || "Could not start the generation. Please try again.",
          variant: "destructive",
        });
      }
    });
  };

  const resetFlow = () => {
    setStep("url");
    setUrlInput("");
    setPendingProduct(null);
    setPendingImage("");
    setItems([]);
    setGenerationId(null);
    setSelectedPhotoId(null);
  };

  return (
    <div className="container mx-auto px-4 md:px-8 py-12 lg:py-20 max-w-6xl">
      
      {step === "url" && (
        <div className="max-w-2xl mx-auto text-center space-y-8 animate-in fade-in slide-in-from-bottom-8">
          <div>
            <h1 className="text-4xl md:text-5xl font-serif text-primary mb-4">
              {items.length > 0 ? "Add Another Item" : "Start a Try-On"}
            </h1>
            <p className="text-muted-foreground font-light text-lg">
              {items.length > 0
                ? "Paste another product link to add it to your look."
                : "Paste a product link to see it on you."}
            </p>
          </div>
          
          <form onSubmit={handleUrlSubmit} className="relative max-w-xl mx-auto">
            <Input 
              value={urlInput}
              onChange={e => setUrlInput(e.target.value)}
              placeholder="https://www.example-store.com/products/..." 
              className="h-16 pl-6 pr-32 rounded-none border-border/80 text-base shadow-sm focus-visible:ring-primary/20 bg-white"
            />
            <Button 
              type="submit" 
              className="absolute right-1 top-1 bottom-1 rounded-none bg-primary hover:bg-primary/90 px-6"
              disabled={importProduct.isPending || !urlInput}
            >
              {importProduct.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowRight className="w-5 h-5" />}
            </Button>
          </form>

          <div className="pt-8 space-y-3">
            <p className="text-sm text-muted-foreground font-light">Don't have a link? <button onClick={() => setStep("manual")} className="underline hover:text-primary transition-colors">Enter details manually</button></p>
            {items.length > 0 && (
              <p className="text-sm text-muted-foreground font-light">
                <button onClick={() => setStep("builder")} className="underline hover:text-primary transition-colors">Back to your look ({items.length} item{items.length === 1 ? "" : "s"})</button>
              </p>
            )}
          </div>
        </div>
      )}

      {step === "manual" && (
        <div className="max-w-xl mx-auto animate-in fade-in slide-in-from-bottom-4">
          <div className="mb-8 flex items-center justify-between">
            <h2 className="text-3xl font-serif text-primary">Manual Entry</h2>
            <Button variant="ghost" size="icon" onClick={() => setStep(items.length > 0 ? "builder" : "url")}><X className="w-5 h-5" /></Button>
          </div>
          <Card className="rounded-none border-border/60 shadow-none bg-white/50 backdrop-blur-sm">
            <CardContent className="pt-6">
              <form onSubmit={handleManualSubmit} className="space-y-6">
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-wider text-muted-foreground">Product Name</Label>
                  <Input name="productName" required className="rounded-none bg-white" placeholder="e.g. 'Toile' Ivory Corset Dress" />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-wider text-muted-foreground">Retailer Name</Label>
                  <Input name="retailerName" required className="rounded-none bg-white" placeholder="e.g. Zara" />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-wider text-muted-foreground">Image URL</Label>
                  <Input name="imageUrl" required className="rounded-none bg-white" placeholder="https://..." />
                  <p className="text-[10px] text-muted-foreground mt-1">Right click the product image and copy image address.</p>
                </div>
                <Button type="submit" className="w-full rounded-none h-12 bg-primary hover:bg-primary/90" disabled={manualProduct.isPending}>
                  {manualProduct.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Continue"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {step === "select-image" && pendingProduct && (
        <div className="animate-in fade-in slide-in-from-bottom-4 max-w-xl mx-auto">
          <div className="mb-8 flex items-center justify-between">
            <h2 className="text-3xl font-serif text-primary">Choose the Image</h2>
            <Button variant="ghost" size="icon" onClick={() => { setPendingProduct(null); setStep(items.length > 0 ? "builder" : "url"); }}><X className="w-5 h-5" /></Button>
          </div>

          <div className="bg-white p-4 border border-border/50">
            <div className="aspect-[3/4] bg-muted mb-4 relative overflow-hidden">
               <img src={pendingImage} alt={pendingProduct.productName} className="w-full h-full object-cover" />
            </div>
            <h4 className="font-serif text-lg leading-tight mb-1 line-clamp-1">{pendingProduct.productName}</h4>
            <p className="text-xs text-muted-foreground uppercase tracking-wider">{pendingProduct.retailerName}</p>

            {pendingProduct.imageUrls.length > 1 && (
              <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
                {pendingProduct.imageUrls.map((url, i) => (
                  <button 
                    key={i} 
                    onClick={() => setPendingImage(url)}
                    className={`w-16 h-20 shrink-0 border transition-all ${pendingImage === url ? 'border-primary ring-1 ring-primary ring-offset-1' : 'border-transparent opacity-60 hover:opacity-100'}`}
                  >
                    <img src={url} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <Button 
            className="w-full mt-6 rounded-none h-14 text-base bg-primary hover:bg-primary/90"
            onClick={handleAddToLook}
            disabled={!pendingImage}
          >
            <Plus className="w-4 h-4 mr-2" /> Add to Look
          </Button>
        </div>
      )}

      {step === "builder" && (
        <div className="animate-in fade-in slide-in-from-bottom-4 max-w-2xl mx-auto">
          <div className="mb-10 text-center">
            <h2 className="text-3xl font-serif text-primary mb-2">Your Look</h2>
            <p className="text-muted-foreground font-light">
              {items.length} item{items.length === 1 ? "" : "s"} added. Add more, or continue to choose your photo.
            </p>
          </div>

          <div className="space-y-4 mb-8">
            {items.map(item => (
              <div key={item.product.id} className="flex items-center gap-4 border border-border/50 bg-white p-3">
                <div className="w-16 h-20 bg-muted overflow-hidden border border-border/40 shrink-0">
                  <img src={item.imageUrl} alt={item.product.productName} className="w-full h-full object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm leading-tight line-clamp-1">{item.product.productName}</p>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">{item.product.retailerName}</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="shrink-0 text-muted-foreground hover:text-destructive"
                  onClick={() => handleRemoveItem(item.product.id)}
                  aria-label={`Remove ${item.product.productName}`}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            <Button variant="outline" onClick={startAddAnother} className="flex-1 rounded-none h-14 border-border/80">
              <Plus className="w-4 h-4 mr-2" /> Add Another Item
            </Button>
            <Button
              onClick={() => setStep("photo")}
              disabled={items.length === 0}
              className="flex-1 rounded-none h-14 bg-primary hover:bg-primary/90"
            >
              Continue <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
          <div className="text-center mt-6">
            <Button variant="ghost" onClick={resetFlow} className="text-muted-foreground">Cancel</Button>
          </div>
        </div>
      )}

      {step === "photo" && items.length > 0 && (
        <div className="animate-in fade-in slide-in-from-bottom-4">
          <div className="mb-10 flex items-center justify-between">
            <div>
              <h2 className="text-3xl font-serif text-primary mb-2">Choose Your Photo</h2>
              <p className="text-muted-foreground font-light">
                Select the reference photo to try your {items.length === 1 ? "item" : `${items.length} items`} on.
              </p>
            </div>
            <Button variant="ghost" onClick={() => setStep("builder")}>Back</Button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-24">
            {/* Left: Outfit summary */}
            <div className="space-y-6">
              <div className="flex items-center gap-3 border-b border-border/50 pb-4">
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-serif">1</div>
                <h3 className="text-xl font-medium">The Look</h3>
              </div>

              <div className="space-y-3">
                {items.map(item => (
                  <div key={item.product.id} className="flex items-center gap-3 bg-white p-3 border border-border/50">
                    <div className="w-14 h-18 bg-muted overflow-hidden border border-border/40 shrink-0">
                      <img src={item.imageUrl} alt={item.product.productName} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-serif text-sm leading-tight mb-0.5 line-clamp-1">{item.product.productName}</h4>
                      <p className="text-[11px] text-muted-foreground uppercase tracking-wider">{item.product.retailerName}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Reference Photo */}
            <div className="space-y-6 flex flex-col">
              <div className="flex items-center gap-3 border-b border-border/50 pb-4">
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-serif">2</div>
                <h3 className="text-xl font-medium">Your Photo</h3>
              </div>
              
              <div className="flex-1 flex flex-col">
                {isLoadingPhotos ? (
                  <div className="grid grid-cols-2 gap-4">
                    <div className="aspect-[3/4] bg-muted animate-pulse border border-border/50" />
                    <div className="aspect-[3/4] bg-muted animate-pulse border border-border/50" />
                  </div>
                ) : photos.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-border/60 bg-white/30 p-8 text-center min-h-[300px]">
                    <p className="text-muted-foreground font-light mb-4">You need at least one reference photo.</p>
                    <Button asChild variant="outline" className="rounded-none border-border/80">
                      <Link href="/profile">Upload in Profile</Link>
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {photos.map(photo => (
                      <button 
                        key={photo.id}
                        onClick={() => setSelectedPhotoId(photo.id)}
                        className={`relative aspect-[3/4] bg-muted border overflow-hidden transition-all duration-300 ${selectedPhotoId === photo.id ? 'border-primary ring-2 ring-primary ring-offset-2 scale-[0.98]' : 'border-border/50 hover:border-primary/50'}`}
                      >
                        <StorageImage objectPath={photo.objectPath} className="w-full h-full object-cover" />
                        {selectedPhotoId === photo.id && (
                          <div className="absolute top-2 right-2 w-6 h-6 bg-primary rounded-full flex items-center justify-center text-white shadow-md animate-in zoom-in">
                            <Check className="w-3 h-3" />
                          </div>
                        )}
                        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-2 pt-6">
                           <span className="text-[10px] text-white uppercase tracking-wider">{photo.label}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                <div className="mt-auto pt-8">
                  <Button 
                    className="w-full rounded-none h-14 text-base bg-primary hover:bg-primary/90 transition-all shadow-lg"
                    onClick={handleGenerate}
                    disabled={!selectedPhotoId || createGeneration.isPending}
                  >
                    {createGeneration.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Sparkles className="w-4 h-4 mr-2" /> Generate Preview</>}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {step === "result" && generationId && (
        <GenerationResult 
          generationId={generationId} 
          onReset={resetFlow} 
          onRetry={setGenerationId}
        />
      )}

    </div>
  );
}
