import { useEffect, useRef } from "react";

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;
let script: Promise<void> | null = null;

/** Loads Cloudflare's Turnstile script once, on the first form that needs it. */
function loadTurnstile(): Promise<void> {
  script ??= new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => {
      script = null;
      reject(new Error("Turnstile failed to load"));
    };
    document.head.appendChild(el);
  });
  return script;
}

/**
 * Cloudflare Turnstile bot check for the public forms. Invisible for almost
 * everyone ("interaction-only"); it hands back a single-use token, or null
 * when the token expires or the check fails. Remount it (change its `key`)
 * to get a fresh token after each submission.
 */
export function Turnstile({
  onToken,
  onError,
}: {
  onToken: (token: string | null) => void;
  /** The check could not load or run (for example a content blocker). */
  onError: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // The latest callback, without re-rendering the widget when it changes.
  const onTokenRef = useRef(onToken);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onTokenRef.current = onToken;
    onErrorRef.current = onError;
  });

  useEffect(() => {
    if (!SITE_KEY) return;
    let id: string | undefined;
    let cancelled = false;
    loadTurnstile()
      .then(() => {
        if (cancelled || !ref.current || !window.turnstile) return;
        id = window.turnstile.render(ref.current, {
          sitekey: SITE_KEY,
          appearance: "interaction-only",
          size: "flexible",
          theme: "light",
          callback: (token) => onTokenRef.current(token),
          "expired-callback": () => onTokenRef.current(null),
          "error-callback": () => {
            onTokenRef.current(null);
            onErrorRef.current();
          },
        });
      })
      .catch(() => onErrorRef.current());
    return () => {
      cancelled = true;
      if (id) window.turnstile?.remove(id);
    };
  }, []);

  return <div ref={ref} />;
}
