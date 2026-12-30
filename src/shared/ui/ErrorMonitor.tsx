"use client";

import { useEffect } from "react";
import { initBrowserErrorTracking } from "@/shared/error-tracking-client";

export default function ErrorMonitor({ dsn, release }: { dsn: string; release: string }) {
  useEffect(() => {
    initBrowserErrorTracking(dsn, release);
  }, [dsn, release]);
  return null;
}
