/**
 * Content gates shared by client (`src/nostr.ts`) and server (`lib/trendingFeed.js`)
 * for trending kind 1 notes and NIP-22 kind 1111 comments.
 */

/**
 * Soft demotion starts above this many distinct hashtags (`t` tags or `#…`
 * in content). Spammers dump either tags-only or content-only hashtag farms.
 */
export const MAX_HASHTAG_TAGS = 3;

/**
 * Soft demotion starts above this many http(s) URLs in note content.
 * Link-farm / SEO dumps pad kind 1s with dozens of promotional URLs.
 */
export const MAX_HTTP_LINKS = 3;

/**
 * Hostnames whose links heavily demote a note in ranking (spam / promo dumps).
 * Matched case-insensitively, including subdomains (`www.` stripped first).
 */
export const DOWNRANKED_LINK_HOSTS = new Set([
  "theboard.world",
  "yesodi.com",
  "t.me",
  "telegram.me",
]);

/**
 * Hostnames whose links hard-drop a note from the trending feed (malware /
 * scam / known-bad promo). Same matching rules as DOWNRANKED_LINK_HOSTS.
 */
export const BANNED_LINK_HOSTS = new Set([
  "luckywavebet-uk.com",
  "playfinabet-si.com",
  "wildzplay-nz.com",
  "cowboys777.com",
  "ivibetgira-pt.com",
  "targat.bet",
  "swiftcasinouk.com",
  "extremecasinobet-ca.com",
  "mtproto.cloud",
  "bloggersminds.com",
  "loca.lt",
  "nawitop.ru",
  "airdrop-live-e237b9.surge.sh",
]);

/**
 * Temporary hashtag soft demotions (NIP-12 `t` tags or `#…` in content).
 * Each entry expires after `until` (ISO 8601). Applied in `noteContentRankFactor`
 * — sinks score and demoted engagement floor without a hard ban.
 *
 * @type {ReadonlyArray<{ tag: string, until: string }>}
 */
export const DOWNRANKED_HASHTAGS = [
  // Coordinated election-campaign spam; revisit after ~24h.
  { tag: "aquebradavenceu", until: "2026-10-10T01:30:00.000Z" },
];

/**
 * Hashtags that hard-drop a note from the trending feed (NIP-12 `t` tags or
 * `#…` in content). Case-insensitive. NSFW entries started from Gleasonator
 * AntiPornPolicy; the set also includes other hard-ban tags (e.g. slurs):
 * https://jsr.io/@gleasonator/policy/0.9.8/policies/AntiPornPolicy.ts
 */
export const BANNED_HASHTAGS = new Set([
  "adult",
  "ass",
  "assworship",
  "boobs",
  "boobies",
  "butt",
  "cock",
  "dick",
  "dickpic",
  "explosionloli",
  "femboi",
  "femboy",
  "fetish",
  "fuck",
  "freeporn",
  "girls",
  "loli",
  "milf",
  "nude",
  "nudity",
  "nsfw",
  "pantsu",
  "pussy",
  "porn",
  "porno",
  "porntube",
  "pornvideo",
  "sex",
  "sexpervertsyndicate",
  "sexporn",
  "sexy",
  "slut",
  "teen",
  "tits",
  "teenporn",
  "teens",
  "transnsfw",
  "xxx",
  "うちの子を置くとみんながうちの子に対する印象をリアクションしてくれるタグ",
  "nigger",
  "niggers",
]);

/**
 * Whole words that hard-drop a note from the trending feed when they appear
 * in content. Case-insensitive; matched on word boundaries (`\b`).
 */
export const BANNED_WORDS = new Set(["nigger", "niggers"]);

/**
 * Cap kind-1 `content` in API / Runtime Cache payloads.
 * SEO dumps can be hundreds of KB; write units track bytes.
 */
export const MAX_CACHED_NOTE_CONTENT_CHARS = 2000;

const CACHED_NOTE_CONTENT_TRUNCATE_SUFFIX = "\n\n… (content truncated)";

/**
 * True when the entire trimmed body is a JSON object or array.
 * Bots/bridges often abuse kind 1 with protocol payloads (chat bridges, telemetry).
 */
