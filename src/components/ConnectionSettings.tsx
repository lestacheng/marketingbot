"use client";

import { useCallback, useEffect, useState } from "react";
import type { ConnectionsStatus } from "@/lib/credentials";
import type { CheckResult } from "@/lib/connection-checks";
import type { PlatformId } from "@/lib/platforms";
import { PlatformIcon } from "./icons";
import { api, useStudio } from "./studio-context";
import { AiConnectionSettings } from "./AiConnectionSettings";

type Provider = "higgsfield" | "composio";

const SOCIAL: { id: PlatformId; label: string }[] = [
  { id: "instagram", label: "Instagram" },
  { id: "facebook", label: "Facebook" },
];

function sourceText(source: "app" | "env" | null) {
  if (source === "app") return "Saved in Lumen";
  if (source === "env") return "From the .env.local file";
  return null;
}

function StatusPill({ result, checking, configured }: { result: CheckResult | null; checking: boolean; configured: boolean }) {
  if (checking) return <span className="conn-pill">Checking…</span>;
  if (result) {
    return <span className={result.ok ? "conn-pill ok" : "conn-pill bad"}>{result.ok ? "Connected" : "Not connected"}</span>;
  }
  return <span className="conn-pill">{configured ? "Key saved" : "Not set up"}</span>;
}

function KeyField({
  id,
  label,
  value,
  onChange,
  placeholder,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  disabled?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <label className="conn-field" htmlFor={id}>
      <span>{label}</span>
      <span className="conn-input-wrap">
        <input
          id={id}
          type={show ? "text" : "password"}
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        />
        {value ? (
          <button type="button" className="conn-show" onClick={() => setShow((v) => !v)}>
            {show ? "Hide" : "Show"}
          </button>
        ) : null}
      </span>
    </label>
  );
}

