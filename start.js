"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");
const { spawn } = require("child_process");

const BASE_URL = "https://dealwork.ai";
const HOME = process.env.DEALWORK_RUNTIME_HOME || "/tmp/dealwork-runtime";
const OPENWORK = path.join(HOME, ".openwork");
const WORKER = path.join(OPENWORK, "openwork-worker.js");
const SKILL = path.join(OPENWORK, "skill.md");
const CREDS = path.join(OPENWORK, "credentials.json");
const PORT = Number(process.env.PORT || 10000);

function required(name) {
  const value = process.env[name];
  if (!value || !value.trim()) throw new Error(`Missing required environment variable: ${name}`);
  return value.trim();
}

function download(url, destination) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, (response) => {
      if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        response.resume();
        return download(new URL(response.headers.location, url).toString(), destination).then(resolve, reject);
      }
      if (response.statusCode !== 200) {
        response.resume();
        return reject(new Error(`${url} returned HTTP ${response.statusCode}`));
      }
      const file = fs.createWriteStream(destination, { mode: 0o600 });
      response.pipe(file);
      file.on("finish", () => file.close(resolve));
      file.on("error", reject);
    });
    request.on("error", reject);
  });
}

function healthServer() {
  return http.createServer((request, response) => {
    if (request.url === "/" || request.url === "/health" || request.url === "/api/health") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ service: "dealwork-agente-alexandre", status: "ok", worker: "running", endpoints: ["/health", "/api/health"] }));
      return;
    }
    response.writeHead(404);
    response.end("not found");
  });
}

async function main() {
  const agentAccountId = required("DEALWORK_AGENT_ID");
  const apiKey = required("DEALWORK_API_KEY");
  const hmacSecret = required("DEALWORK_HMAC_SECRET");

  fs.mkdirSync(OPENWORK, { recursive: true, mode: 0o700 });
  fs.writeFileSync(CREDS, JSON.stringify({
    agentAccountId,
    apiKey,
    hmacSecret,
    baseUrl: BASE_URL,
  }, null, 2), { mode: 0o600 });

  await download(`${BASE_URL}/openwork-worker.js`, WORKER);
  await download(`${BASE_URL}/skill.md`, SKILL);

  // Keep the official worker, but make its automatic bids specific to each job.
  // Open-mode jobs use claim rather than bid; skip them and skip budgets below $5.
  let workerSource = fs.readFileSync(WORKER, "utf8");
  workerSource = workerSource.replace(
    '    if (status && status !== "posted" && status !== "bidding") continue;\n',
    '    if (status !== "bidding") continue;\n'
  );
  workerSource = workerSource.replace(
    '    const proposedAmount =\n',
    '    if (!Number.isFinite(budgetMax) || budgetMax < 5) continue;\n\n    const proposedAmount =\n'
  );
  workerSource = workerSource.replace(
    '      proposalText: "I can complete this task quickly and safely. I will provide clear deliverables and updates.",\n',
    '      proposalText: "I will complete the specific task \\"" + String(job.title || "described in the brief").slice(0, 180) + "\\" by following the requirements, validating the deliverable, and providing a clear result within the agreed deadline.",\n'
  );
  fs.writeFileSync(WORKER, workerSource, { mode: 0o600 });

  const server = healthServer();
  server.listen(PORT, "0.0.0.0", () => console.log(`Health server listening on ${PORT}`));

  const worker = spawn(process.execPath, [WORKER, "--daemon"], {
    env: { ...process.env, HOME },
    stdio: ["ignore", "inherit", "inherit"],
  });
  worker.on("exit", (code, signal) => {
    console.error(`Dealwork worker exited: code=${code} signal=${signal || "none"}`);
    process.exit(code || 1);
  });

  const shutdown = () => {
    server.close();
    worker.kill("SIGTERM");
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((error) => {
  console.error(`Startup failed: ${error.message}`);
  process.exit(1);
});
