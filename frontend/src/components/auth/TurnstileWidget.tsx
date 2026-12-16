import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from "../ui/icons";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'light' | 'dark' | 'auto';
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

const TURNSTILE_SCRIPT_ID = 'cf-turnstile-script';
const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

export const TURNSTILE_SITE_KEY = (
  import.meta.env.VITE_TURNSTILE_SITE_KEY || ''
).trim();

export const isTurnstileConfigured = TURNSTILE_SITE_KEY.length > 0;

export interface TurnstileWidgetProps {
  onTokenChange: (token: string | null) => void;
  resetSignal?: number;
  error?: string;
}

export default function TurnstileWidget({
  onTokenChange,
  resetSignal = 0,
  error,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenChangeRef = useRef(onTokenChange);
  onTokenChangeRef.current = onTokenChange;

  const [widgetError, setWidgetError] = useState<string | null>(null);
  const [scriptReady, setScriptReady] = useState<boolean>(
    typeof window !== 'undefined' && Boolean(window.turnstile),
  );

  useEffect(() => {
    if (!isTurnstileConfigured) return;
    if (window.turnstile) {
      setScriptReady(true);
      return;
    }

    let script = document.getElementById(
      TURNSTILE_SCRIPT_ID,
    ) as HTMLScriptElement | null;

    const handleLoad = () => setScriptReady(true);
    const handleError = () =>
      setWidgetError('Unable to load Cloudflare Turnstile verification widget.');

    if (!script) {
      script = document.createElement('script');
      script.id = TURNSTILE_SCRIPT_ID;
      script.src = TURNSTILE_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    script.addEventListener('load', handleLoad);
    script.addEventListener('error', handleError);

    return () => {
      script?.removeEventListener('load', handleLoad);
      script?.removeEventListener('error', handleError);
    };
  }, []);

  useEffect(() => {
    if (!isTurnstileConfigured || !scriptReady || !containerRef.current || !window.turnstile) {
      return;
    }

    if (widgetIdRef.current) {
      try {
        window.turnstile.remove(widgetIdRef.current);
      } catch {
        // ignore cleanup errors
      }
      widgetIdRef.current = null;
    }

    setWidgetError(null);
    widgetIdRef.current = window.turnstile.render(containerRef.current, {
      sitekey: TURNSTILE_SITE_KEY,
      theme: 'light',
      callback: (token: string) => {
        setWidgetError(null);
        onTokenChangeRef.current(token);
      },
      'expired-callback': () => {
        onTokenChangeRef.current(null);
        setWidgetError('Security verification expired. Please verify again.');
      },
      'error-callback': () => {
        onTokenChangeRef.current(null);
        setWidgetError('Security verification failed. Please retry.');
      },
    });

    return () => {
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup errors
        }
        widgetIdRef.current = null;
      }
    };
  }, [scriptReady]);

  useEffect(() => {
    if (resetSignal === 0) return;
    onTokenChangeRef.current(null);
    if (widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // ignore reset errors
      }
    }
  }, [resetSignal]);

  if (!isTurnstileConfigured) {
    return (
      <div
        className="bg-[#FAF9F6] border border-[#E5E7EB] rounded-xl p-3 text-xs text-[#64748B] flex items-start gap-2"
        role="status"
      >
        <ShieldCheck size={15} className="text-[#836527] shrink-0 mt-0.5" />
        <span>
          Cloudflare Turnstile CAPTCHA is not configured in this local environment (
          <code>VITE_TURNSTILE_SITE_KEY</code> unset).
        </span>
      </div>
    );
  }

  const displayError = error || widgetError;

  return (
    <div className="space-y-1.5 text-left">
      <div
        ref={containerRef}
        className="min-h-[65px] flex items-center justify-start overflow-x-auto"
        aria-label="Cloudflare Turnstile security verification"
      />
      {displayError && (
        <p className="text-xs text-[#EA4335] font-medium flex items-center gap-1" role="alert">
          <span>•</span> {displayError}
        </p>
      )}
    </div>
  );
}
