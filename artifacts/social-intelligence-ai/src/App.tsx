import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import { AppShell } from '@/components/AppShell';
import { DatasetProvider } from '@/lib/dataEngine/DatasetContext';
import { AiConsentProvider } from '@/lib/dataEngine/AiConsentContext';
import { initSettings } from '@/lib/dataEngine/settings';
import HomePage from '@/pages/Home';
import UploadPage from '@/pages/Upload';
import DataQualityPage from '@/pages/DataQuality';
import PerformanceDashboardPage from '@/pages/PerformanceDashboard';
import ContentCategoriesPage from '@/pages/ContentCategories';
import CaptionAnalyzerPage from '@/pages/CaptionAnalyzer';
import ContentStrategyPage from '@/pages/ContentStrategy';
import ExportCenterPage from '@/pages/ExportCenter';
import SettingsPage from '@/pages/Settings';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
    },
  },
});

function Router() {
  return (
    <Switch>
      <Route path="/" component={HomePage} />
      <Route path="/upload" component={UploadPage} />
      <Route path="/data-quality" component={DataQualityPage} />
      <Route path="/dashboard" component={PerformanceDashboardPage} />
      <Route path="/categories" component={ContentCategoriesPage} />
      <Route path="/caption-analyzer" component={CaptionAnalyzerPage} />
      <Route path="/strategy" component={ContentStrategyPage} />
      <Route path="/export" component={ExportCenterPage} />
      <Route path="/settings" component={SettingsPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

initSettings();

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <DatasetProvider>
        <AiConsentProvider>
          <TooltipProvider>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
              <AppShell>
                <Router />
              </AppShell>
            </WouterRouter>
            <Toaster />
          </TooltipProvider>
        </AiConsentProvider>
      </DatasetProvider>
    </QueryClientProvider>
  );
}

export default App;
