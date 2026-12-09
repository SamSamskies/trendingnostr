/**
 * Soft demotion starts above this many distinct hashtags (`t` tags or `#…`
 * in content).
 */
export declare const MAX_HASHTAG_TAGS: number;

/** Soft demotion starts above this many http(s) URLs in note content. */
export declare const MAX_HTTP_LINKS: number;

/**
 * Hostnames whose links heavily demote a note in ranking.
 * Matched case-insensitively, including subdomains.
 */
export declare const DOWNRANKED_LINK_HOSTS: ReadonlySet<string>;

/**
 * Hostnames whose links hard-drop a note from the trending feed.
 * Matched case-insensitively, including subdomains.
 */
export declare const BANNED_LINK_HOSTS: ReadonlySet<string>;

/**
 * Temporary hashtag soft demotions. Each entry expires after `until` (ISO 8601).
 * Matched case-insensitively on NIP-12 `t` tags and `#…` in content.
 */
export declare const DOWNRANKED_HASHTAGS: ReadonlyArray<{
  tag: string;
  until: string;
}>;

/**
 * Hashtags that hard-drop a note from the trending feed.
 * Matched case-insensitively on NIP-12 `t` tags and `#…` in content.
 */
export declare const BANNED_HASHTAGS: ReadonlySet<string>;

/**
 * Whole words that hard-drop a note from the trending feed when they appear
 * in content. Case-insensitive; matched on word boundaries.
 */
export declare const BANNED_WORDS: ReadonlySet<string>;

/** Cap kind-1 `content` in API / Runtime Cache payloads. */
export declare const MAX_CACHED_NOTE_CONTENT_CHARS: number;

/** True when the entire trimmed body is a JSON object or array. */
export declare function isJsonOnlyContent(content: string): boolean;

/** Blank / whitespace-only or JSON-only kind 1 bodies — common spam. */
export declare function hasDisplayableNoteContent(note: {
  content?: unknown;
}): boolean;

/** Distinct non-empty `t` tag values on a kind 1 event (NIP-12 hashtags). */
export declare function countHashtagTags(tags: string[][] | undefined): number;

/** Distinct `#hashtag` tokens in kind 1 content (lowercase). */
export declare function countHashtagsInContent(
  content: string | undefined
): number;

/**
 * Hashtag count for ranking demotion: max of NIP-12 `t` tags and `#…` in content.
 */
export declare function countNoteHashtags(note: {
  tags?: string[][];
  content?: string;
}): number;

/** Count of http(s) URLs in kind 1 content (occurrence count, not distinct). */
export declare function countHttpLinks(content: string | undefined): number;

/**
 * True when content has an http(s) URL whose host is in DOWNRANKED_LINK_HOSTS
 * (exact match or subdomain).
 */
export declare function hasDownrankedLinkHost(
  content: string | undefined
): boolean;

/**
 * True when content has an http(s) URL whose host is in BANNED_LINK_HOSTS
 * (exact match or subdomain). Those notes are dropped from the feed.
 */
export declare function hasBannedLinkHost(
  content: string | undefined
): boolean;

/**
 * Active tags from DOWNRANKED_HASHTAGS whose `until` is still in the future.
 */
export declare function activeDownrankedHashtags(nowMs?: number): Set<string>;

/**
 * True when a note has a hashtag in BANNED_HASHTAGS via NIP-12 `t` tags or
 * `#…` in content. Those notes are dropped from the feed.
 */
export declare function hasBannedHashtag(note: {
  tags?: string[][];
  content?: unknown;
}): boolean;

/**
 * True when content contains a whole word from BANNED_WORDS (case-insensitive,
 * word boundaries). Those notes are dropped from the feed.
 */
export declare function hasBannedWord(content: string | undefined): boolean;

/**
 * True when a note has an active downranked hashtag (not yet past `until`).
 */
export declare function hasDownrankedHashtag(
  note: {
    tags?: string[][];
    content?: unknown;
  },
  nowMs?: number
): boolean;

/**
 * True when a string contains a likely XSS attack payload (`javascript:` /
 * `vbscript:` URI payloads, scriptable `data:` URIs, or HTML/SVG script/event
 * handler injections).
 */
export declare function hasXssContent(content: unknown): boolean;

/**
 * True when a note contains an XSS payload in its content or tag values.
 */
export declare function hasXssPayload(
  note:
    | {
        tags?: string[][];
        content?: unknown;
      }
    | null
    | undefined
): boolean;

/**
 * Displayable body, no banned link host, no banned hashtag, no banned word,
 * and no XSS payload — used before ranking / feed assembly.
 */
export declare function isEligibleTrendingNote(note: {
  tags?: string[][];
  content?: unknown;
}): boolean;

/**
 * Truncate oversized note content for cache/API payloads.
 * Ranking must run on the full body before this (link demotion).
 */
export declare function trimNoteContentForCache<T extends { content?: string }>(
  note: T
): T;
