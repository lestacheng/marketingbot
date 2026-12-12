"use client";

import { useEffect, useMemo, useState } from "react";
import type { AiStatus } from "@/lib/ai/store";
import type { AiModel, AiProviderId, AiProviderInfo } from "@/lib/ai/providers";
import { api } from "./studio-context";

type TestResult = { ok: boolean; message: string; models: AiModel[] };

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

export function AiConnectionSettings() {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [provider, setProvider] = useState<AiProviderId>("openai");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [models, setModels] = useState<AiModel[]>([]);
  const [manual, setManual] = useState(false);
  const [testing, setTesting] = useState(false);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [result, setResult] = useState<TestResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const providers: AiProviderInfo[] = status?.providers ?? [];
  const info = providers.find((p) => p.id === provider);
  const savedHere = Boolean(status?.configured && status.provider === provider);

  function applyStatus(next: AiStatus, keepForm = false) {
    setStatus(next);
    if (keepForm) return;
    if (next.configured && next.provider) {
      setProvider(next.provider);
      setModel(next.model ?? "");
      setBaseUrl(next.baseUrl ?? "");
      setModels(next.model ? [{ id: next.model, label: next.model }] : []);
    }
  }

  useEffect(() => {
    let cancelled = false;
    api<AiStatus>("/api/setup/ai")
      .then((next) => {
        if (!cancelled) applyStatus(next);
      })
      .catch((reason) => {
        if (!cancelled) setLoadError(reason instanceof Error ? reason.message : "Could not load the AI assistant settings.");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function changeProvider(next: AiProviderId) {
    setProvider(next);
    setApiKey("");
    setResult(null);
    setNotice(null);
    setManual(false);
    if (status?.configured && status.provider === next) {
      setModel(status.model ?? "");
      setBaseUrl(status.baseUrl ?? "");
      setModels(status.model ? [{ id: status.model, label: status.model }] : []);
    } else {
      setModel("");
      setBaseUrl("");
      setModels([]);
    }
  }

  async function test() {
    setTesting(true);
    setResult(null);
    setNotice(null);
    try {
      const next = await api<TestResult>("/api/setup/ai", {
        method: "POST",
        body: JSON.stringify({ provider, apiKey, baseUrl }),
      });
      setResult(next);
      if (next.ok) {
        const list = [...next.models];
        if (model && !list.some((m) => m.id === model)) list.unshift({ id: model, label: model });
        setModels(list);
        if (!model && list.length) setModel(list[0]!.id);
        if (!next.models.length) setManual(true);
      }
    } catch (reason) {
      setResult({ ok: false, message: reason instanceof Error ? reason.message : "Could not test the connection.", models: [] });
    } finally {
      setTesting(false);
    }
  }

  async function save(remove = false) {
    setBusy(remove ? "remove" : "save");
    setNotice(null);
    try {
      const next = await api<AiStatus>("/api/setup/ai", {
        method: "PUT",
        body: JSON.stringify(remove ? { remove: true } : { provider, apiKey, baseUrl, model }),
      });
      setApiKey("");
      if (remove) {
        setStatus(next);
        setProvider("openai");
        setModel("");
        setModels([]);
        setBaseUrl("");
        setResult(null);
        setManual(false);
        setNotice("Removed the AI assistant. Caption help now writes captions on this device.");
      } else {
        applyStatus(next);
        setResult(null);
        setNotice("Saved. Write caption and Improve now use " + (next.model ?? "this model") + ".");
      }
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Could not save.");
    } finally {
      setBusy(null);
    }
  }

  const modelOptions = useMemo(() => {
    const list = [...models];
    if (model && !list.some((m) => m.id === model)) list.unshift({ id: model, label: model });
    return list;
  }, [models, model]);

  const canTest = !testing && busy === null && (Boolean(apiKey) || savedHere || Boolean(info?.keyOptional));
  const canSave =
    busy === null &&
    !testing &&
    Boolean(model.trim()) &&
    (Boolean(apiKey) || savedHere || Boolean(info?.keyOptional)) &&
    (provider !== "custom" || Boolean(baseUrl.trim()));
  const savedLabel = providers.find((p) => p.id === status?.provider)?.label;

  return (
    <section className="set-card conn-card" id="ai-assistant">
      <div className="conn-head">
        <span className="conn-logo ai" aria-hidden="true">AI</span>
        <div className="conn-title">
          <h2>AI assistant</h2>
          <p>Writes and improves captions for your posts</p>
        </div>
        {!status ? (
          <span className="conn-pill">Loading…</span>
        ) : testing ? (
          <span className="conn-pill">Checking…</span>
        ) : result ? (
          <span className={result.ok ? "conn-pill ok" : "conn-pill bad"}>{result.ok ? "Connected" : "Not connected"}</span>
        ) : (
          <span className={status.configured ? "conn-pill ok" : "conn-pill"}>{status.configured ? "Saved" : "Not set up"}</span>
        )}
      </div>

      {status?.configured ? (
        <div className="conn-saved">
          <div><span>Provider</span><code>{savedLabel}</code></div>
          <div><span>Model</span><code>{status.model}</code></div>
          <div><span>API key</span><code>{status.keyHint ?? "None"}</code></div>
          {status.baseUrl ? <div><span>Address</span><code>{status.baseUrl}</code></div> : null}
          <em>Saved in Lumen</em>
        </div>
      ) : null}

      <div className="conn-fields">
        <label className="conn-field" htmlFor="ai-provider">
          <span>AI provider</span>
          <span className="conn-select-wrap">
            <select
              id="ai-provider"
              className="conn-select"
              value={provider}
              disabled={busy !== null || !status}
              onChange={(event) => changeProvider(event.target.value as AiProviderId)}
            >
              {providers.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </span>
        </label>
        <KeyField
          id="ai-key"
          label={info?.keyOptional ? "API key (only if your service needs one)" : "API key"}
          value={apiKey}
          onChange={(value) => {
            setApiKey(value);
            setResult(null);
          }}
          placeholder={savedHere ? "Leave empty to keep the saved key " + (status?.keyHint ?? "") : "Paste your API key"}
          disabled={busy !== null}
        />
      </div>

      {provider === "custom" ? (
        <label className="conn-field" htmlFor="ai-base-url">
          <span>Web address (base URL)</span>
          <span className="conn-input-wrap">
            <input
              id="ai-base-url"
              className="conn-plain-input"
              type="url"
              value={baseUrl}
              placeholder="https://example.com/v1"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              disabled={busy !== null}
              onChange={(event) => {
                setBaseUrl(event.target.value);
                setResult(null);
              }}
            />
          </span>
        </label>
      ) : null}

      {modelOptions.length || manual ? (
        <div className="conn-fields">
          {manual ? (
            <label className="conn-field" htmlFor="ai-model-text">
              <span>Model name</span>
              <span className="conn-input-wrap">
                <input
                  id="ai-model-text"
                  className="conn-plain-input"
                  value={model}
                  placeholder="Type the model name"
                  disabled={busy !== null}
                  onChange={(event) => setModel(event.target.value)}
                />
              </span>
            </label>
          ) : (
            <label className="conn-field" htmlFor="ai-model">
              <span>Model (LLM)</span>
              <span className="conn-select-wrap">
                <select
                  id="ai-model"
                  className="conn-select"
                  value={model}
                  disabled={busy !== null}
                  onChange={(event) => setModel(event.target.value)}
                >
                  {modelOptions.map((m) => (
                    <option key={m.id} value={m.id}>{m.label === m.id ? m.id : m.label + " (" + m.id + ")"}</option>
                  ))}
                </select>
              </span>
            </label>
          )}
        </div>
      ) : (
        <p className="set-note">Tap Test connection to check your key and find the models you can choose from.</p>
      )}

      <div className="conn-actions">
        <button type="button" className="conn-btn primary" disabled={!canSave} onClick={() => void save(false)}>
          {busy === "save" ? "Saving…" : "Save"}
        </button>
        <button type="button" className="conn-btn" disabled={!canTest} onClick={() => void test()}>
          {testing ? "Testing…" : apiKey || !savedHere ? "Test connection" : "Test saved connection"}
        </button>
        {modelOptions.length && !manual ? (
          <button type="button" className="conn-btn link" disabled={busy !== null} onClick={() => setManual(true)}>
            Type a model name
          </button>
        ) : null}
        {status?.configured ? (
          <button type="button" className="conn-btn link" disabled={busy !== null} onClick={() => void save(true)}>
            {busy === "remove" ? "Removing…" : "Remove"}
          </button>
        ) : null}
      </div>

      {result && !testing ? (
        <p className={result.ok ? "conn-result ok" : "conn-result bad"} role="status">{result.message}</p>
      ) : null}
      {notice ? <p className="conn-result" role="status">{notice}</p> : null}

      <p className="conn-hint">
        <strong>Where to find this:</strong>{" "}
        {info?.keyUrl ? (
          <>
            sign in at <a href={info.keyUrl} target="_blank" rel="noreferrer">{info.keyUrlLabel}</a>, create an API key and paste it above.{" "}
          </>
        ) : (
          <>enter the address and key of any service that uses the OpenAI API format.{" "}</>
        )}
        Then tap Test connection, choose a model, and tap Save. Using the AI may use credit on that provider&apos;s account.
      </p>
      {loadError ? <p className="conn-result bad">{loadError}</p> : null}
    </section>
  );
}
