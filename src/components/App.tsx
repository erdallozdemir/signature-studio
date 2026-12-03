"use client";

import { PreferencesProvider } from "@/i18n";
import { ToastProvider } from "./Toaster";
import { Studio } from "./studio/Studio";

export function App() {
  return (
    <PreferencesProvider>
      <ToastProvider>
        <Studio />
      </ToastProvider>
    </PreferencesProvider>
  );
}
