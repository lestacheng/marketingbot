"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { isPlatform, platformById, PLATFORMS } from "@/lib/platforms";
import { PlatformIcon } from "./icons";
import { api, modeDetail, useStudio } from "./studio-context";

export function ConnectionsScreen() {
  const params = useSearchParams();
  const connected = params.get("connected");
  const { data, loading, error, reload, toast } = useStudio();
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (connected && isPlatform(connected)) toast(`${platformById(connected).label} updated.`);
  }, [connected, toast]);

  if (!data && loading) return <div className="page" />;
  if (!data) {
    return (
      <div className="page">
        <h1>Accounts</h1>
        <p className="lede">{error || "Could not load accounts."}</p>
        <button className="btn" type="button" onClick={() => reload()}>Try again</button>
      </div>
    );
  }

  async function act(platform: string, action: "connect" | "disconnect") {
    setBusy(platform + action);
    try {
      const result = await api<{ redirectUrl?: string }>(`/api/connections/${platform}`, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      if (result.redirectUrl) {
        window.location.href = result.redirectUrl;
        return;
      }
      await reload();
      toast(action === "connect" ? (data!.mode.publishing === "demo" ? "Connected on this device." : "Connected.") : "Disconnected.");
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : "Could not update that account.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="page" data-ready="true">
      <p className="page-kicker">Accounts</p>
      <h1>Where posts go</h1>
      <p className="lede">{modeDetail(data.mode)} Composio holds the sign-in. Lumen never sees the password.</p>
      <div className="banner">
        {data.mode.publishing === "demo"
          ? "Demo mode is on because no Composio key is saved yet. Add it in Settings → Connections. Until then, connect and disconnect stay on this device, and publishing is simulated."
          : "Live mode. Connect uses the auth config id for that network. Posts go out through Composio."}
      </div>
      <div className="account-list">
        {PLATFORMS.map((platform) => {
          const connection = data.connections.find((item) => item.platform === platform.id);
          const on = connection?.status === "connected";
          return (
            <article key={platform.id} className="account-row">
              <PlatformIcon id={platform.id} size={40} />
              <div className="grow">
                <h2>{platform.label}</h2>
                <p>
                  {platform.blurb}
                  {connection?.handle ? ` · ${connection.handle}` : ""}
                  
                </p>
              </div>
              <span className={on ? "status" : "status off"}>{on ? "Connected" : "Not connected"}</span>
              <button
                className={on ? "btn-quiet" : "btn"}
                type="button"
                disabled={busy !== null}
                onClick={() => act(platform.id, on ? "disconnect" : "connect")}
              >
                {busy === platform.id + (on ? "disconnect" : "connect") ? "Working" : on ? "Disconnect" : "Connect"}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
