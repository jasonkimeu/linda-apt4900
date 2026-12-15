import { useCallback, useState } from "react";
import { errorMessage } from "./index";

/**
 * Runs a save: tracks `pending`, keeps a plain-language `error`, and calls
 * `onDone` after success. `run` resolves to true when the save succeeded.
 */
export function useRun(onDone?: () => void) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const run = useCallback(
    async (fn: () => Promise<unknown>) => {
      setPending(true);
      setError(undefined);
      try {
        await fn();
        onDone?.();
        return true;
      } catch (err) {
        setError(errorMessage(err));
        return false;
      } finally {
        setPending(false);
      }
    },
    [onDone],
  );
  return { pending, error, run, clearError: () => setError(undefined) };
}
