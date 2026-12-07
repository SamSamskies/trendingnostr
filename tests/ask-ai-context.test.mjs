import assert from "node:assert/strict";
import test from "node:test";
import {
  completeAssistantTurn,
  formatPromptDateTime,
  patchNoteContextHistory,
  preferredResponseLanguage,
  settlePendingAssistantTurn,
  stripTrailingSources,
  systemPrompt,
  systemPromptChanged,
} from "../src/ask-ai-context.ts";
import { noteImageUrls } from "../src/media.ts";

const ISO_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/;

test("response language uses browser preference order and language fallback", () => {
  assert.equal(
    preferredResponseLanguage({ languages: ["es-MX", "en-US"], language: "fr" }),
    "es-MX",
  );
  assert.equal(
    preferredResponseLanguage({ languages: [], language: "fr-CA" }),
    "fr-CA",
  );
  assert.equal(preferredResponseLanguage({ language: "pt-br" }), "pt-BR");
  assert.equal(
    preferredResponseLanguage({
      languages: ["", "not_a_locale", "ja"],
      language: "en",
    }),
    "ja",
  );
  assert.equal(
    preferredResponseLanguage({ languages: [" "], language: "de" }),
    "de",
  );
});

test("missing or unusable browser language falls back to English", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  try {
    Object.defineProperty(globalThis, "navigator", {
      value: undefined,
      configurable: true,
    });
    assert.equal(preferredResponseLanguage(), "en");
  } finally {
    if (original) Object.defineProperty(globalThis, "navigator", original);
    else delete globalThis.navigator;
  }
  assert.equal(preferredResponseLanguage({}), "en");
  assert.equal(preferredResponseLanguage({ languages: [], language: "" }), "en");
  assert.equal(preferredResponseLanguage({ language: "not_a_locale" }), "en");
});

test("prompt timestamps are local ISO-8601 with a numeric offset", () => {
  const date = new Date("2026-10-29T13:02:45.500Z");
  const second = formatPromptDateTime(date);
  const minute = formatPromptDateTime(date, "minute");
  assert.match(second, ISO_OFFSET);
  assert.match(minute, ISO_OFFSET);
  assert.equal(Math.floor(Date.parse(second) / 1000), Math.floor(date.getTime() / 1000));
  assert.equal(Math.floor(Date.parse(minute) / 60_000), Math.floor(date.getTime() / 60_000));
  assert.ok(minute.endsWith(":00" + minute.slice(-6)));
  const offsetMin = -date.getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMin);
  const expectedZone = `${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
  assert.ok(second.endsWith(expectedZone));
  assert.ok(minute.endsWith(expectedZone));
});

test("shared prompt includes the current time and prioritizes language signals", () => {
  const now = new Date("2026-10-29T13:02:45Z");
  const prompt = systemPrompt(false, false, "es-ES", now);
  assert.ok(
    prompt.includes(
      `The current date and time is ${formatPromptDateTime(now, "minute")}.`,
    ),
  );
  const explicit = prompt.indexOf("1. Follow an explicit language request");
  const question = prompt.indexOf(
    "2. Otherwise, use the language of the reader's latest follow-up question",
  );
  const browser = prompt.indexOf("3. For the initial explanation");
  assert.ok(explicit >= 0 && explicit < question && question < browser);
  assert.ok(prompt.includes("reply in French"));
  assert.ok(prompt.includes("browser language: es-ES"));
  assert.ok(
    prompt.includes(
      "first user message is note context, not a reader question or language request",
    ),
  );
  assert.ok(prompt.includes("explain an English note in Spanish"));
  assert.ok(systemPrompt(false, false).includes("browser language: en."));
});

test("updating author metadata or web search preserves language and follow-up history", () => {
  const now = new Date("2026-10-29T13:02:00Z");
  const initial = "A trending Nostr note:\nAuthor: Unknown\nNote: Hello!";
  const history = [
    { role: "system", content: systemPrompt(true, false, "es-ES", now) },
    { role: "user", content: initial },
    { role: "assistant", content: "An open social protocol." },
    { role: "user", content: "What is a relay?" },
  ];
  const followups = history.slice(2);
  const updated = initial.replace("Unknown", "Alice");
  assert.equal(patchNoteContextHistory(history, updated, false, "es-ES", now), true);
  assert.ok(history[0].content.includes("You cannot search the web"));
  assert.ok(history[0].content.includes("browser language: es-ES"));
  assert.equal(history[1].content, updated);
  assert.deepEqual(history.slice(2), followups);
  assert.equal(patchNoteContextHistory(history, updated, false, "es-ES", now), false);

  const withImage = [
    { type: "image", url: "https://example.com/photo.png" },
    { type: "text", text: updated },
  ];
  assert.equal(patchNoteContextHistory(history, withImage, true, "es-ES", now), true);
  assert.equal(history[0].content, systemPrompt(true, true, "es-ES", now));
  assert.deepEqual(history.slice(2), followups);
});

test("note images dedupe the same Blossom blob across different hosts", () => {
  const hash = "ab".repeat(32);
  const inlineBlossom = `https://cdn.example/${hash}.png`;
  const imetaBlossom = `https://blossom.example/${hash}`;
  assert.deepEqual(
    noteImageUrls(inlineBlossom, [
      ["imeta", `url ${imetaBlossom}`, "m image/png"],
    ]),
    [inlineBlossom],
  );
});

