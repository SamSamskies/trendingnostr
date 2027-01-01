/**
 * Tweet preview proxy for X/Twitter status links.
 * Fetches structured tweet data from FxTwitter with X syndication fallback.
 * JavaScript (not TypeScript): `vercel dev` crashes compiling `.ts` API routes.
 */

import { metric } from "@vercel/functions";
import { applyCors, originAllowed } from "../lib/http.js";
import { fetchTweet, isValidTweetId } from "../lib/tweet.js";

export function createTweetHandler({ fetchTweetImpl = fetchTweet } = {}) {
  return async function handler(req, res) {
    applyCors(res, req);

    if (req.method === "OPTIONS") {
      if (req.headers.origin && !originAllowed(req)) {
        res.status(403).end();
        return;
      }
      res.status(204).end();
      return;
    }

    if (req.method !== "GET") {
      res.status(405).json({ error: "method_not_allowed" });
      return;
    }

    // Same-origin GETs often omit Origin; only enforce when present.
    if (req.headers.origin && !originAllowed(req)) {
      res.status(403).json({ error: "forbidden_origin" });
      return;
    }

    const rawId =
      typeof req.query?.id === "string"
        ? req.query.id
        : new URL(req.url || "", "http://localhost").searchParams.get("id");
    const id = typeof rawId === "string" ? rawId.trim() : "";

    if (!isValidTweetId(id)) {
      res.status(400).json({ error: "invalid_tweet_id" });
      return;
    }

    const startedAt = performance.now();
    const result = await fetchTweetImpl(id);
    const outcome = result.status === "ok" ? "success" : result.status;
    const provider = result.provider;

    metric("tweet.fetch", 1, { outcome, provider });
    metric("tweet.fetch_duration_ms", Math.round(performance.now() - startedAt), {
      outcome,
      provider,
    });

    if (result.status === "ok" && result.tweet) {
      const shortCache =
        result.provider === "syndication" ||
        Boolean(result.tweet.truncated || result.tweet.quote?.truncated);
      res.setHeader(
        "Cache-Control",
        shortCache
          ? "public, max-age=60, s-maxage=120"
          : "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400"
      );
      res.status(200).json(result.tweet);
      return;
    }

    if (result.status === "not_found") {
      res.setHeader("Cache-Control", "public, s-maxage=300");
      res.status(404).json({ error: "not_found" });
      return;
    }

    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: "fetch_failed" });
  };
}

export default createTweetHandler();
