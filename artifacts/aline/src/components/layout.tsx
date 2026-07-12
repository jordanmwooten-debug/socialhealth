import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { Show, useUser } from "@clerk/react";
import { LogoutButton } from "@/App";
import { ProfileSwitcher } from "@/components/profile-switcher";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { user } = useUser();

  const navLinks = [
    { href: "/try-on", label: "Try-On" },
    { href: "/looks", label: "Looks" },
    { href: "/history", label: "History" },
    { href: "/profile", label: "Profile" },
  ];

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background selection:bg-primary selection:text-primary-foreground">
      <header className="sticky top-0 z-50 w-full border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="font-serif text-2xl tracking-widest uppercase hover:opacity-80 transition-opacity shrink-0">
            Aline
          </Link>

          <Show when="signed-in">
            <nav className="flex items-center gap-6 flex-1 justify-center">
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

            <div className="flex items-center gap-4 shrink-0">
              <ProfileSwitcher />
              <div className="hidden md:flex flex-col items-end leading-tight">
                <span className="text-xs text-foreground/80 truncate max-w-[140px]">
                  {user?.primaryEmailAddress?.emailAddress ?? user?.fullName ?? "Account"}
                </span>
                <LogoutButton className="text-[11px] uppercase tracking-wider text-muted-foreground hover:text-primary transition-colors" />
              </div>
            </div>
          </Show>

          <Show when="signed-out">
            <nav className="flex items-center gap-4 shrink-0">
              <Link href="/sign-in" className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors">
                Sign In
              </Link>
              <Link
                href="/sign-up"
                className="text-sm font-medium px-4 py-2 bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                Sign Up
              </Link>
            </nav>
          </Show>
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
