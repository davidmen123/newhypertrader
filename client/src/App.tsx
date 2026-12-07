import { useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import FeedbackWidget from "./components/FeedbackWidget";
import AskWengerDialog from "./components/AskWengerDialog";
import { ThemeProvider } from "./contexts/ThemeContext";
import { LangProvider } from "./contexts/LangContext";
import Home from "./pages/Home";
import Deribit from "./pages/Deribit";
import Analytics from "./pages/Analytics";
import Faq from "./pages/Faq";
import About from "./pages/About";
import Courses from "./pages/Courses";
import CourseAdmin from "./pages/CourseAdmin";
import SidebarDemo from "./pages/SidebarDemo";
import { trpc } from "@/lib/trpc";

function Router() {
  return (
    <Switch>
      <Route path={"/"} component={Home} />
      <Route path={"/deribit"} component={Deribit} />
      <Route path={"/courses"} component={Courses} />
      <Route path={"/courses/admin"} component={CourseAdmin} />
      <Route path={"/faq"} component={Faq} />
      <Route path={"/about"} component={About} />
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
    let visitId: number | null = null;
    let durationSent = false;

    // One row per visit: insert on load, capture its id.
    trackMutation
      .mutateAsync({
        page: window.location.pathname,
        userAgent: navigator.userAgent,
        referrer: document.referrer,
        // Silent read of the device timezone (no permission prompt) — the
        // server cross-checks it against the IP's country to flag proxies.
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      })
      .then((res) => {
        visitId = res?.id ?? null;
      })
      .catch(() => {});

    // On leave, update that row's dwell time instead of inserting a new one.
    // visibilitychange→hidden fires more reliably than beforeunload on mobile.
    const sendDuration = () => {
      if (durationSent || visitId == null) return;
      durationSent = true;
      const duration = Math.round((Date.now() - startTime) / 1000);
      updateDurationMutation.mutate({ id: visitId, duration });
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") sendDuration();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", sendDuration);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", sendDuration);
    };
    // Intentionally mount-only: the mutation objects are recreated each render,
    // so depending on them would re-run this effect and re-track in a loop.
  }, []);

  return null;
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
            <Router />
            <AskWengerDialog />
            <FeedbackWidget />
          </TooltipProvider>
        </LangProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