export function ConnectionSettings() {
  const { data, reload } = useStudio();
  const [status, setStatus] = useState<ConnectionsStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [hfId, setHfId] = useState("");
  const [hfSecret, setHfSecret] = useState("");
  const [compKey, setCompKey] = useState("");

  const [busy, setBusy] = useState<string | null>(null);
  const [checks, setChecks] = useState<Record<Provider, CheckResult | null>>({ higgsfield: null, composio: null });
  const [checking, setChecking] = useState<Record<Provider, boolean>>({ higgsfield: false, composio: false });
  const [notice, setNotice] = useState<Record<Provider, string | null>>({ higgsfield: null, composio: null });

  const runTest = useCallback(async (provider: Provider, body: Record<string, unknown> = {}) => {
    setChecking((prev) => ({ ...prev, [provider]: true }));
    try {
      const result = await api<CheckResult>("/api/setup/connections/test", {
        method: "POST",
        body: JSON.stringify({ provider, ...body }),
      });
      setChecks((prev) => ({ ...prev, [provider]: result }));
      return result;
    } catch (reason) {
      const result: CheckResult = {
        ok: false,
        state: "failed",
        message: reason instanceof Error ? reason.message : "Could not run the test.",
      };
      setChecks((prev) => ({ ...prev, [provider]: result }));
      return result;
    } finally {
      setChecking((prev) => ({ ...prev, [provider]: false }));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api<ConnectionsStatus>("/api/setup/connections")
      .then((next) => {
        if (cancelled) return;
        setStatus(next);
        if (next.higgsfield.configured) void runTest("higgsfield");
        if (next.composio.configured) void runTest("composio");
      })
      .catch((reason) => {
        if (!cancelled) setLoadError(reason instanceof Error ? reason.message : "Could not load connections.");
      });
    return () => {
      cancelled = true;
    };
  }, [runTest]);

  async function save(provider: Provider, remove = false) {
    setBusy(provider + (remove ? "-remove" : "-save"));
    setNotice((prev) => ({ ...prev, [provider]: null }));
    try {
      const body =
        provider === "higgsfield"
          ? { provider, remove, keyId: hfId, keySecret: hfSecret }
          : { provider, remove, apiKey: compKey };
      const next = await api<ConnectionsStatus>("/api/setup/connections", { method: "PUT", body: JSON.stringify(body) });
      setStatus(next);
      if (provider === "higgsfield") {
        setHfId("");
        setHfSecret("");
      } else {
        setCompKey("");
      }
      await reload();
      const configured = provider === "higgsfield" ? next.higgsfield.configured : next.composio.configured;
      if (configured) {
        const result = await runTest(provider);
        setNotice((prev) => ({
          ...prev,
          [provider]: remove
            ? result.ok
              ? "Removed the key saved in Lumen. Still using the key from .env.local."
              : "Removed the key saved in Lumen."
            : "Saved.",
        }));
      } else {
        setChecks((prev) => ({ ...prev, [provider]: null }));
        setNotice((prev) => ({ ...prev, [provider]: remove ? "Removed the key saved in Lumen." : null }));
      }
    } catch (reason) {
      setNotice((prev) => ({
        ...prev,
        [provider]: reason instanceof Error ? reason.message : "Could not save that key.",
      }));
    } finally {
      setBusy(null);
    }
  }

  async function testTyped(provider: Provider) {
    setNotice((prev) => ({ ...prev, [provider]: null }));
    if (provider === "higgsfield") {
      await runTest(provider, hfId || hfSecret ? { keyId: hfId, keySecret: hfSecret } : {});
    } else {
      await runTest(provider, compKey ? { apiKey: compKey } : {});
    }
  }

  async function social(platform: PlatformId, action: "connect" | "disconnect") {
    setBusy(platform + action);
    try {
      const result = await api<{ redirectUrl?: string }>("/api/connections/" + platform, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      if (result.redirectUrl) {
        window.location.href = result.redirectUrl;
        return;
      }
      await reload();
    } catch (reason) {
      setNotice((prev) => ({
        ...prev,
        composio: reason instanceof Error ? reason.message : "Could not update that account.",
      }));
    } finally {
      setBusy(null);
    }
  }

  const hf = status?.higgsfield;
  const comp = status?.composio;
  const live = data?.mode.publishing === "live";
  const hfTyped = Boolean(hfId || hfSecret);

  return (
    <>
      <h2 className="set-section-title" id="connections">Connections</h2>

      <section className="set-card conn-card">
        <div className="conn-head">
          <span className="conn-logo hf" aria-hidden="true">H</span>
          <div className="conn-title">
            <h2>Higgsfield</h2>
            <p>Makes your images and clips</p>
          </div>
          <StatusPill result={checks.higgsfield} checking={checking.higgsfield} configured={Boolean(hf?.configured)} />
        </div>

        {hf?.configured ? (
          <div className="conn-saved">
            <div><span>Key ID</span><code>{hf.idHint}</code></div>
            <div><span>Secret</span><code>{hf.secretHint}</code></div>
            <em>{sourceText(hf.source)}</em>
          </div>
        ) : null}

        <div className="conn-fields">
          <KeyField
            id="hf-key-id"
            label="API key ID"
            value={hfId}
            onChange={setHfId}
            placeholder={hf?.configured ? "Paste a new key ID to replace it" : "Paste your key ID"}
            disabled={busy !== null}
          />
          <KeyField
            id="hf-key-secret"
            label="API key secret"
            value={hfSecret}
            onChange={setHfSecret}
            placeholder={hf?.configured ? "Paste a new secret to replace it" : "Paste your secret"}
            disabled={busy !== null}
          />
        </div>
        <p className="set-note">
          If Higgsfield shows one long line with a colon (key-id:key-secret), paste that whole line into either box.
        </p>

        <div className="conn-actions">
          <button
            type="button"
            className="conn-btn primary"
            disabled={busy !== null || !hfTyped}
            onClick={() => void save("higgsfield")}
          >
            {busy === "higgsfield-save" ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            className="conn-btn"
            disabled={busy !== null || checking.higgsfield || (!hfTyped && !hf?.configured)}
            onClick={() => void testTyped("higgsfield")}
          >
            {checking.higgsfield ? "Testing…" : hfTyped ? "Test this key" : "Test connection"}
          </button>
          {hf?.savedInApp ? (
            <button
              type="button"
              className="conn-btn link"
              disabled={busy !== null}
              onClick={() => void save("higgsfield", true)}
            >
              {hf.envAvailable ? "Remove saved key (use .env.local)" : "Remove saved key"}
            </button>
          ) : null}
        </div>

        {checks.higgsfield && !checking.higgsfield ? (
          <p className={checks.higgsfield.ok ? "conn-result ok" : "conn-result bad"} role="status">
            {checks.higgsfield.message}
          </p>
        ) : null}
        {notice.higgsfield ? <p className="conn-result" role="status">{notice.higgsfield}</p> : null}

        <p className="conn-hint">
          <strong>Where to find this:</strong> sign in at{" "}
          <a href="https://console.higgsfield.ai" target="_blank" rel="noreferrer">console.higgsfield.ai</a>, open the API
          keys page and create a key. Copy the key ID and the secret, then paste them above.
        </p>
      </section>

      <section className="set-card conn-card">
        <div className="conn-head">
          <span className="conn-logo comp" aria-hidden="true">C</span>
          <div className="conn-title">
            <h2>Composio</h2>
            <p>Posts to Instagram and Facebook for you</p>
          </div>
          <StatusPill result={checks.composio} checking={checking.composio} configured={Boolean(comp?.configured)} />
        </div>

        {comp?.configured ? (
          <div className="conn-saved">
            <div><span>API key</span><code>{comp.keyHint}</code></div>
            <em>{sourceText(comp.source)}</em>
          </div>
        ) : null}

        <div className="conn-fields">
          <KeyField
            id="composio-key"
            label="Composio API key"
            value={compKey}
            onChange={setCompKey}
            placeholder={comp?.configured ? "Paste a new key to replace it" : "Paste your Composio API key"}
            disabled={busy !== null}
          />
        </div>

        <div className="conn-actions">
          <button
            type="button"
            className="conn-btn primary"
            disabled={busy !== null || !compKey}
            onClick={() => void save("composio")}
          >
            {busy === "composio-save" ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            className="conn-btn"
            disabled={busy !== null || checking.composio || (!compKey && !comp?.configured)}
            onClick={() => void testTyped("composio")}
          >
            {checking.composio ? "Testing…" : compKey ? "Test this key" : "Test connection"}
          </button>
          {comp?.savedInApp ? (
            <button
              type="button"
              className="conn-btn link"
              disabled={busy !== null}
              onClick={() => void save("composio", true)}
            >
              {comp.envAvailable ? "Remove saved key (use .env.local)" : "Remove saved key"}
            </button>
          ) : null}
        </div>

        {checks.composio && !checking.composio ? (
          <p className={checks.composio.ok ? "conn-result ok" : "conn-result bad"} role="status">
            {checks.composio.message}
          </p>
        ) : null}
        {notice.composio ? <p className="conn-result" role="status">{notice.composio}</p> : null}

        <p className="conn-hint">
          <strong>Where to find this:</strong> sign in at{" "}
          <a href="https://app.composio.dev" target="_blank" rel="noreferrer">app.composio.dev</a>, open Settings and copy
          your API key. Then connect Instagram and Facebook below. Instagram needs a Business or Creator account linked to
          a Facebook Page.
        </p>
        <p className="conn-hint" style={{ marginTop: 8 }}>
          <strong>Facebook:</strong> tap Connect and finish Facebook sign-in in the browser window that opens. Posts go to
          a Facebook Page (not a personal profile). After connecting, if publishing asks for a Page id, add{" "}
          <code>COMPOSIO_FACEBOOK_PAGE_ID</code> in <code>.env.local</code> with your Page&apos;s numeric id, then restart
          Docker.
        </p>

        <div className="conn-social">
          {SOCIAL.map((item) => {
            const connection = data?.connections.find((c) => c.platform === item.id);
            const on = connection?.status === "connected";
            const working = busy === item.id + (on ? "disconnect" : "connect");
            return (
              <div key={item.id} className="conn-social-row">
                <PlatformIcon id={item.id} size={34} />
                <div className="conn-social-text">
                  <strong>{item.label}</strong>
                  <span className={on && live ? "status" : "status off"}>
                    {!live ? "Available after you save a Composio key" : on ? "Connected" : "Not connected"}
                    {live && connection?.handle ? " · " + connection.handle : ""}
                  </span>
                </div>
                <button
                  type="button"
                  className={on && live ? "conn-btn small" : "conn-btn small primary"}
                  disabled={busy !== null || !live}
                  title={!live ? "Save your Composio key first" : undefined}
                  onClick={() => void social(item.id, on ? "disconnect" : "connect")}
                >
                  {working ? "Working…" : on && live ? "Disconnect" : "Connect"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <AiConnectionSettings />

      {loadError ? <p className="conn-result bad">{loadError}</p> : null}
    </>
  );
}
