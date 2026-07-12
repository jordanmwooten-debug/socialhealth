import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  const navLinks = [
    { href: "/try-on", label: "Try-On" },
    { href: "/looks", label: "Looks" },
    { href: "/profile", label: "Profile" },
  ];

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background selection:bg-primary selection:text-primary-foreground">
      <header className="sticky top-0 z-50 w-full border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="font-serif text-2xl tracking-widest uppercase hover:opacity-80 transition-opacity">
            Aline
          </Link>
          
          <nav className="flex items-center gap-6">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "text-sm font-medium transition-colors hover:text-primary relative py-1",
                  location === link.href ? "text-primary" : "text-muted-foreground"
                )}
              >
                {link.label}
                {location === link.href && (
                  <span className="absolute bottom-0 left-0 w-full h-[1px] bg-primary animate-in fade-in zoom-in-95" />
                )}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main className="flex-1 flex flex-col">
        {children}
      </main>

      <footer className="border-t border-border/50 bg-background py-8 md:py-12 mt-auto">
        <div className="container mx-auto px-4 md:px-8 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex flex-col items-center md:items-start">
            <span className="font-serif text-xl tracking-widest uppercase mb-2">Aline</span>
            <span className="text-xs text-muted-foreground">Virtual Try-On Companion</span>
          </div>
          <p className="text-xs text-muted-foreground">&copy; {new Date().getFullYear()} Aline. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
