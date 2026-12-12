// Lumen background scheduler (sidecar).
// Runs next to the Next.js dev server inside the lumen-dev container and calls
// POST /api/scheduler/tick on localhost every few seconds, so scheduled posts go
// out on time even when Lumen is not open in a browser.
//
// The tick route uses the same publishDuePosts() as the open app, and each post is
// claimed atomically in the database, so a post is never published twice.
//
// LUMEN_SCHEDULER_DISABLED=1     turn the loop off
// LUMEN_SCHEDULER_INTERVAL_MS   how often to check (default 15000)

const disabled = process.env.LUMEN_SCHEDULER_DISABLED === "1";
const rawInterval = Number(process.env.LUMEN_SCHEDULER_INTERVAL_MS);
const intervalMs = Number.isFinite(rawInterval) && rawInterval >= 1000 ? Math.floor(rawInterval) : 15_000;
const port = process.env.PORT || "3000";
const url = `http://127.0.0.1:${port}/api/scheduler/tick`;
const secret = process.env.CRON_SECRET?.trim();

const log = (message) => console.log(`[scheduler] ${message}`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function clean(text) {
  return String(text ?? "")
    .replace(/(bearer\s+)[\w.\-]+/gi, "$1***")
    .replace(/\s+/g, " ")
    .slice(0, 200);
}

let stopping = false;
let waitingLogged = false;
let failures = 0;

async function tick() {
  const headers = { "content-type": "application/json", "x-lumen-scheduler": "background" };
  if (secret) headers.authorization = `Bearer ${secret}`;
  let response;
  try {
    response = await fetch(url, { method: "POST", headers, signal: AbortSignal.timeout(10 * 60_000) });
  } catch (error) {
    if (!waitingLogged) {
      log("background timer is waiting for the Lumen server to start...");
      waitingLogged = true;
    }
    return;
  }
  if (waitingLogged) {
    log("Lumen server is up; background timer is checking for due posts.");
    waitingLogged = false;
  }
  if (!response.ok) {
    failures += 1;
    if (failures === 1 || failures % 20 === 0) {
      let detail = "";
      try {
        const body = await response.json();
        detail = body?.error ? `: ${clean(body.error)}` : "";
      } catch {}
      log(`background timer check got HTTP ${response.status}${detail}`);
    }
    return;
  }
  failures = 0;
  try {
    await response.json();
  } catch {}
}

async function main() {
  if (disabled) {
    log("background timer is off (LUMEN_SCHEDULER_DISABLED=1).");
    return;
  }
  log(`background timer started; checking for due posts every ${Math.round(intervalMs / 1000)}s, even when Lumen is not open in a browser.`);
  await sleep(3_000);
  while (!stopping) {
    const started = Date.now();
    await tick();
    const wait = Math.max(1_000, intervalMs - (Date.now() - started));
    await sleep(wait);
  }
}

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    stopping = true;
    log("background timer stopped.");
    process.exit(0);
  });
}

main().catch((error) => {
  log(`background timer crashed: ${clean(error?.message ?? error)}`);
  process.exit(1);
});