export function isJsonOnlyContent(content) {
  if (typeof content !== "string") return false;
  const trimmed = content.trim();
  if (!trimmed || (trimmed[0] !== "{" && trimmed[0] !== "[")) return false;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed !== null && typeof parsed === "object";
  } catch {
    return false;
  }
}

/**
 * Blank / whitespace-only or JSON-only kind 1 bodies — common spam.
 * Media notes put URLs in content, so they still pass.
 */
export function hasDisplayableNoteContent(note) {
  if (!note || typeof note.content !== "string") return false;
  const trimmed = note.content.trim();
  if (!trimmed) return false;
  if (isJsonOnlyContent(trimmed)) return false;
  return true;
}

/** Distinct non-empty `t` tag values on a kind 1 event (NIP-12 hashtags). */
export function countHashtagTags(tags) {
  if (!Array.isArray(tags)) return 0;
  const seen = new Set();
  for (const tag of tags) {
    if (!Array.isArray(tag) || tag[0] !== "t") continue;
    const value = typeof tag[1] === "string" ? tag[1].trim().toLowerCase() : "";
    if (value) seen.add(value);
  }
  return seen.size;
}

/**
 * Distinct `#hashtag` tokens in kind 1 content (lowercase).
 * Requires a start/whitespace/punctuation boundary so URL fragments are skipped.
 */
