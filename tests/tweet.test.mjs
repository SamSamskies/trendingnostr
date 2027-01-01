import assert from "node:assert/strict";
import test from "node:test";
import handler, { createTweetHandler } from "../api/tweet.js";
import {
  fetchTweet,
  getSyndicationToken,
  isValidTweetId,
  normalizeFxTwitter,
  normalizeSyndicationTweet,
} from "../lib/tweet.js";
import { parseTweetUrl } from "../src/media.ts";

function createMockRes() {
  const headers = new Map();
  let statusCode = 200;
  let body;
  return {
    setHeader(name, value) {
      headers.set(name.toLowerCase(), value);
    },
    getHeader(name) {
      return headers.get(name.toLowerCase());
    },
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
    end() {
      return this;
    },
    get result() {
      return { statusCode, body, headers };
    },
  };
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("parseTweetUrl accepts supported X/Twitter hosts and status URL variants", () => {
  assert.deepEqual(
    parseTweetUrl("https://x.com/JasonPLowery/status/2138792093887901753"),
    {
      id: "2138792093887901753",
      handle: "JasonPLowery",
      url: "https://x.com/JasonPLowery/status/2138792093887901753",
    }
  );
  assert.deepEqual(
    parseTweetUrl(
      "https://mobile.twitter.com/jack/statuses/20?s=20&t=abc)."
    ),
    {
      id: "20",
      handle: "jack",
      url: "https://x.com/jack/status/20",
    }
  );
  assert.deepEqual(
    parseTweetUrl("https://www.fxtwitter.com/user_1/status/123456/photo/1"),
    {
      id: "123456",
      handle: "user_1",
      url: "https://x.com/user_1/status/123456",
    }
  );
  assert.deepEqual(
    parseTweetUrl("https://vxtwitter.com/user_1/status/123456/video/2"),
    {
      id: "123456",
      handle: "user_1",
      url: "https://x.com/user_1/status/123456",
    }
  );
  assert.deepEqual(parseTweetUrl("https://fixupx.com/i/status/987654321"), {
    id: "987654321",
    handle: null,
    url: "https://x.com/i/status/987654321",
  });
  assert.deepEqual(
    parseTweetUrl("https://fixvx.com/i/web/status/987654321"),
    {
      id: "987654321",
      handle: null,
      url: "https://x.com/i/status/987654321",
    }
  );
});

test("parseTweetUrl rejects non-status paths and non-X domains", () => {
  for (const invalid of [
    "https://x.com/JasonPLowery",
    "https://x.com/search?q=bitcoin",
    "https://x.com/home",
    "https://x.com/jack/status/notanumber",
    "https://x.com/jack/status/20/analytics",
    "https://x.com/jack/status/20/photo/abc",
    "https://notx.com/jack/status/20",
    "ftp://x.com/jack/status/20",
  ]) {
    assert.equal(parseTweetUrl(invalid), null, `expected null for ${invalid}`);
  }
});

test("isValidTweetId and getSyndicationToken validate and compute tokens", () => {
  assert.equal(isValidTweetId("2138792093887901753"), true);
  assert.equal(isValidTweetId("1"), true);
  assert.equal(isValidTweetId(""), false);
  assert.equal(isValidTweetId("abc"), false);
  assert.equal(isValidTweetId("123/456"), false);
  assert.equal(isValidTweetId("1".repeat(26)), false);

  const token = getSyndicationToken("1683920951807971329");
  assert.equal(typeof token, "string");
  assert.ok(token.length > 0);
  assert.equal(/[0.]/.test(token), false);
});

test("normalizeFxTwitter handles nested quotes, media, articles, and unsafe URLs", () => {
  const normalized = normalizeFxTwitter({
    code: 200,
    tweet: {
      id: "2138792093887901753",
      url: "https://twitter.com/JasonPLowery/status/2138792093887901753",
      text: "Proof-of-work defense.",
      created_timestamp: 1798761540.9,
      author: {
        name: "Jason Lowery",
        screen_name: "JasonPLowery",
        avatar_url: "https://pbs.twimg.com/profile_images/jason.jpg",
      },
      media: {
        all: [
          {
            type: "photo",
            url: "https://pbs.twimg.com/media/photo1.jpg",
            altText: "Diagram",
            width: 1200,
            height: 675,
          },
          {
            type: "video",
            url: "https://video.twimg.com/clip.mp4",
            thumbnail_url: "https://pbs.twimg.com/ext_tw_video_thumb/thumb.jpg",
            width: 1280,
            height: 720,
          },
          {
            type: "gif",
            thumbnail_url: "https://pbs.twimg.com/tweet_video_thumb/gif.jpg",
          },
          {
            type: "photo",
            url: "javascript:alert(1)",
          },
        ],
      },
      quote: {
        id: "2138700000000000000",
        text: "Trapman labyrinth defense",
        created_timestamp: 1798750000,
        author: {
          name: "Nox",
          screen_name: "banxing_Nox",
          avatar_url: "data:image/svg+xml,<svg/>",
        },
        media: {
          photos: [
            {
              type: "photo",
              url: "https://pbs.twimg.com/media/graph.jpg",
              width: 800,
              height: 450,
            },
          ],
        },
        quote: {
          id: "2138600000000000000",
          text: "Should not nest recursively",
        },
      },
    },
  });

  assert.equal(normalized.id, "2138792093887901753");
  assert.equal(
    normalized.url,
    "https://x.com/JasonPLowery/status/2138792093887901753"
  );
  assert.equal(normalized.createdAt, 1798761540);
  assert.equal(normalized.media.length, 3);
  assert.equal(normalized.media[0].type, "photo");
  assert.equal(normalized.media[0].alt, "Diagram");
  assert.equal(normalized.media[1].type, "video");
  assert.equal(
    normalized.media[1].url,
    "https://pbs.twimg.com/ext_tw_video_thumb/thumb.jpg"
  );
  assert.equal(normalized.media[2].type, "gif");
  assert.equal(normalized.truncated, false);

  assert.ok(normalized.quote);
  assert.equal(normalized.quote.authorAvatar, null);
  assert.equal(normalized.quote.media.length, 1);
  assert.equal(normalized.quote.truncated, false);
  assert.equal("quote" in normalized.quote, false);

  const articleTweet = normalizeFxTwitter({
    code: 200,
    tweet: {
      id: "2000000000000000011",
      text: "https://x.com/i/article/2000000000000000012",
      author: {
        name: "Author",
        screen_name: "author_handle",
      },
      article: {
        title: "Deep Dive",
        preview_text: "Opening paragraph preview.",
        cover_media: {
          media_info: {
            original_img_url: "https://pbs.twimg.com/media/cover.jpg",
          },
        },
      },
    },
  });

  assert.equal(articleTweet.text, "");
  assert.deepEqual(articleTweet.article, {
    title: "Deep Dive",
    previewText: "Opening paragraph preview.",
    coverImage: "https://pbs.twimg.com/media/cover.jpg",
  });
});

test("normalizeSyndicationTweet slices Unicode range, decodes entities, and strips media/quote URLs", () => {
  const tweet = normalizeSyndicationTweet({
    __typename: "Tweet",
    id_str: "1523695856074969088",
    text: "🔥 A &amp; B https://t.co/link https://t.co/media https://t.co/quote trailing",
    // Unicode code point indices (emoji counts as 1 code point, not 2 UTF-16 units)
    display_text_range: [0, 68],
    created_at: "2026-12-31T18:19:00.000Z",
    user: {
      name: "Alice &amp; Bob",
      screen_name: "alice",
      profile_image_url_https: "https://pbs.twimg.com/profile_images/alice.jpg",
    },
    mediaDetails: [
      {
        type: "photo",
        url: "https://t.co/media",
        media_url_https: "https://pbs.twimg.com/media/pic.jpg",
        ext_alt_text: "Nice photo",
        original_info: { width: 1000, height: 500 },
      },
    ],
    entities: {
      urls: [
        {
          url: "https://t.co/link",
          display_url: "example.com/post",
          expanded_url: "https://example.com/post",
        },
        {
          url: "https://t.co/quote",
          display_url: "x.com/bob/status/999",
          expanded_url: "https://x.com/bob/status/999",
        },
      ],
    },
    quoted_tweet: {
      id_str: "999",
      text: "Quoted &lt;text&gt;",
      created_at: "2026-12-30T10:00:00.000Z",
      user: {
        name: "Bob",
        screen_name: "bob",
      },
    },
  });

  assert.equal(tweet.authorName, "Alice & Bob");
  assert.equal(tweet.text, "🔥 A & B example.com/post");
  assert.equal(tweet.media.length, 1);
  assert.equal(tweet.media[0].alt, "Nice photo");
  assert.equal(tweet.truncated, false);
  assert.ok(tweet.quote);
  assert.equal(tweet.quote.text, "Quoted <text>");
  assert.equal(tweet.quote.truncated, false);
  assert.equal("quote" in tweet.quote, false);

  const truncatedTweet = normalizeSyndicationTweet({
    __typename: "Tweet",
    id_str: "1523695856074969099",
    text: "Long post truncated around 280 chars",
    note_tweet: { id: "Tm90ZVR3ZWV0UmVzdWx0czoxMjM=" },
    user: { name: "Alice", screen_name: "alice" },
    quoted_tweet: {
      id_str: "998",
      text: "Long quoted post truncated",
      note_tweet: { id: "Tm90ZVR3ZWV0UmVzdWx0czo0NTY=" },
      user: { name: "Bob", screen_name: "bob" },
    },
  });
  assert.equal(truncatedTweet.truncated, true);
  assert.equal(truncatedTweet.quote.truncated, true);

  assert.equal(
    normalizeSyndicationTweet({ __typename: "TweetTombstone" }),
    null
  );
});

test("fetchTweet handles fxtwitter hit, fallback, not_found, and error", async () => {
  // Primary hit
  const hitCalls = [];
  const hit = await fetchTweet("12345", {
    fetchImpl: async (url) => {
      hitCalls.push(url);
      return jsonResponse({
        code: 200,
        tweet: {
          id: "12345",
          text: "Hello from fx",
          author: { name: "Test", screen_name: "test" },
        },
      });
    },
  });
  assert.equal(hit.status, "ok");
  assert.equal(hit.provider, "fxtwitter");
  assert.equal(hitCalls.length, 1);

  // FxTwitter 500 -> Syndication fallback hit
  const fallback = await fetchTweet("12345", {
    fetchImpl: async (url) => {
      if (url.includes("fxtwitter")) return jsonResponse({}, 500);
      return jsonResponse({
        __typename: "Tweet",
        id_str: "12345",
        text: "Hello from syndication",
        user: { name: "Test", screen_name: "test" },
      });
    },
  });
  assert.equal(fallback.status, "ok");
  assert.equal(fallback.provider, "syndication");
  assert.equal(fallback.tweet.text, "Hello from syndication");

  // FxTwitter 500 -> Syndication fallback hit with nested quoted_tweet omitting note_tweet
  const quoteCheckCalls = [];
  const quotedTruncated = await fetchTweet("12345", {
    fetchImpl: async (url) => {
      quoteCheckCalls.push(url);
      if (url.includes("fxtwitter")) return jsonResponse({}, 500);
      if (url.includes("id=998")) {
        return jsonResponse({
          __typename: "Tweet",
          id_str: "998",
          text: "Long quoted post truncated",
          note_tweet: { id: "Tm90ZVR3ZWV0UmVzdWx0czo5OTg=" },
          user: { name: "Bob", screen_name: "bob" },
        });
      }
      return jsonResponse({
        __typename: "Tweet",
        id_str: "12345",
        text: "Commenting on a long quote",
        user: { name: "Test", screen_name: "test" },
        quoted_tweet: {
          id_str: "998",
          text: "Long quoted post truncated",
          user: { name: "Bob", screen_name: "bob" },
        },
      });
    },
  });
  assert.equal(quotedTruncated.status, "ok");
  assert.equal(quotedTruncated.provider, "syndication");
  assert.equal(quotedTruncated.tweet.quote.truncated, true);
  assert.ok(quoteCheckCalls.some((url) => url.includes("tweet-result?id=998")));

  // Short/complete quoted tweet remains truncated: false when follow-up has no note_tweet
  const quotedComplete = await fetchTweet("12345", {
    fetchImpl: async (url) => {
      if (url.includes("fxtwitter")) return jsonResponse({}, 500);
      if (url.includes("id=997")) {
        return jsonResponse({
          __typename: "Tweet",
          id_str: "997",
          text: "Short complete quote",
          user: { name: "Bob", screen_name: "bob" },
        });
      }
      return jsonResponse({
        __typename: "Tweet",
        id_str: "12345",
        text: "Commenting on a short quote",
        user: { name: "Test", screen_name: "test" },
        quoted_tweet: {
          id_str: "997",
          text: "Short complete quote",
          user: { name: "Bob", screen_name: "bob" },
        },
      });
    },
  });
  assert.equal(quotedComplete.status, "ok");
  assert.equal(quotedComplete.tweet.quote.truncated, false);

  // Failing follow-up quote lookup does not fail parent tweet
  const quotedLookupFails = await fetchTweet("12345", {
    fetchImpl: async (url) => {
      if (url.includes("fxtwitter")) return jsonResponse({}, 500);
      if (url.includes("id=996")) return jsonResponse({}, 500);
      return jsonResponse({
        __typename: "Tweet",
        id_str: "12345",
        text: "Parent still succeeds",
        user: { name: "Test", screen_name: "test" },
        quoted_tweet: {
          id_str: "996",
          text: "Quote text",
          user: { name: "Bob", screen_name: "bob" },
        },
      });
    },
  });
  assert.equal(quotedLookupFails.status, "ok");
  assert.equal(quotedLookupFails.provider, "syndication");
  assert.equal(quotedLookupFails.tweet.text, "Parent still succeeds");
  assert.equal(quotedLookupFails.tweet.quote.truncated, false);

  // Both 404 / tombstone -> not_found
  const notFound = await fetchTweet("12345", {
    fetchImpl: async (url) => {
      if (url.includes("fxtwitter")) return jsonResponse({}, 404);
      return jsonResponse({ __typename: "TweetTombstone" });
    },
  });
  assert.equal(notFound.status, "not_found");
  assert.equal(notFound.provider, "none");

  // Both 500 -> error
  const errored = await fetchTweet("12345", {
    fetchImpl: async () => jsonResponse({}, 500),
  });
  assert.equal(errored.status, "error");
  assert.equal(errored.provider, "none");
});

test("api/tweet handler rejects wrong method, forbidden origin, and invalid id", async () => {
  const postRes = createMockRes();
  await handler({ method: "POST", headers: {}, query: { id: "12345" } }, postRes);
  assert.equal(postRes.result.statusCode, 405);
  assert.deepEqual(postRes.result.body, { error: "method_not_allowed" });

  const originRes = createMockRes();
  await handler(
    {
      method: "GET",
      headers: { origin: "https://evil.example", host: "trendingnostr.com" },
      query: { id: "12345" },
    },
    originRes
  );
  assert.equal(originRes.result.statusCode, 403);
  assert.deepEqual(originRes.result.body, { error: "forbidden_origin" });

  const badIdRes = createMockRes();
  await handler({ method: "GET", headers: {}, query: { id: "abc" } }, badIdRes);
  assert.equal(badIdRes.result.statusCode, 400);
  assert.deepEqual(badIdRes.result.body, { error: "invalid_tweet_id" });

  const missingIdRes = createMockRes();
  await handler({ method: "GET", headers: {}, url: "/api/tweet" }, missingIdRes);
  assert.equal(missingIdRes.result.statusCode, 400);
  assert.deepEqual(missingIdRes.result.body, { error: "invalid_tweet_id" });
});

test("createTweetHandler uses shorter CDN cache for truncated syndication tweets", async () => {
  const fullHandler = createTweetHandler({
    fetchTweetImpl: async () => ({
      status: "ok",
      provider: "fxtwitter",
      tweet: {
        id: "12345",
        url: "https://x.com/test/status/12345",
        authorName: "Test",
        authorHandle: "test",
        authorAvatar: null,
        text: "Full post",
        createdAt: null,
        media: [],
        article: null,
        truncated: false,
        quote: null,
      },
    }),
  });
  const fullRes = createMockRes();
  await fullHandler({ method: "GET", headers: {}, query: { id: "12345" } }, fullRes);
  assert.equal(fullRes.result.statusCode, 200);
  assert.equal(
    fullRes.result.headers.get("cache-control"),
    "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400"
  );

  const truncatedHandler = createTweetHandler({
    fetchTweetImpl: async () => ({
      status: "ok",
      provider: "syndication",
      tweet: {
        id: "12345",
        url: "https://x.com/test/status/12345",
        authorName: "Test",
        authorHandle: "test",
        authorAvatar: null,
        text: "Truncated post",
        createdAt: null,
        media: [],
        article: null,
        truncated: true,
        quote: null,
      },
    }),
  });
  const truncatedRes = createMockRes();
  await truncatedHandler(
    { method: "GET", headers: {}, query: { id: "12345" } },
    truncatedRes
  );
  assert.equal(truncatedRes.result.statusCode, 200);
  assert.equal(
    truncatedRes.result.headers.get("cache-control"),
    "public, max-age=60, s-maxage=120"
  );

  const syndicationUntruncatedHandler = createTweetHandler({
    fetchTweetImpl: async () => ({
      status: "ok",
      provider: "syndication",
      tweet: {
        id: "12345",
        url: "https://x.com/test/status/12345",
        authorName: "Test",
        authorHandle: "test",
        authorAvatar: null,
        text: "Fallback post without note_tweet",
        createdAt: null,
        media: [],
        article: null,
        truncated: false,
        quote: null,
      },
    }),
  });
  const syndicationRes = createMockRes();
  await syndicationUntruncatedHandler(
    { method: "GET", headers: {}, query: { id: "12345" } },
    syndicationRes
  );
  assert.equal(syndicationRes.result.statusCode, 200);
  assert.equal(
    syndicationRes.result.headers.get("cache-control"),
    "public, max-age=60, s-maxage=120"
  );
});
