"use client";

import { useEffect } from "react";
import { captureBrowserError } from "@/shared/error-tracking-client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    captureBrowserError(error);
  }, [error]);

  return (
    <html lang="tr">
      <body className="flex min-h-screen items-center justify-center p-6 font-sans">
        <div className="flex max-w-md flex-col items-center gap-4 text-center">
          <h1 className="text-xl font-semibold">Beklenmeyen bir hata oluştu.</h1>
          <p className="text-sm opacity-75">
            Sayfa yüklenirken bir sorun oluştu. Lütfen tekrar deneyin.
          </p>
          <button
            type="button"
            onClick={reset}
            className="rounded-lg border px-4 py-2 text-sm font-medium"
          >
            Tekrar dene
          </button>
        </div>
      </body>
    </html>
  );
}
