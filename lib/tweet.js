/**
 * Server-side tweet fetching & normalization for X/Twitter status links.
 * JavaScript (not TypeScript): `vercel dev` crashes compiling `.ts` API routes.
 */

const TWEET_ID_RE = /^\d{1,25}$/;
const HANDLE_RE = /^[A-Za-z0-9_]{1,30}$/;
const UPSTREAM_TIMEOUT_MS = 4_500;
const MAX_JSON_BYTES = 512_000;
const MAX_MEDIA = 4;
const USER_AGENT = "trendingnostr/1.0 (+https://trendingnostr.com)";
const BARE_ARTICLE_OR_TCO_URL_RE =
  /^https?:\/\/(?:(?:www\.)?x\.com\/i\/article\/\S+|t\.co\/\S+)$/i;

export function isValidTweetId(value) {
  return typeof value === "string" && TWEET_ID_RE.test(value);
}

export function getSyndicationToken(id) {
  return ((Number(id) / 1e15) * Math.PI)
    .toString(36)
    .replace(/(0+|\.)/g, "");
}

function safeHttpUrl(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (parsed.username || parsed.password) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

function canonicalTweetUrl(id, handle) {
  if (typeof handle === "string" && HANDLE_RE.test(handle) && handle.toLowerCase() !== "i") {
    return `https://x.com/${handle}/status/${id}`;
  }
  return `https://x.com/i/status/${id}`;
}

function decodeEntities(value) {
  return String(value || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      try {
        return Number.isFinite(code) ? String.fromCodePoint(code) : "";
      } catch {
        return "";
      }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      try {
        return Number.isFinite(code) ? String.fromCodePoint(code) : "";
      } catch {
        return "";
      }
    });
}

function parseDateSeconds(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return null;
  return Math.floor(ms / 1000);
}

function positiveInt(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : null;
}

function extractFxMedia(mediaObj) {
  if (!mediaObj || typeof mediaObj !== "object") return [];
  const rawList = Array.isArray(mediaObj.all)
    ? mediaObj.all
    : [
        ...(Array.isArray(mediaObj.photos) ? mediaObj.photos : []),
        ...(Array.isArray(mediaObj.videos) ? mediaObj.videos : []),
      ];

  const items = [];
  for (const entry of rawList) {
    if (items.length >= MAX_MEDIA) break;
    if (!entry || typeof entry !== "object") continue;

    const rawType = typeof entry.type === "string" ? entry.type.toLowerCase() : "";
    const isVideoLike =
      rawType === "video" || rawType === "gif" || Boolean(entry.thumbnail_url || entry.poster);

    if (isVideoLike && rawType !== "photo") {
      const url = safeHttpUrl(entry.thumbnail_url || entry.poster);
      if (!url) continue;
      items.push({
        type: rawType === "gif" ? "gif" : "video",
        url,
        alt: typeof entry.altText === "string" && entry.altText.trim()
          ? entry.altText.trim()
          : null,
        width: positiveInt(entry.width),
        height: positiveInt(entry.height),
      });
    } else {
      const url = safeHttpUrl(entry.url);
      if (!url) continue;
      items.push({
        type: "photo",
        url,
        alt: typeof entry.altText === "string" && entry.altText.trim()
          ? entry.altText.trim()
          : null,
        width: positiveInt(entry.width),
        height: positiveInt(entry.height),
      });
    }
  }
  return items;
}

function extractFxArticle(articleObj) {
  if (!articleObj || typeof articleObj !== "object") return null;
  const title =
    typeof articleObj.title === "string" ? articleObj.title.trim() : "";
  if (!title) return null;

  const previewText =
    typeof articleObj.preview_text === "string" && articleObj.preview_text.trim()
      ? articleObj.preview_text.trim()
      : null;
  const coverImage = safeHttpUrl(
    articleObj.cover_media?.media_info?.original_img_url ||
      articleObj.cover_media?.url
  );

  return { title, previewText, coverImage };
}

function normalizeFxTweetNode(tweet, fallbackId, includeQuote) {
  if (!tweet || typeof tweet !== "object") return null;

  const id = isValidTweetId(tweet.id)
    ? tweet.id
    : isValidTweetId(fallbackId)
      ? fallbackId
      : null;
  if (!id) return null;

  const rawHandle =
    typeof tweet.author?.screen_name === "string"
      ? tweet.author.screen_name.trim()
      : "";
  const authorHandle = HANDLE_RE.test(rawHandle) ? rawHandle : "";
  const authorName =
    typeof tweet.author?.name === "string" && tweet.author.name.trim()
      ? tweet.author.name.trim()
      : authorHandle
        ? `@${authorHandle}`
        : "X user";
  const authorAvatar = safeHttpUrl(tweet.author?.avatar_url);

  const createdAt =
    typeof tweet.created_timestamp === "number" &&
    Number.isFinite(tweet.created_timestamp)
      ? Math.floor(tweet.created_timestamp)
      : parseDateSeconds(tweet.created_at);

  const article = extractFxArticle(tweet.article);
  let text = typeof tweet.text === "string" ? tweet.text.trim() : "";
  if (article && BARE_ARTICLE_OR_TCO_URL_RE.test(text)) {
    text = "";
  }

  const media = extractFxMedia(tweet.media);
  const quote =
    includeQuote && tweet.quote
      ? normalizeFxTweetNode(tweet.quote, "", false)
      : null;

  if (!text && media.length === 0 && !article && !quote) return null;

  const result = {
    id,
    url: canonicalTweetUrl(id, authorHandle),
    authorName,
    authorHandle,
    authorAvatar,
    text,
    createdAt,
    media,
    article,
    truncated: false,
  };

  if (includeQuote) {
    result.quote = quote;
  }

  return result;
}

