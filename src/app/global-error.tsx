'use client';

import React, { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en-IN">
      <body className="bg-[#080808] text-white min-h-screen flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full text-center space-y-5">
          <h1 className="text-2xl font-extrabold uppercase tracking-tight">
            CRITICAL APPLICATION ERROR
          </h1>
          <p className="text-xs text-[#A0A0A0]">
            Something went wrong at the root level. Our team has been notified.
          </p>
          <button
            onClick={() => reset()}
            className="bg-white text-black px-8 py-3 text-xs font-bold uppercase tracking-widest hover:bg-[#E5E5E5] cursor-pointer"
          >
            Reload Application
          </button>
        </div>
      </body>
    </html>
  );
}
