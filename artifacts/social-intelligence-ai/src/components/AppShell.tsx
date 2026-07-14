import { Link, useLocation } from "wouter";
import type { ReactNode } from "react";
import {
  BarChart3,
  FileSpreadsheet,
  Home,
  LayoutGrid,
  MessageSquareText,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Target,
  Upload as UploadIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useDataset } from "@/lib/dataEngine/DatasetContext";
import { Badge } from "@/components/ui/badge";

interface NavItem {
  href: string;
  label: string;
  icon: typeof Home;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/upload", label: "Upload Data", icon: UploadIcon },
  { href: "/data-quality", label: "Data Quality", icon: ShieldCheck },
  { href: "/dashboard", label: "Performance Dashboard", icon: BarChart3 },
  { href: "/categories", label: "Content Categories", icon: LayoutGrid },
  { href: "/caption-analyzer", label: "AI Caption Analyzer", icon: MessageSquareText },
  { href: "/strategy", label: "Content Strategy", icon: Target },
  { href: "/export", label: "Export Center", icon: FileSpreadsheet },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

export function AppShell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const { dataset, isDemo } = useDataset();

  return (
    <div className="flex min-h-screen w-full bg-background">
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-sidebar text-sidebar-foreground border-r border-sidebar-border">
        <div className="flex items-center gap-2 px-5 h-16 border-b border-sidebar-border">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-purple-500">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          <span className="font-semibold text-sm tracking-tight">Social Intelligence AI</span>
        </div>
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = location === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                data-testid={`nav-link-${item.label.toLowerCase().replace(/\s+/g, "-")}`}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors hover-elevate",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/80",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="px-4 py-4 border-t border-sidebar-border text-xs text-sidebar-foreground/60">
          {dataset ? (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate">{dataset.fileName}</span>
                {isDemo && (
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                    Demo
                  </Badge>
                )}
              </div>
              <div>{dataset.cleanedPosts.length} posts loaded</div>
            </div>
          ) : (
            <span>No dataset loaded yet</span>
          )}
        </div>
      </aside>
      <div className="flex-1 md:ml-64 flex flex-col min-w-0">
        <MobileNav location={location} />
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}

function MobileNav({ location }: { location: string }) {
  return (
    <header className="md:hidden flex items-center gap-2 h-14 px-4 border-b border-border bg-card sticky top-0 z-10">
      <Sparkles className="h-5 w-5 text-primary" />
      <span className="font-semibold text-sm">Social Intelligence AI</span>
      <nav className="ml-auto flex gap-1 overflow-x-auto">
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "text-xs px-2 py-1 rounded-md whitespace-nowrap",
              location === item.href ? "bg-primary text-primary-foreground" : "text-muted-foreground",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