export function normalizeFxTwitter(payload, fallbackId = "") {
  if (!payload || typeof payload !== "object") return null;
  const tweet =
    payload.tweet && typeof payload.tweet === "object"
      ? payload.tweet
      : payload;
  return normalizeFxTweetNode(tweet, fallbackId, true);
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isQuotedTweetUrl(expandedUrl, quotedId) {
  if (!quotedId || typeof expandedUrl !== "string") return false;
  const pattern = new RegExp(`/status(?:es)?/${escapeRegExp(quotedId)}(?:[/?#]|$)`, "i");
  return pattern.test(expandedUrl);
}

function extractSyndicationMedia(payload) {
  const items = [];

  if (Array.isArray(payload.mediaDetails)) {
    for (const entry of payload.mediaDetails) {
      if (items.length >= MAX_MEDIA) break;
      if (!entry || typeof entry !== "object") continue;
      const url = safeHttpUrl(entry.media_url_https);
      if (!url) continue;

      const rawType = typeof entry.type === "string" ? entry.type.toLowerCase() : "";
      const type =
        rawType === "animated_gif"
          ? "gif"
          : rawType === "video"
            ? "video"
            : "photo";

      items.push({
        type,
        url,
        alt:
          typeof entry.ext_alt_text === "string" && entry.ext_alt_text.trim()
            ? entry.ext_alt_text.trim()
            : null,
        width: positiveInt(entry.original_info?.width),
        height: positiveInt(entry.original_info?.height),
      });
    }
    if (items.length > 0) return items;
  }

  if (Array.isArray(payload.photos)) {
    for (const photo of payload.photos) {
      if (items.length >= MAX_MEDIA) break;
      const url = safeHttpUrl(photo?.url);
      if (!url) continue;
      items.push({
        type: "photo",
        url,
        alt: null,
        width: positiveInt(photo?.width),
        height: positiveInt(photo?.height),
      });
    }
  }

  if (items.length < MAX_MEDIA && payload.video?.poster) {
    const url = safeHttpUrl(payload.video.poster);
    if (url) {
      items.push({
        type: "video",
        url,
        alt: null,
        width: null,
        height: null,
      });
    }
  }

  return items;
}

function processSyndicationText(payload, quotedId) {
  const rawText = typeof payload.text === "string" ? payload.text : "";
  if (!rawText) return "";

  let text = rawText;
  if (
    Array.isArray(payload.display_text_range) &&
    payload.display_text_range.length === 2
  ) {
    const [start, end] = payload.display_text_range;
    if (
      typeof start === "number" &&
      typeof end === "number" &&
      Number.isFinite(start) &&
      Number.isFinite(end) &&
      start >= 0 &&
      end >= start
    ) {
      // Slice by Unicode code points BEFORE entity decoding (matches Twitter indices).
      text = Array.from(rawText).slice(start, end).join("");
    }
  }

  if (Array.isArray(payload.mediaDetails)) {
    for (const entry of payload.mediaDetails) {
      if (typeof entry?.url === "string" && entry.url) {
        text = text.split(entry.url).join("");
      }
    }
  }

  if (Array.isArray(payload.entities?.urls)) {
    for (const entry of payload.entities.urls) {
      if (typeof entry?.url !== "string" || !entry.url) continue;
      if (isQuotedTweetUrl(entry.expanded_url, quotedId)) {
        text = text.split(entry.url).join("");
        continue;
      }
      const replacement =
        (typeof entry.display_url === "string" && entry.display_url.trim()) ||
        (typeof entry.expanded_url === "string" && entry.expanded_url.trim()) ||
        entry.url;
      text = text.split(entry.url).join(replacement);
    }
  }

  return decodeEntities(text)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeSyndicationNode(payload, fallbackId, includeQuote) {
  if (!payload || typeof payload !== "object") return null;
  if (payload.__typename === "TweetTombstone") return null;

  const id = isValidTweetId(payload.id_str)
    ? payload.id_str
    : isValidTweetId(fallbackId)
      ? fallbackId
      : null;
  if (!id) return null;

  const rawHandle =
    typeof payload.user?.screen_name === "string"
      ? payload.user.screen_name.trim()
      : "";
  const authorHandle = HANDLE_RE.test(rawHandle) ? rawHandle : "";
  const rawName =
    typeof payload.user?.name === "string" ? decodeEntities(payload.user.name).trim() : "";
  const authorName = rawName || (authorHandle ? `@${authorHandle}` : "X user");
  const authorAvatar = safeHttpUrl(payload.user?.profile_image_url_https);
  const createdAt = parseDateSeconds(payload.created_at);

  const quote =
    includeQuote && payload.quoted_tweet
      ? normalizeSyndicationNode(payload.quoted_tweet, "", false)
      : null;
  const quotedId =
    quote?.id ||
    (isValidTweetId(payload.quoted_tweet?.id_str)
      ? payload.quoted_tweet.id_str
      : "");

  const text = processSyndicationText(payload, quotedId);
  const media = extractSyndicationMedia(payload);
  const truncated = Boolean(
    payload.note_tweet || payload.truncated || payload.is_note_tweet
  );

  if (!text && media.length === 0 && !quote) return null;

  const result = {
    id,
    url: canonicalTweetUrl(id, authorHandle),
    authorName,
    authorHandle,
    authorAvatar,
    text,
    createdAt,
    media,
    article: null,
    truncated,
  };

  if (includeQuote) {
    result.quote = quote;
  }

  return result;
}

export function normalizeSyndicationTweet(payload, fallbackId = "") {
  return normalizeSyndicationNode(payload, fallbackId, true);
}

async function readJsonLimited(res, maxBytes) {
  const length = Number(res.headers?.get?.("content-length") || "0");
  if (length > maxBytes) {
    throw new Error("response_too_large");
  }

  let text;
  if (res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // ignore
        }
        throw new Error("response_too_large");
      }
      chunks.push(value);
    }

    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    text = new TextDecoder("utf-8").decode(merged);
  } else {
    text = await res.text();
    if (text.length > maxBytes) {
      throw new Error("response_too_large");
    }
  }

  return JSON.parse(text);
}

