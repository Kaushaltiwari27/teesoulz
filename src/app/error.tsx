'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import * as Sentry from '@sentry/nextjs';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
    console.error('[Storefront Error Boundary]', error);
  }, [error]);

  return (
    <div className="bg-[#080808] text-white min-h-[70vh] flex items-center justify-center py-20 px-4">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="w-12 h-12 rounded-full bg-red-950/60 border border-red-800/60 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6 text-red-400" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold uppercase tracking-tight text-white">
            SOMETHING WENT WRONG
          </h1>
          <p className="text-xs text-[#A0A0A0] leading-relaxed">
            An unexpected error occurred while rendering this page. Please try again or return to the storefront.
          </p>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            onClick={() => reset()}
            className="w-full sm:w-auto bg-white text-black px-8 py-3.5 text-xs font-bold uppercase tracking-widest hover:bg-[#E5E5E5] transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Try Again</span>
          </button>
          <Link
            href="/"
            className="w-full sm:w-auto border border-[#333333] hover:border-white text-white px-8 py-3.5 text-xs font-bold uppercase tracking-widest transition-colors"
          >
            Return Home
          </Link>
        </div>
      </div>
    </div>
  );
}
