import AccountMenu from "@/components/AccountMenu";
import ClubEntry from "./pages/ClubEntry";
import { lazy, Suspense, useEffect, useState } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Link, Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { MessageSquareText } from "lucide-react";
import { OPEN_ASK_WENGER_EVENT } from "@/lib/ask-wenger";
import { deferVisit } from "@/lib/defer-visit";
import { ThemeProvider } from "./contexts/ThemeContext";
import { LangProvider, useLang } from "./contexts/LangContext";
const Home = lazy(() => import("./pages/Home"));
const SpotAdmin = lazy(() => import("./pages/SpotAdmin"));
const SpotInvestments = lazy(() => import("./pages/SpotInvestments"));
const Deribit = lazy(() => import("./pages/Deribit"));
const Analytics = lazy(() => import("./pages/Analytics"));
const Faq = lazy(() => import("./pages/Faq"));
const CommunityAdmin = lazy(() => import("./pages/CommunityAdmin"));
const About = lazy(() => import("./pages/About"));
const FeedbackWidget = lazy(() => import("./components/FeedbackWidget"));
const AskWengerDialog = lazy(() => import("./components/AskWengerDialog"));
const Courses = lazy(() => import("./pages/Courses"));
const CourseAdmin = lazy(() => import("./pages/CourseAdmin"));
const SidebarDemo = lazy(() => import("./pages/SidebarDemo"));
import { trpc } from "@/lib/trpc";

function PersonalCenter() {
  const { lang } = useLang();
  return (
    <main className="min-h-dvh bg-background px-6 py-10 text-foreground">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
            ← {lang === "zh" ? "返回实盘看板" : "Back to dashboard"}
          </Link>
          <AccountMenu />
        </div>
        <h1 className="mt-10 text-4xl">{lang === "zh" ? "个人中心" : "Personal center"}</h1>
      </div>
    </main>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/"><ClubEntry><Home /></ClubEntry></Route>
      <Route path="/spot-investments/admin"><ClubEntry><SpotAdmin /></ClubEntry></Route>
      <Route path="/spot-investments"><ClubEntry><SpotInvestments /></ClubEntry></Route>
      <Route path="/account"><ClubEntry><PersonalCenter /></ClubEntry></Route>
      <Route path="/deribit"><ClubEntry><Deribit /></ClubEntry></Route>
      <Route path={"/courses"} component={Courses} />
      <Route path={"/courses/admin"} component={CourseAdmin} />
      <Route path={"/faq"} component={Faq} />
      <Route path="/about/admin"><ClubEntry><CommunityAdmin /></ClubEntry></Route>
      <Route path="/about/preview"><ClubEntry><About preview /></ClubEntry></Route>
      <Route path="/about"><About /></Route>
      <Route path={"/analytics"} component={Analytics} />
      <Route path={"/sidebar-demo"} component={SidebarDemo} />
      <Route path={"/404"} component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function AnalyticsTracker() {
  const trackMutation = trpc.analytics.track.useMutation();
  const updateDurationMutation = trpc.analytics.updateDuration.useMutation();

  useEffect(() => {
    const startTime = Date.now();
    const page = window.location.pathname;
    const referrer = document.referrer;
    let visitId: number | null = null;
    let duration: number | undefined;
    const visit = deferVisit(() => {
      const endpoint = import.meta.env.VITE_ANALYTICS_ENDPOINT;
      const siteId = import.meta.env.VITE_ANALYTICS_WEBSITE_ID;
      if (endpoint && siteId) {
        const script = document.createElement("script");
        script.src = endpoint + "/umami";
        script.dataset.websiteId = siteId;
        script.async = true;
        document.head.appendChild(script);
      }
      trackMutation.mutateAsync({
        page,
        userAgent: navigator.userAgent,
        referrer,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }).then(res => {
        visitId = res?.id ?? null;
        if (visitId != null && duration !== undefined) {
          updateDurationMutation.mutate({ id: visitId, duration });
        }
      }).catch(() => {});
    });

    const sendDuration = () => {
      if (duration !== undefined) return;
      duration = Math.round((Date.now() - startTime) / 1000);
      if (visitId != null) updateDurationMutation.mutate({ id: visitId, duration });
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") sendDuration();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", sendDuration);
    return () => {
      visit.cancel();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", sendDuration);
    };
    // Intentionally mount-only: the mutation objects are recreated each render,
    // so depending on them would re-run this effect and re-track in a loop.
  }, []);

  return null;
}

function DialogLaunchers() {
  const { tr } = useLang();
  // undefined until the first click. Keep drafts mounted once opened.
  const [feedback, setFeedback] = useState<boolean>();
  const [ask, setAsk] = useState<boolean>();
  useEffect(() => {
    const open = () => setAsk(true);
    window.addEventListener(OPEN_ASK_WENGER_EVENT, open);
    return () => window.removeEventListener(OPEN_ASK_WENGER_EVENT, open);
  }, []);
  return (
    <>
      <button
        type="button"
        aria-label={tr.feedback}
        title={tr.feedback}
        aria-haspopup="dialog"
        aria-expanded={!!feedback}
        onClick={() => setFeedback(true)}
        className="fixed bottom-6 right-6 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
      >
        <MessageSquareText className="h-5 w-5" />
      </button>
      <Suspense fallback={<span role="status" className="sr-only">{tr.loading}</span>}>
        {feedback !== undefined && <FeedbackWidget open={feedback} setOpen={setFeedback} />}
        {ask !== undefined && <AskWengerDialog open={ask} setOpen={setAsk} />}
      </Suspense>
    </>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider
        defaultTheme="light"
        switchable
      >
        <LangProvider>
          <TooltipProvider>
            <Toaster />
            <AnalyticsTracker />
            <Suspense fallback={<p className="p-8" role="status">正在加载…</p>}><Router /></Suspense>
            <DialogLaunchers />
          </TooltipProvider>
        </LangProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
