import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useListSavedLooks } from "@workspace/api-client-react";
import { ArrowRight, Sparkles } from "lucide-react";

export default function Home() {
  const { data: looks = [] } = useListSavedLooks();

  return (
    <div className="flex flex-col w-full">
      {/* Hero Section */}
      <section className="relative w-full min-h-[80vh] flex items-center justify-center overflow-hidden">
        {/* Abstract luxury background elements */}
        <div className="absolute inset-0 bg-background pointer-events-none">
          <div className="absolute top-[-10%] right-[-5%] w-[50%] h-[50%] bg-accent/5 blur-[120px] rounded-full" />
          <div className="absolute bottom-[-10%] left-[-5%] w-[40%] h-[40%] bg-primary/5 blur-[100px] rounded-full" />
        </div>
        
        <div className="container px-4 md:px-8 relative z-10 flex flex-col items-center text-center max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-8 duration-1000">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-border/60 bg-white/50 backdrop-blur-sm text-xs tracking-widest uppercase font-medium mb-4">
            <Sparkles className="w-3 h-3 text-primary" />
            <span>AI Virtual Try-On</span>
          </div>
          
          <h1 className="text-5xl md:text-7xl font-serif leading-[1.1] text-primary">
            See the garment <br />
            <span className="italic text-foreground/80">on you</span> before you buy.
          </h1>
          
          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl font-light leading-relaxed">
            Aline is your personal styling assistant. Provide a link to any product, upload your reference photos, and instantly preview how it looks on your body.
          </p>
          
          <div className="flex flex-col sm:flex-row items-center gap-4 pt-8">
            <Button asChild size="lg" className="h-14 px-8 text-base font-normal tracking-wide bg-primary hover:bg-primary/90 rounded-none w-full sm:w-auto">
              <Link href="/try-on">
                Start Trying On <ArrowRight className="ml-2 w-4 h-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-14 px-8 text-base font-normal tracking-wide rounded-none w-full sm:w-auto border-border/80 hover:bg-muted">
              <Link href="/profile">
                Set up Profile
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-24 bg-white">
        <div className="container px-4 md:px-8 mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-serif text-primary">The Process</h2>
            <div className="w-12 h-[1px] bg-accent mx-auto mt-6" />
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-12 md:gap-8 max-w-5xl mx-auto">
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="w-16 h-16 rounded-full border border-border flex items-center justify-center text-xl font-serif text-primary">1</div>
              <h3 className="text-xl font-medium">Your Profile</h3>
              <p className="text-muted-foreground font-light leading-relaxed">Upload a few photos of yourself in fitted clothing and define your measurements.</p>
            </div>
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="w-16 h-16 rounded-full border border-border flex items-center justify-center text-xl font-serif text-primary">2</div>
              <h3 className="text-xl font-medium">The Product</h3>
              <p className="text-muted-foreground font-light leading-relaxed">Paste a product URL from almost any retailer. Aline extracts the product details and imagery automatically.</p>
            </div>
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="w-16 h-16 rounded-full border border-border flex items-center justify-center text-xl font-serif text-primary">3</div>
              <h3 className="text-xl font-medium">The Reveal</h3>
              <p className="text-muted-foreground font-light leading-relaxed">View a preview render of yourself wearing the exact garment, true to color and drape.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Saved Looks Preview */}
      {looks && looks.length > 0 && (
        <section className="py-24 bg-muted/30 border-t border-border/40">
          <div className="container px-4 md:px-8 mx-auto max-w-6xl">
            <div className="flex items-end justify-between mb-12">
              <div>
                <h2 className="text-3xl font-serif text-primary mb-2">Your Wardrobe</h2>
                <p className="text-muted-foreground font-light">Recent pieces you've tried on.</p>
              </div>
              <Button asChild variant="ghost" className="font-normal hover:bg-transparent hover:text-primary">
                <Link href="/looks">View all looks <ArrowRight className="ml-2 w-4 h-4" /></Link>
              </Button>
            </div>
            
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
              {looks.slice(0, 4).map((look, i) => (
                <Link key={look.id} href={`/looks`} className="group block cursor-pointer">
                  <div className="aspect-[3/4] relative overflow-hidden bg-muted mb-4">
                    {look.generatedImageUrl ? (
                      <img src={look.generatedImageUrl} alt={look.productName} className="object-cover w-full h-full transition-transform duration-700 group-hover:scale-105" />
                    ) : (
                      <img src={look.originalImageUrl} alt={look.productName} className="object-cover w-full h-full transition-transform duration-700 group-hover:scale-105 opacity-80" />
                    )}
                  </div>
                  <h4 className="text-sm font-medium line-clamp-1 group-hover:text-primary transition-colors">{look.productName}</h4>
                  <p className="text-xs text-muted-foreground">{look.retailerName}</p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