test("a newer clock refreshes the system prompt without looking like the note changed", () => {
  const earlier = new Date("2026-10-29T13:02:00Z");
  const later = new Date("2026-10-29T14:15:00Z");
  const note = "A trending Nostr note:\nAuthor: Alice\nNote: Hello!";
  const history = [
    { role: "system", content: systemPrompt(true, false, "es-ES", earlier) },
    { role: "user", content: note },
  ];
  const previousSystem = history[0].content;
  assert.equal(patchNoteContextHistory(history, note, true, "es-ES", later), false);
  assert.equal(history[0].content, systemPrompt(true, false, "es-ES", later));
  assert.equal(history[1].content, note);
  assert.equal(systemPromptChanged(previousSystem, history[0].content), false);
});

test("engagement and author edits patch context without looking like a mode change", () => {
  const now = new Date("2026-10-29T13:02:00Z");
  const initial =
    "A trending Nostr note:\nAuthor: Unknown\nEngagement: unknown\nNote: Hello!";
  const updated =
    "A trending Nostr note:\nAuthor: Alice\nEngagement: 3 replies, 0 sats, 1 reactions, 0 reposts\nNote: Hello!";
  const history = [
    { role: "system", content: systemPrompt(true, false, "es-ES", now) },
    { role: "user", content: initial },
    { role: "assistant", content: "A greeting." },
  ];
  const previousSystem = history[0].content;
  assert.equal(patchNoteContextHistory(history, updated, true, "es-ES", now), true);
  assert.equal(systemPromptChanged(previousSystem, history[0].content), false);
  assert.equal(history[1].content, updated);

  const withImage = [
    { type: "image", url: "https://example.com/photo.png" },
    { type: "text", text: updated },
  ];
  const beforeImages = history[0].content;
  assert.equal(patchNoteContextHistory(history, withImage, true, "es-ES", now), true);
  assert.equal(systemPromptChanged(beforeImages, history[0].content), true);

  const beforeSearchOff = history[0].content;
  assert.equal(patchNoteContextHistory(history, withImage, false, "es-ES", now), true);
  assert.equal(systemPromptChanged(beforeSearchOff, history[0].content), true);
});

test("stripTrailingSources strips trailing Sources URL lists while preserving body links", () => {
  const redirect1 =
    "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQ" + "a".repeat(200);
  const redirect2 =
    "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQ" + "b".repeat(200);
  const body =
    "This refers to [Nostr NIP-01](https://github.com/nostr-protocol/nips/blob/master/01.md) and https://nostr.com.";
  const withSources = `${body}\n\nSources:\n- [NIP-01](${redirect1})\n- [Nostr](${redirect2})`;
  assert.equal(stripTrailingSources(withSources), body);

  const variants = [
    `${body}\n\n**Sources:**\n- [Example](https://example.com/a)\n`,
    `${body}\n\n**Sources**:\n* https://example.com/a\n* https://example.com/b  `,
    `${body}\n\n### Sources\n1. [One](https://example.com/1)\n2. [Two](https://example.com/2)`,
    `${body}\n\n## Sources:\n\n- https://example.com/1\n\n- https://example.com/2\n\n`,
  ];
  for (const variant of variants) {
    assert.equal(stripTrailingSources(variant), body);
  }

  const crlfBody = "Line one.\r\nLine two with [link](https://example.com).";
  const crlfReply = `${crlfBody}\r\n\r\nSources:\r\n- [Ref](https://example.com/ref)\r\n`;
  assert.equal(stripTrailingSources(crlfReply), crlfBody);

  const stacked = `${body}\n\nSources:\n- https://example.com/1\n\nSources:\n- https://example.com/2`;
  assert.equal(stripTrailingSources(stacked), body);

  const withChart = `${body}\n\n\`\`\`chart\n{"type":"bar","data":[{"label":"A","value":1},{"label":"B","value":2}]}\n\`\`\``;
  assert.equal(
    stripTrailingSources(`${withChart}\n\nSources:\n- [Ref](https://example.com/ref)`),
    withChart,
  );
});

