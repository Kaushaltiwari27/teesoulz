'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { ArrowRight, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [hasValidSession, setHasValidSession] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let isMounted = true;

    const initRecoverySession = async () => {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));

        const urlError =
          searchParams.get('error_description') ||
          searchParams.get('error') ||
          hashParams.get('error_description') ||
          hashParams.get('error');

        if (urlError) {
          if (isMounted) {
            setErrorMessage(urlError);
            setHasValidSession(false);
            setIsCheckingSession(false);
          }
          return;
        }

        const code = searchParams.get('code');
        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) {
            if (isMounted) {
              setErrorMessage('This reset link is invalid or has expired. Please request a new one.');
              setHasValidSession(false);
              setIsCheckingSession(false);
            }
            return;
          }
        }

        const { data } = await supabase.auth.getSession();
        if (isMounted) {
          if (data.session) {
            setHasValidSession(true);
          } else {
            setErrorMessage('Your password reset session is missing or expired. Please request a new reset link.');
            setHasValidSession(false);
          }
          setIsCheckingSession(false);
        }
      } catch {
        if (isMounted) {
          setErrorMessage('Unable to verify reset link. Please request a new one.');
          setHasValidSession(false);
          setIsCheckingSession(false);
        }
      }
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;
      if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && session) {
        setHasValidSession(true);
        setErrorMessage('');
        setIsCheckingSession(false);
      }
    });

    initRecoverySession();

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setIsLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErrorMessage(error.message);
      } else {
        setIsSuccess(true);
        setTimeout(() => router.push('/account/login'), 2000);
      }
    } catch {
      setErrorMessage('Unable to update password. Please request a new reset link.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-[#FAFAFA] min-h-screen py-16 sm:py-24 flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-white border border-[#E5E5E5] p-8 sm:p-10 shadow-sm space-y-6">
        <div className="text-center space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#777777]">
            SECURITY UPDATE
          </span>
          <h1 className="text-2xl font-extrabold uppercase tracking-tight text-[#080808]">
            SET NEW PASSWORD
          </h1>
          <p className="text-xs text-[#666666]">
            Choose a strong password for your TEESOULZ account.
          </p>
        </div>

        {errorMessage && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {isCheckingSession ? (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#666666]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Verifying reset link...</span>
          </div>
        ) : isSuccess ? (
          <div className="bg-green-50 border border-green-200 text-green-800 p-4 text-xs space-y-2">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Password Updated</span>
            </div>
            <p>Your password has been updated. Redirecting to sign in...</p>
          </div>
        ) : !hasValidSession ? (
          <div className="text-center space-y-3">
            <Link
              href="/account/forgot-password"
              className="w-full bg-[#080808] text-white py-3.5 text-xs font-bold uppercase tracking-widest hover:bg-black transition-colors flex items-center justify-center gap-2"
            >
              <span>Request New Reset Link</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-[#333333] block mb-1">
                New Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                disabled={isLoading}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full bg-white border border-[#CCCCCC] px-3.5 py-2.5 text-xs text-black focus:border-black focus:outline-hidden disabled:opacity-50"
              />
            </div>

            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-[#333333] block mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                disabled={isLoading}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full bg-white border border-[#CCCCCC] px-3.5 py-2.5 text-xs text-black focus:border-black focus:outline-hidden disabled:opacity-50"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-[#080808] text-white py-3.5 text-xs font-bold uppercase tracking-widest hover:bg-black transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Updating...</span>
                </>
              ) : (
                <>
                  <span>Update Password</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        <div className="text-center text-xs text-[#666666]">
          <Link href="/account/login" className="font-bold text-black underline underline-offset-2">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
