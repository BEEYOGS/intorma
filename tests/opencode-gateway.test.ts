import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  assistantSnapshot,
  chatMessages,
  isAllowedModel,
  infoVersion,
  maintenanceContext,
  modelRequest,
  modelStatus,
  opencodeAuthHeader,
  readOpencodeConfig,
  sessionSummaries,
  sessionTitle,
  validateDispatchInput,
  visiblePrompt,
} from "../src/lib/opencode-gateway";

test("repository root OpenCode profile configures the maintenance agent safely", () => {
  const config = JSON.parse(readFileSync(new URL("../opencode.json", import.meta.url), "utf8")) as {
    default_agent: string;
    automations: boolean;
    share: string;
    agents: Record<
      string,
      { system: string; permissions: Array<{ action: string; resource: string; effect: string }> }
    >;
  };
  const agent = config.agents["in-torma-maintainer"];
  assert.ok(agent);
  assert.equal(config.default_agent, "in-torma-maintainer");
  assert.equal(config.automations, false);
  assert.equal(config.share, "disabled");
  assert.match(agent.system, /BEEYOGS\/intorma/);
  assert.match(agent.system, /br-misty-scene-az1ftoz7/);
  assert.match(agent.system, /jangan pernah membaca, menampilkan, atau menyalin secret/);
  const permission = (action: string, resource: string) =>
    agent.permissions.find((entry) => entry.action === action && entry.resource === resource)?.effect;
  assert.equal(permission("external_directory", "*"), "ask");
  assert.equal(permission("read", ".env*"), "deny");
  assert.equal(permission("edit", "**/*.pem"), "deny");
  assert.equal(permission("shell", "npm run typecheck"), "allow");
  assert.equal(permission("shell", "git push*"), "ask");
  assert.equal(permission("shell", "*migrate*"), "ask");
  assert.equal(permission("shell", "*DROP*"), "ask");
});

test("config reads server-only env with password precedence and safe default timeout", () => {
  const config = readOpencodeConfig({
    OPENCODE_BASE_URL: "http://127.0.0.1:4096/",
    OPENCODE_SERVER_PASSWORD: "legacy",
    OPENCODE_PAIRING_TOKEN: "pairing",
    OPENCODE_GATEWAY_PASSWORD: "preferred",
  });
  assert.equal(config.baseUrl, "http://127.0.0.1:4096");
  assert.equal(config.secret, "preferred");
  assert.equal(config.configured, true);
  assert.equal(config.timeoutMs, 10_000);
  assert.equal(config.workspace, "");
  assert.equal(readOpencodeConfig({}).configured, false);
  assert.equal(readOpencodeConfig({ OPENCODE_BASE_URL: "ftp://localhost" }).configured, false);
  assert.equal(readOpencodeConfig({ OPENCODE_TIMEOUT_MS: "5" }).timeoutMs, 1_000);
});

test("basic auth uses the fixed opencode username", () => {
  assert.equal(
    opencodeAuthHeader("secret"),
    `Basic ${Buffer.from("opencode:secret").toString("base64")}`,
  );
});

test("dispatch validation enforces prompt, allowlist and session id", () => {
  assert.deepEqual(validateDispatchInput({ prompt: "  cek build  ", model: "opencode/big-pickle", extra: 1 }), {
    ok: true,
    value: { prompt: "cek build", model: "opencode/big-pickle", sessionID: undefined },
  });
  assert.equal(validateDispatchInput({ prompt: "", model: "opencode/big-pickle" }).ok, false);
  assert.equal(validateDispatchInput({ prompt: "x".repeat(8001), model: "opencode/big-pickle" }).ok, false);
  assert.equal(validateDispatchInput({ prompt: "x", model: "gpt/other" }).ok, false);
  assert.equal(validateDispatchInput({ prompt: "x", model: "opencode/big-pickle", sessionID: "bad" }).ok, false);
  assert.equal(
    validateDispatchInput({ prompt: "x", model: "opencode/big-pickle", sessionID: "ses_12345678" }).ok,
    true,
  );
  assert.equal(isAllowedModel("opencode/deepseek-v4.1-flash-free"), true);
  assert.equal(isAllowedModel("opencode/unknown"), false);
});