test("stripTrailingSources preserves non-trailing, non-URL, and Sources-only replies", () => {
  const plain = "Just a normal answer with [a link](https://example.com).";
  assert.equal(stripTrailingSources(plain), plain);

  const nonTrailing = "Sources:\n- https://example.com/a\n\nBased on that, yes.";
  assert.equal(stripTrailingSources(nonTrailing), nonTrailing);

  const nonUrlList = "Answer.\n\nSources:\n- Alice's earlier note\n- Relays";
  assert.equal(stripTrailingSources(nonUrlList), nonUrlList);

  const mixedList = "Answer.\n\nSources:\n- https://example.com/a\n- Local relay cache";
  assert.equal(stripTrailingSources(mixedList), mixedList);

  const sourcesOnly = "Sources:\n- [Only](https://example.com/only)";
  assert.equal(stripTrailingSources(sourcesOnly), sourcesOnly);
});

test("completeAssistantTurn and settlePendingAssistantTurn strip trailing Sources in history only", () => {
  const body = "Verified via [the announcement](https://example.com/post).";
  const fullReply = `${body}\n\nSources:\n- [Announcement](https://vertexaisearch.cloud.google.com/grounding-api-redirect/xyz)`;

  const normalThread = {
    history: [
      { role: "system", content: "System" },
      { role: "user", content: "Note" },
    ],
    visible: [{ id: "a1", role: "assistant", content: "", pending: true }],
  };
  completeAssistantTurn(normalThread, "a1", fullReply);
  assert.equal(normalThread.visible[0].content, fullReply);
  assert.equal(normalThread.visible[0].pending, false);
  assert.deepEqual(normalThread.history.at(-1), {
    role: "assistant",
    content: body,
  });

  const pendingThread = {
    history: [
      { role: "system", content: "System" },
      { role: "user", content: "Note" },
      { role: "user", content: "Follow up?" },
    ],
    visible: [
      { id: "u2", role: "user", content: "Follow up?" },
      { id: "a2", role: "assistant", content: fullReply, pending: true },
    ],
    introStarted: true,
  };
  assert.equal(settlePendingAssistantTurn(pendingThread), undefined);
  assert.equal(pendingThread.visible[1].content, fullReply);
  assert.equal(pendingThread.visible[1].pending, false);
  assert.deepEqual(pendingThread.history.at(-1), {
    role: "assistant",
    content: body,
  });

  const emptyPendingThread = {
    history: [
      { role: "system", content: "System" },
      { role: "user", content: "Note" },
      { role: "assistant", content: "Intro." },
      { role: "user", content: "Draft follow-up" },
    ],
    visible: [
      { id: "a1", role: "assistant", content: "Intro.", pending: false },
      { id: "u2", role: "user", content: "Draft follow-up" },
      { id: "a2", role: "assistant", content: "", pending: true },
    ],
    introStarted: true,
  };
  assert.equal(settlePendingAssistantTurn(emptyPendingThread), "Draft follow-up");
  assert.equal(emptyPendingThread.visible.length, 1);
  assert.equal(emptyPendingThread.history.length, 3);
  assert.equal(emptyPendingThread.history.at(-1)?.role, "assistant");
});

test("systemPrompt nudges single focused web search only when search is enabled", () => {
  const searchOn = systemPrompt(true, false, "en");
  const searchOff = systemPrompt(false, false, "en");
  assert.ok(searchOn.includes("at most one focused search"));
  assert.ok(!searchOff.includes("at most one focused search"));
});