async function fetchJsonLimited(url, fetchImpl, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchImpl(url, {
      method: "GET",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": USER_AGENT,
      },
    });

    if (!res.ok) {
      return { ok: false, status: res.status, data: null };
    }

    const data = await readJsonLimited(res, MAX_JSON_BYTES);
    return { ok: true, status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchTweet(id, options = {}) {
  const { fetchImpl = globalThis.fetch, timeoutMs = UPSTREAM_TIMEOUT_MS } = options;

  if (!isValidTweetId(id)) {
    return { status: "not_found", provider: "none", tweet: null };
  }

  let sawNotFound = false;
  let sawHardError = false;

  try {
    const fxRes = await fetchJsonLimited(
      `https://api.fxtwitter.com/status/${id}`,
      fetchImpl,
      timeoutMs
    );
    if (fxRes.ok) {
      const tweet = normalizeFxTwitter(fxRes.data, id);
      if (tweet) {
        return { status: "ok", provider: "fxtwitter", tweet };
      }
    } else if (fxRes.status === 404) {
      sawNotFound = true;
    } else {
      sawHardError = true;
    }
  } catch {
    sawHardError = true;
  }

  try {
    const token = getSyndicationToken(id);
    const synRes = await fetchJsonLimited(
      `https://cdn.syndication.twimg.com/tweet-result?id=${id}&lang=en&token=${encodeURIComponent(token)}`,
      fetchImpl,
      timeoutMs
    );
    if (synRes.ok) {
      if (synRes.data?.__typename === "TweetTombstone") {
        sawNotFound = true;
      } else {
        const tweet = normalizeSyndicationTweet(synRes.data, id);
        if (tweet) {
          if (tweet.quote && !tweet.quote.truncated) {
            try {
              const quoteToken = getSyndicationToken(tweet.quote.id);
              const quoteRes = await fetchJsonLimited(
                `https://cdn.syndication.twimg.com/tweet-result?id=${tweet.quote.id}&lang=en&token=${encodeURIComponent(quoteToken)}`,
                fetchImpl,
                Math.min(timeoutMs, 2_000)
              );
              if (
                quoteRes.ok &&
                quoteRes.data?.id_str === tweet.quote.id &&
                Boolean(
                  quoteRes.data.note_tweet ||
                    quoteRes.data.truncated ||
                    quoteRes.data.is_note_tweet
                )
              ) {
                tweet.quote.truncated = true;
              }
            } catch {
              // Best-effort check; keep parent tweet if lookup fails.
            }
          }
          return { status: "ok", provider: "syndication", tweet };
        }
      }
    } else if (synRes.status === 404) {
      sawNotFound = true;
    } else {
      sawHardError = true;
    }
  } catch {
    sawHardError = true;
  }

  if (sawNotFound && !sawHardError) {
    return { status: "not_found", provider: "none", tweet: null };
  }

  return { status: "error", provider: "none", tweet: null };
}
