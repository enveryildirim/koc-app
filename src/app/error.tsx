"use client";

import { useEffect } from "react";
import { captureBrowserError } from "@/shared/error-tracking-client";

export default function AppError({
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
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-20 text-center">
      <h1 className="text-xl font-semibold">Beklenmeyen bir hata oluştu.</h1>
      <p className="text-sm text-lead">
        İşleminiz tamamlanamadı. Sorun sürerse lütfen yeniden deneyin.
      </p>
      <button
        type="button"
        onClick={reset}
        className="rounded-lg border border-rule px-4 py-2 text-sm font-medium hover:opacity-80"
      >
        Tekrar dene
      </button>
    </div>
  );
}
