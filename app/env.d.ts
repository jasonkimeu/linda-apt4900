/// <reference types="vite/client" />

/** Public, build-time configuration. Never put a secret in a VITE_ variable. */
interface ImportMetaEnv {
  readonly VITE_CONVEX_URL?: string;
  readonly VITE_CLERK_PUBLISHABLE_KEY?: string;
  /** "1" runs the app shell on synthetic data with no sign-in. */
  readonly VITE_DEMO?: string;
  /** Cloudflare Turnstile site key for the marketing forms. */
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}

/** The subset of Cloudflare's Turnstile API the forms use. */
interface Window {
  turnstile?: {
    render(
      el: HTMLElement,
      options: {
        sitekey: string;
        appearance?: "always" | "execute" | "interaction-only";
        size?: "normal" | "flexible" | "compact";
        theme?: "light" | "dark" | "auto";
        callback?: (token: string) => void;
        "expired-callback"?: () => void;
        "error-callback"?: () => void;
      },
    ): string;
    remove(widgetId: string): void;
  };
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