export function countHashtagsInContent(content) {
  if (typeof content !== "string" || !content) return 0;
  const seen = new Set();
  // Fresh /g regex each call so lastIndex cannot leak across notes.
  const re = /(?:^|[\s([{'"“‘])#([a-zA-Z0-9_]+)/g;
  let match;
  while ((match = re.exec(content)) !== null) {
    const value = match[1].toLowerCase();
    if (value) seen.add(value);
  }
  return seen.size;
}

/**
 * Hashtag count for ranking demotion: max of NIP-12 `t` tags and `#…` in content.
 */
export function countNoteHashtags(note) {
  return Math.max(
    countHashtagTags(note?.tags),
    countHashtagsInContent(note?.content)
  );
}

/** Count of http(s) URLs in kind 1 content (occurrence count, not distinct). */
export function countHttpLinks(content) {
  if (typeof content !== "string" || !content) return 0;
  // Fresh /g regex each call so lastIndex cannot leak across notes.
  const matches = content.match(/https?:\/\/[^\s<>"']+/gi);
  return matches ? matches.length : 0;
}

/**
 * Strip trailing punctuation often glued onto URLs in prose (`.`, `)`, etc.).
 * Keeps balanced `)`, `]`, `}` that belong to the path (e.g. Wikipedia).
 */
function stripTrailingUrlPunctuation(raw) {
  let url = raw;
  while (url.length > 0) {
    const ch = url.at(-1);
    if (".,;:!?\"'".includes(ch)) {
      url = url.slice(0, -1);
      continue;
    }
    if (ch === ")" || ch === "]" || ch === "}") {
      const open = ch === ")" ? "(" : ch === "]" ? "[" : "{";
      const opens = url.split(open).length - 1;
      const closes = url.split(ch).length - 1;
      if (closes > opens) {
        url = url.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return url;
}

/**
 * True when `host` equals an entry in `hosts` or is a subdomain of one.
 * @param {string} host Lowercased hostname with `www.` already stripped.
 * @param {ReadonlySet<string>} hosts
 */
function hostMatchesSet(host, hosts) {
  for (const blocked of hosts) {
    if (host === blocked || host.endsWith(`.${blocked}`)) return true;
  }
  return false;
}

/**
 * True when content has an http(s) URL whose host is in `hosts`
 * (exact match or subdomain).
 * @param {string | undefined} content
 * @param {ReadonlySet<string>} hosts
 */
function contentHasLinkHostIn(content, hosts) {
  if (typeof content !== "string" || !content || hosts.size === 0) return false;
  const matches = content.match(/https?:\/\/[^\s<>"']+/gi);
  if (!matches) return false;
  for (const raw of matches) {
    try {
      const host = new URL(stripTrailingUrlPunctuation(raw)).hostname
        .replace(/^www\./i, "")
        .replace(/\.$/, "")
        .toLowerCase();
      if (hostMatchesSet(host, hosts)) return true;
    } catch {
      // Malformed URL fragment in content — ignore.
    }
  }
  return false;
}

/**
 * True when content has an http(s) URL whose host is in DOWNRANKED_LINK_HOSTS
 * (exact match or subdomain).
 */
export function hasDownrankedLinkHost(content) {
  return contentHasLinkHostIn(content, DOWNRANKED_LINK_HOSTS);
}

/**
 * True when content has an http(s) URL whose host is in BANNED_LINK_HOSTS
 * (exact match or subdomain). Those notes are dropped from the feed.
 */
export function hasBannedLinkHost(content) {
  return contentHasLinkHostIn(content, BANNED_LINK_HOSTS);
}

/**
 * Active entries from DOWNRANKED_HASHTAGS whose `until` is still in the future.
 *
 * @param {number} [nowMs]
 * @returns {Set<string>}
 */
export function activeDownrankedHashtags(nowMs = Date.now()) {
  const active = new Set();
  for (const entry of DOWNRANKED_HASHTAGS) {
    if (!entry || typeof entry.tag !== "string") continue;
    const tag = entry.tag.trim().toLowerCase();
    if (!tag) continue;
    const untilMs = Date.parse(entry.until);
    if (Number.isFinite(untilMs) && nowMs < untilMs) active.add(tag);
  }
  return active;
}

/**
 * True when `note` has any hashtag in `hashtags` via NIP-12 `t` tags or `#…`
 * in content (same matching rules as banned / downranked hashtags).
 *
 * @param {{ tags?: string[][], content?: unknown }} note
 * @param {ReadonlySet<string>} hashtags lowercase tags
 */
function noteHasHashtagInSet(note, hashtags) {
  if (!note || !hashtags || hashtags.size === 0) return false;
  if (Array.isArray(note.tags)) {
    for (const tag of note.tags) {
      if (!Array.isArray(tag) || tag[0] !== "t") continue;
      const value = typeof tag[1] === "string" ? tag[1].trim().toLowerCase() : "";
      if (value && hashtags.has(value)) return true;
    }
  }
  if (typeof note.content !== "string" || !note.content) return false;
  // Fresh /g regex each call so lastIndex cannot leak across notes.
  const re = /(?:^|[\s([{'"“‘])#([a-zA-Z0-9_]+)/g;
  let match;
  while ((match = re.exec(note.content)) !== null) {
    if (hashtags.has(match[1].toLowerCase())) return true;
  }
  // Non-ASCII tags (e.g. Japanese) are not matched by the ASCII extractor.
  const lowered = note.content.toLowerCase();
  for (const candidate of hashtags) {
    if (/^[a-z0-9_]+$/.test(candidate)) continue;
    const needle = `#${candidate}`;
    let from = 0;
    while (from < lowered.length) {
      const idx = lowered.indexOf(needle, from);
      if (idx === -1) break;
      if (idx === 0 || /[\s([{'"“‘]/.test(note.content[idx - 1])) return true;
      from = idx + 1;
    }
  }
  return false;
}

/**
 * True when a note has a hashtag in BANNED_HASHTAGS via NIP-12 `t` tags or
 * `#…` in content. Those notes are dropped from the feed.
 */
export function hasBannedHashtag(note) {
  return noteHasHashtagInSet(note, BANNED_HASHTAGS);
}

/**
 * True when content contains a whole word from BANNED_WORDS (case-insensitive,
 * `\b` boundaries). Those notes are dropped from the feed.
 *
 * @param {unknown} content
 */
export function hasBannedWord(content) {
  if (typeof content !== "string" || !content || BANNED_WORDS.size === 0) {
    return false;
  }
  for (const word of BANNED_WORDS) {
    if (typeof word !== "string" || !word) continue;
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Fresh /i regex each call so lastIndex cannot leak across notes.
    if (new RegExp(`\\b${escaped}\\b`, "i").test(content)) return true;
  }
  return false;
}

/**
 * True when a note has an active downranked hashtag (not yet past `until`).
 *
 * @param {{ tags?: string[][], content?: unknown }} note
 * @param {number} [nowMs]
 */
export function hasDownrankedHashtag(note, nowMs = Date.now()) {
  return noteHasHashtagInSet(note, activeDownrankedHashtags(nowMs));
}

const NAMED_XSS_ENTITIES = {
  colon: ":",
  tab: "\t",
  newline: "\n",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  lpar: "(",
  rpar: ")",
  sol: "/",
};

/**
 * Decode ASCII numeric HTML entities (`&#106;`, `&#x6a;`, with optional `;`)
 * and XSS-relevant named entities so obfuscated payloads are normalized.
 */
function decodeHtmlEntitiesForXss(text) {
  if (!text.includes("&")) return text;
  return text.replace(
    /&(?:#x([0-9a-f]{1,7})|#(\d{1,7})|([a-z]{2,8}));?/gi,
    (match, hex, dec, named) => {
      if (named) {
        return NAMED_XSS_ENTITIES[named.toLowerCase()] ?? match;
      }
      const code = hex ? Number.parseInt(hex, 16) : Number.parseInt(dec, 10);
      if (!Number.isFinite(code) || code < 0 || code > 0x7f) return match;
      return String.fromCodePoint(code);
    }
  );
}

// ASCII control chars + zero-width chars that browsers strip or attackers insert
// inside URI schemes to bypass naive prefix checks (e.g. `java\tscript:`).
const CTRL_OR_ZW = "[\\x00-\\x1f\\x7f\\u200b-\\u200d\\ufeff]*";

const OBFUSCATED_JS_SCHEME_SOURCE =
  `(?:^|[^a-zA-Z0-9_$])((?:` +
  ["j", "a", "v", "a", "s", "c", "r", "i", "p", "t"].join(CTRL_OR_ZW) +
  "|" +
  ["v", "b", "s", "c", "r", "i", "p", "t"].join(CTRL_OR_ZW) +
  `)${CTRL_OR_ZW}):`;

const OBFUSCATED_DATA_XSS_RE = new RegExp(
  `(?:^|[^a-zA-Z0-9_$])${["d", "a", "t", "a"].join(CTRL_OR_ZW)}${CTRL_OR_ZW}:\\s*` +
    `(?:text\\/(?:html|javascript|ecmascript|xml)|application\\/(?:xhtml\\+xml|javascript|x-javascript|ecmascript|xml)|image\\/svg\\+xml)\\s*[;,]`,
  "i"
);

const HTML_EVENT_HANDLER_RE =
  /[\s/"']on(?:abort|afterprint|animation[a-z]+|auxclick|before[a-z]+|blur|cancel|canplay[a-z]*|change|click|close|contextmenu|copy|cuechange|cut|dblclick|drag[a-z]*|durationchange|emptied|ended|error|focus[a-z]*|formdata|gotpointercapture|hashchange|input|invalid|key[a-z]+|load[a-z]*|lostpointercapture|message[a-z]*|mouse[a-z]+|offline|online|pagehide|pageshow|paste|pause|play[a-z]*|pointer[a-z]+|popstate|progress|ratechange|reset|resize|scroll[a-z]*|search|seeked|seeking|select[a-z]*|slotchange|stalled|storage|submit|suspend|timeupdate|toggle|touch[a-z]+|transition[a-z]+|unload|volumechange|waiting|wheel|start|bounce|finish|begin|end|repeat)\s*=/i;

const DANGEROUS_ATTR_URI_RE =
  /(?:^|[\s/"'])(?:href|src|action|formaction|xlink:href|data|poster|background)\s*=\s*["']?\s*(?:(?:javascript|vbscript)\s*:|data\s*:\s*(?:text\/(?:html|javascript|ecmascript|xml)|application\/(?:xhtml\+xml|javascript|x-javascript|ecmascript|xml)|image\/svg\+xml)\s*[;,])/i;

const DANGEROUS_STYLE_RE =
  /(?:^|[\s/"'])style\s*=\s*(?:"[^"]*(?:expression\s*\(|javascript\s*:|url\s*\(\s*['"]?\s*(?:javascript\s*:|data\s*:\s*image\/svg\+xml))[^"]*"|'[^']*(?:expression\s*\(|javascript\s*:|url\s*\(\s*["']?\s*(?:javascript\s*:|data\s*:\s*image\/svg\+xml))[^']*')/i;

const JS_UNSPACED_TAIL_RE =
  /^(?:\/\/|\/\*|%[0-9a-f]{2}|[({[!~+'`"]|[a-zA-Z_$][\w$]*(?:\.[a-zA-Z_$][\w$]*|\s*\[[^\]]{1,80}\])*\s*(?:\(|`|=)|(?:void|return|throw|new|import|async|function|var|let|const|with)\b|(?:window|document|location|top|self|parent|globalThis|localStorage|sessionStorage|nostr)\s*(?:\.|\[))/i;

// Spaced `javascript: …` is usually language-name prose ("JavaScript: …").
// Only treat DOM globals as XSS when a property is invoked, assigned, or
// bracket-accessed — bare `document.foo` / `window.bar` discussion stays safe.
const JS_SPACED_TAIL_RE =
  /^(?:\/\/|\/\*|%[0-9a-f]{2}|(?:async\s*)?\([^)]{0,120}\)\s*=>|\(\s*(?:async\s+)?function\b|(?:eval|Function|fetch|atob|alert|confirm|prompt|import|setTimeout|setInterval|void)\s*(?:\(\s*[^)\s]|`)|(?:window|document|location|top|self|parent|globalThis|localStorage|sessionStorage|nostr)\s*(?:\[|=|\.[a-zA-Z_$][\w$]*\s*(?:\(|`|=|\[)))/i;

const SCRIPT_CODE_START_RE =
  /^(?:[a-zA-Z_$][\w$.]*\s*(?:\(|`|=)|\(|(?:async|function|new|import|return|throw|void|var|let|const)\b|\/\/|\/\*)/i;

function hasScriptSchemePayload(text) {
  const re = new RegExp(OBFUSCATED_JS_SCHEME_SOURCE, "gi");
  let match;
  while ((match = re.exec(text)) !== null) {
    const schemeStart = match.index + (match[0].length - match[1].length - 1);
    const before = text.slice(Math.max(0, schemeStart - 40), schemeStart);

    // Inside a Markdown link `](javascript:...)` or HTML attribute `href="javascript:..."`.
    if (
      /\]\s*\(\s*$/.test(before) ||
      /(?:href|src|action|formaction|xlink:href|data)\s*=\s*["']?\s*$/i.test(
        before
      )
    ) {
      return true;
    }

    const after = text.slice(re.lastIndex, re.lastIndex + 300);
    if (!after || /^[\r\n]/.test(after)) continue;

    if (/^[ \t]/.test(after)) {
      const trimmed = after.replace(/^[\x00-\x20\u200b-\u200d\ufeff]+/, "");
      if (JS_SPACED_TAIL_RE.test(trimmed)) return true;
    } else {
      const cleaned = after.replace(/^[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200d\ufeff]+/, "");
      if (JS_UNSPACED_TAIL_RE.test(cleaned)) return true;
    }
  }
  return false;
}

function hasHtmlXssPayload(text) {
  if (!text.includes("<")) return false;

  // Flag `<script>` bodies that look like JS. Do not treat a bare open+close
  // mention as XSS — prose like "escape <script> and </script> in text" is fine.
  // External scripts (`src=`) are caught in the attribute scan below.
  const scriptOpenRe = /<script(?=[\s/>])[^<>]{0,500}>/gi;
  let scriptMatch;
  while ((scriptMatch = scriptOpenRe.exec(text)) !== null) {
    const afterStart = scriptMatch.index + scriptMatch[0].length;
    const closeMatch = /<\/script\s*>/i.exec(text.slice(afterStart));
    const bodyEnd = closeMatch
      ? Math.min(closeMatch.index, 200)
      : 200;
    const snippet = text
      .slice(afterStart, afterStart + bodyEnd)
      .replace(/^[\s\x00-\x1f\u200b-\u200d\ufeff]+/, "");
    if (SCRIPT_CODE_START_RE.test(snippet)) return true;
  }

  // Linear-time tag scan (bounded `[^<>]` prevents backtracking).
  const tagRe = /<([a-zA-Z][a-zA-Z0-9-]*)(?=[\s/>])([^<>]{0,2000})>?/g;
  let tagMatch;
  while ((tagMatch = tagRe.exec(text)) !== null) {
    const tag = tagMatch[1].toLowerCase();
    const attrs = tagMatch[2];
    if (!attrs) continue;

    if (HTML_EVENT_HANDLER_RE.test(attrs)) return true;
    if (tag === "script" && /[\s/"']src\s*=/i.test(attrs)) return true;
    if (tag === "iframe" && /[\s/"']srcdoc\s*=/i.test(attrs)) return true;
    if (tag === "object" && /[\s/"']data\s*=/i.test(attrs)) return true;
    if (tag === "embed" && /[\s/"']src\s*=/i.test(attrs)) return true;
    if (tag === "meta" && /[\s/"']http-equiv\s*=\s*["']?refresh\b/i.test(attrs)) {
      return true;
    }
    if (tag === "base" && /[\s/"']href\s*=/i.test(attrs)) return true;

    const strippedAttrs = attrs.replace(/[\x00-\x1f\x7f\u200b-\u200d\ufeff]+/g, "");
    if (DANGEROUS_ATTR_URI_RE.test(strippedAttrs)) return true;
    if (DANGEROUS_STYLE_RE.test(strippedAttrs)) return true;
  }

  return false;
}

/**
 * True when a string contains a likely XSS attack payload: `javascript:` /
 * `vbscript:` URI payloads (including obfuscated schemes and `//https://`
 * link-parser bypasses), scriptable `data:` URIs, or HTML/SVG script/event
 * handler injections.
 *
 * @param {unknown} content
 */
export function hasXssContent(content) {
  if (typeof content !== "string" || !content) return false;
  const decoded = decodeHtmlEntitiesForXss(content);
  if (hasScriptSchemePayload(decoded)) return true;
  if (OBFUSCATED_DATA_XSS_RE.test(decoded)) return true;
  if (hasHtmlXssPayload(decoded)) return true;
  return false;
}

/**
 * True when a note contains an XSS payload in its content or tag values.
 *
 * @param {{ tags?: string[][], content?: unknown } | null | undefined} note
 */
export function hasXssPayload(note) {
  if (!note || typeof note !== "object") return false;
  if (hasXssContent(note.content)) return true;
  if (Array.isArray(note.tags)) {
    for (const tag of note.tags) {
      if (!Array.isArray(tag)) continue;
      for (let i = 1; i < tag.length; i++) {
        if (hasXssContent(tag[i])) return true;
      }
    }
  }
  return false;
}

/**
 * True when a note should enter ranking / feed assembly: displayable body,
 * no banned link host, no banned hashtag, no banned word, and no XSS payload.
 */
export function isEligibleTrendingNote(note) {
  return (
    hasDisplayableNoteContent(note) &&
    !hasBannedLinkHost(note?.content) &&
    !hasBannedHashtag(note) &&
    !hasBannedWord(note?.content) &&
    !hasXssPayload(note)
  );
}

/**
 * Truncate oversized note content for cache/API payloads.
 * Prefer cutting on a newline so URLs are less often bisected.
 * Ranking must run on the full body before this (link demotion).
 *
 * @template {{ content?: string }} T
 * @param {T} note
 * @returns {T}
 */
export function trimNoteContentForCache(note) {
  if (!note || typeof note.content !== "string") return note;
  if (note.content.length <= MAX_CACHED_NOTE_CONTENT_CHARS) return note;

  const budget = Math.max(
    0,
    MAX_CACHED_NOTE_CONTENT_CHARS - CACHED_NOTE_CONTENT_TRUNCATE_SUFFIX.length
  );
  let cut = note.content.slice(0, budget);
  const lastNl = cut.lastIndexOf("\n");
  if (lastNl > budget * 0.5) cut = cut.slice(0, lastNl);
  return { ...note, content: cut + CACHED_NOTE_CONTENT_TRUNCATE_SUFFIX };
}