test("model refs map to provider + id and status only exposes console labels", () => {
  assert.deepEqual(modelRequest("opencode/deepseek-v4-pro"), {
    providerID: "opencode",
    id: "deepseek-v4-pro",
  });
  const status = modelStatus({
    data: [
      { id: "opencode/big-pickle" },
      { providerID: "opencode", id: "beam-free" },
      { provider: { id: "opencode" }, id: "deepseek-v4-pro#quick" },
    ],
  });
  assert.deepEqual(status, [
    { id: "opencode/big-pickle", label: "Big Pickle", available: true },
    { id: "opencode/beam-free", label: "Beam Free", available: true },
    { id: "opencode/deepseek-v4.1-flash", label: "DeepSeek Flash", available: false },
    { id: "opencode/deepseek-v4-pro", label: "DeepSeek Pro", available: true },
  ]);
  assert.equal(infoVersion({ version: "v2.1.0", paths: { tmp: "/secret" } }), "v2.1.0");
});

test("maintenance context injects safe repo, provider and safety facts", () => {
  const text = maintenanceContext("Perbaiki alur download");
  assert.match(text, /BEEYOGS\/intorma/);
  assert.match(text, /in-torma\.vercel\.app/);
  assert.match(text, /Fonnte/);
  assert.match(text, /Neon/);
  assert.match(text, /Vercel/);
  assert.match(text, /OpenCode/);
  assert.match(text, /Perbaiki alur download$/);
  assert.doesNotMatch(text, /postgresql:\/\//i);
  assert.doesNotMatch(text, /OPENCODE_GATEWAY_PASSWORD|ADMIN_SECRET|FONNTE_TOKEN/i);
});

test("assistant snapshot returns last assistant text only", () => {
  const payload = {
    data: [
      { id: "m1", role: "user", content: [{ type: "text", text: "prompt" }] },
      { id: "m2", role: "assistant", content: [{ type: "text", text: "jawaban lama" }] },
      {
        id: "m3",
        role: "assistant",
        content: [{ type: "step-start" }, { type: "text", text: "jawaban akhir\nbaris dua" }],
      },
    ],
  };
  assert.deepEqual(assistantSnapshot(payload), { id: "m3", text: "jawaban akhir\nbaris dua" });
  assert.deepEqual(assistantSnapshot({ data: [] }), { id: null, text: "" });
});

test("session summaries only expose display fields and sort by update time", () => {
  const payload = {
    data: [
      {
        id: "ses_aaaaaaaa",
        title: "Lama",
        time: { updated: 1_700_000_000 },
        model: { providerID: "opencode", modelID: "big-pickle#quick" },
        directory: "/secret/workspace",
      },
      {
        id: "ses_bbbbbbbb",
        name: "Baru",
        updatedAt: "2026-11-30T10:00:00.000Z",
        model: "opencode/beam-free",
      },
      { id: "bad" },
    ],
  };
  const sessions = sessionSummaries(payload);
  assert.deepEqual(sessions.map((session) => session.title), ["Baru", "Lama"]);
  assert.equal(sessions[0].model, "opencode/beam-free");
  assert.equal(sessions[1].model, "opencode/big-pickle");
  assert.ok(!JSON.stringify(sessions).includes("/secret"));
  assert.deepEqual(sessionSummaries({ data: { sessions: payload.data } }).length, 2);
});

test("chat history strips injected context and drops tool-only entries", () => {
  const injected = maintenanceContext("Cek build");
  const payload = {
    data: [
      { id: "u1", role: "user", content: [{ type: "text", text: injected }], time: { created: 1_700_000_000_000 } },
      { id: "t1", role: "tool", content: [{ type: "text", text: "rahasia" }] },
      { id: "a1", role: "assistant", content: [{ type: "step-start" }, { type: "text", text: "Build hijau." }] },
    ],
  };
  const messages = chatMessages(payload);
  assert.deepEqual(messages.map((message) => message.role), ["user", "assistant"]);
  assert.equal(messages[0].text, "Cek build");
  assert.equal(messages[1].text, "Build hijau.");
  assert.ok(!JSON.stringify(messages).includes("Konteks pemeliharaan"));
  assert.ok(!JSON.stringify(messages).includes("rahasia"));
  assert.equal(visiblePrompt(injected), "Cek build");
});

test("session title is derived from the first prompt only", () => {
  assert.equal(sessionTitle("  Cek alur download\nbaris kedua  "), "Cek alur download");
  assert.equal(sessionTitle("   "), "Sesi baru");
  assert.equal(sessionTitle("x".repeat(120)).length, 60);
});
