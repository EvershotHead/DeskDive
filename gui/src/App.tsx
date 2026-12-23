import React, { useEffect, useRef, useState } from "react";
import { I18nProvider } from "./i18n";
import { AppProvider, useApp } from "./context/AppContext";
import { ToastProvider } from "./components/Primitives";
import Titlebar from "./components/Titlebar";
import Sidebar from "./components/Sidebar";
import ConsolePage from "./pages/ConsolePage";
import ModelsPage from "./pages/ModelsPage";
import ActivityPage from "./pages/ActivityPage";
import MemoryPage from "./pages/MemoryPage";
import ConnectPage from "./pages/ConnectPage";
import DiagnosticsPage from "./pages/DiagnosticsPage";
import SettingsPage from "./pages/SettingsPage";
import OnboardingModal from "./pages/OnboardingModal";

function Shell() {
  const { page, configBundle } = useApp();
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const initRef = useRef(false);

  useEffect(() => {
    if (configBundle && !initRef.current) {
      initRef.current = true;
      const hasProviders =
        Object.keys(configBundle.config?.providers ?? {}).length > 0;
      const dismissed = sessionStorage.getItem("deskdive.gui.onboarding_dismissed") === "1";
      if ((!hasProviders || !configBundle.exists) && !dismissed) {
        setOnboardingOpen(true);
      }
    }
  }, [configBundle]);

  return (
    <div className="flex h-full w-full flex-col app-ambient">
      <Titlebar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main
          className={`min-w-0 flex-1 ${
            page === "console" ? "overflow-hidden" : "overflow-y-auto"
          }`}
        >
          {page === "console" && <ConsolePage />}
          {page === "models" && <ModelsPage />}
          {page === "activity" && <ActivityPage />}
          {page === "memory" && <MemoryPage />}
          {page === "connect" && <ConnectPage />}
          {page === "diagnostics" && <DiagnosticsPage />}
          {page === "settings" && (
            <SettingsPage onOpenOnboarding={() => setOnboardingOpen(true)} />
          )}
        </main>
      </div>
      <OnboardingModal open={onboardingOpen} onClose={() => setOnboardingOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <I18nProvider initialLocale="zh-CN">
        <AppProvider>
          <Shell />
        </AppProvider>
      </I18nProvider>
    </ToastProvider>
  );
}
