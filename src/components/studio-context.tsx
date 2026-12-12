"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { PlatformId } from "@/lib/platforms";
import type { Bootstrap, StudioMode } from "@/lib/types";
import { ScheduleSheet } from "./ScheduleSheet";

type ScheduleSeed = {
  caption?: string;
  platforms?: PlatformId[];
};

type ScheduleRequest = { assetId: string; postId?: string; seed?: ScheduleSeed };

type StudioContextValue = {
  data: Bootstrap | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  toast: (message: string) => void;
  schedule: ScheduleRequest | null;
  openSchedule: (assetId: string, postId?: string, seed?: ScheduleSeed) => void;
  closeSchedule: () => void;
};

const StudioContext = createContext<StudioContextValue | null>(null);

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(body.error || "Something went wrong.");
  return body as T;
}

export function modeLabel(mode: StudioMode) {
  if (mode.generation === "demo" && mode.publishing === "demo") return "Demo";
  if (mode.generation === "demo") return "Demo media";
  if (mode.publishing === "demo") return mode.generator === "higgsfield" ? "Higgsfield" : "AI media";
  return "Live";
}

export function modeDetail(mode: StudioMode) {
  if (mode.generation === "demo" && mode.publishing === "demo") {
    return "Preview artwork. Publishing stays on this device.";
  }
  if (mode.publishing === "demo") {
    return mode.generator === "higgsfield"
      ? "Real Higgsfield media. Posts stay on this device."
      : "Publishing stays on this device.";
  }
  if (mode.generation === "demo") return "Accounts are live. Media is still a preview.";
  return "Connected through Composio.";
}

export function StudioProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Bootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<ScheduleRequest | null>(null);

  const reload = useCallback(async () => {
    const next = await api<Bootstrap>("/api/bootstrap");
    setData(next);
    setError(null);
  }, []);

  const toast = useCallback((value: string) => {
    setMessage(value);
  }, []);

  useEffect(() => {
    let cancel = false;
    reload()
      .catch((reason: unknown) => {
        if (!cancel) setError(reason instanceof Error ? reason.message : "Could not open the studio.");
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    const timer = setInterval(() => {
      reload().catch(() => undefined);
    }, 15000);
    return () => {
      cancel = true;
      clearInterval(timer);
    };
  }, [reload]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 2800);
    return () => clearTimeout(timer);
  }, [message]);

  const value = useMemo<StudioContextValue>(
    () => ({
      data,
      loading,
      error,
      reload,
      toast,
      schedule,
      openSchedule: (assetId, postId, seed) => setSchedule({ assetId, postId, seed }),
      closeSchedule: () => setSchedule(null),
    }),
    [data, loading, error, reload, toast, schedule],
  );

  return (
    <StudioContext.Provider value={value}>
      {children}
      {message ? (
        <div className="toast" role="status">
          {message}
        </div>
      ) : null}
      <ScheduleSheet />
    </StudioContext.Provider>
  );
}

export function useStudio() {
  const value = useContext(StudioContext);
  if (!value) throw new Error("useStudio must be used inside StudioProvider");
  return value;
}
