import { useLocation } from "wouter";
import { ArrowRight, BarChart3, LayoutGrid, Lock, Sparkles, Target, Upload, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useDataset } from "@/lib/dataEngine/DatasetContext";
import { getDemoPosts, getDemoQualityReport } from "@/lib/dataEngine/demoData";

const BENEFITS = [
  {
    icon: BarChart3,
    title: "Understand performance",
    description:
      "See engagement rates, reach, and trends across every platform in one performance dashboard.",
  },
  {
    icon: LayoutGrid,
    title: "Classify content automatically",
    description:
      "AI groups your posts into content categories so you can see what themes actually work.",
  },
  {
    icon: Target,
    title: "Plan future posts with AI",
    description:
      "Turn what worked into a content strategy, calendar, and monthly report -- automatically.",
  },
];

const WORKFLOW_STEPS = [
  { label: "Upload", description: "Bring your CSV or Excel export" },
  { label: "Clean", description: "We standardize and validate your data" },
  { label: "Analyze", description: "See performance & AI classification" },
  { label: "Plan", description: "Get an AI content strategy" },
];

export default function HomePage() {
  const [, navigate] = useLocation();
  const { setDataset } = useDataset();

  function loadDemoDataset() {
    const posts = getDemoPosts();
    const report = getDemoQualityReport(posts);
    setDataset({
      id: "demo-dataset",
      source: "demo",
      fileName: "demo_social_posts.csv",
      uploadedAt: new Date().toISOString(),
      columnMapping: {},
      originalHeaders: [],
      originalRows: [],
      cleanedPosts: posts,
      qualityReport: report,
    });
    navigate("/dashboard");
  }

  return (
    <div>
      <section className="border-b border-border bg-gradient-to-b from-primary/5 to-transparent">
        <div className="max-w-5xl mx-auto px-6 py-20 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-medium text-primary mb-6">
            <Sparkles className="h-3.5 w-3.5" />
            AI-powered social content intelligence
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-foreground">
            Social Intelligence AI
          </h1>
          <p className="mt-4 text-lg text-muted-foreground max-w-2xl mx-auto">
            Turn historical social content into smarter future strategy.
          </p>
          <p className="mt-4 text-sm text-muted-foreground max-w-2xl mx-auto">
            Upload your post history from Facebook, Instagram, or LinkedIn and get instant
            performance analysis, automatic content classification, and an AI-generated
            strategy for what to post next -- all without sending your data anywhere you
            don't control.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button
              size="lg"
              data-testid="button-upload-cta"
              onClick={() => navigate("/upload")}
              className="gap-2"
            >
              <Upload className="h-4 w-4" />
              Upload Your Data
              <ArrowRight className="h-4 w-4" />
            </Button>
            <Button
              size="lg"
              variant="outline"
              data-testid="button-try-demo"
              onClick={loadDemoDataset}
              className="gap-2"
            >
              <Wand2 className="h-4 w-4" />
              Try the Demo Dataset
            </Button>
          </div>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-16">
        <div className="grid sm:grid-cols-3 gap-5">
          {BENEFITS.map((benefit) => (
            <Card key={benefit.title} className="hover-elevate">
              <CardHeader>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 mb-2">
                  <benefit.icon className="h-5 w-5 text-primary" />
                </div>
                <CardTitle className="text-base">{benefit.title}</CardTitle>
                <CardDescription>{benefit.description}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 pb-16">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">How it works</CardTitle>
            <CardDescription>From raw export to actionable strategy in four steps.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row items-stretch gap-3">
              {WORKFLOW_STEPS.map((step, i) => (
                <div key={step.label} className="flex-1 flex items-center gap-3">
                  <div className="flex-1 rounded-lg border border-border bg-muted/40 p-4">
                    <div className="text-xs font-semibold text-primary mb-1">Step {i + 1}</div>
                    <div className="font-medium text-sm">{step.label}</div>
                    <div className="text-xs text-muted-foreground mt-1">{step.description}</div>
                  </div>
                  {i < WORKFLOW_STEPS.length - 1 && (
                    <ArrowRight className="hidden sm:block h-4 w-4 text-muted-foreground shrink-0" />
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="max-w-5xl mx-auto px-6 pb-20">
        <Card className="bg-muted/30">
          <CardContent className="flex items-start gap-3 pt-6">
            <Lock className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
            <div className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Your data stays with you.</span>{" "}
              All file parsing and cleaning happens in your browser. Nothing is uploaded to a
              server unless you explicitly use an AI feature that requires it, and your dataset
              is only saved locally on this device when you choose to keep it (see Settings).
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
