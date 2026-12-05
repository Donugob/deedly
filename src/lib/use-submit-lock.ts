"use client";

import { useCallback, useRef, useState } from "react";

export type SubmitPhase = "idle" | "submitting" | "redirecting";

/**
 * Prevents accidental double-submissions across both React render ticks
 * (via a synchronous ref guard) and post-action route transitions
 * (via `markRedirecting()`, which keeps buttons locked until unmount).
 */
export function useSubmitLock() {
  const lockRef = useRef(false);
  const [phase, setPhase] = useState<SubmitPhase>("idle");

  const acquire = useCallback((): boolean => {
    if (lockRef.current) return false;
    lockRef.current = true;
    setPhase("submitting");
    return true;
  }, []);

  const markRedirecting = useCallback(() => {
    // Keep lockRef.current = true deliberately until the component unmounts
    setPhase("redirecting");
  }, []);

  const release = useCallback(() => {
    lockRef.current = false;
    setPhase("idle");
  }, []);

  return {
    phase,
    isBusy: phase !== "idle",
    isSubmitting: phase === "submitting",
    isRedirecting: phase === "redirecting",
    acquire,
    markRedirecting,
    release,
  };
}
