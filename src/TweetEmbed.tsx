import { useEffect, useState } from "react";
import { Avatar } from "./Avatar";
import type { TweetRef } from "./media";
import { formatCreateAtDate } from "./nostr";

export type TweetMediaItem = {
  type: "photo" | "video" | "gif";
  url: string;
  alt: string | null;
  width: number | null;
  height: number | null;
};

export type TweetArticlePreview = {
  title: string;
  previewText: string | null;
  coverImage: string | null;
};

export type QuotedTweetData = {
  id: string;
  url: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string | null;
  text: string;
  createdAt: number | null;
  media: TweetMediaItem[];
  article: TweetArticlePreview | null;
  truncated: boolean;
};

export type TweetData = QuotedTweetData & {
  quote: QuotedTweetData | null;
};

type Status =
  | { kind: "loading" }
  | { kind: "ready"; data: TweetData }
  | { kind: "fallback" };

const tweetCache = new Map<string, Promise<TweetData | null>>();

function parseMedia(raw: unknown): TweetMediaItem[] {
  if (!Array.isArray(raw)) return [];
  const items: TweetMediaItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    if (typeof record.url !== "string" || !record.url) continue;
    const type =
      record.type === "video" || record.type === "gif" ? record.type : "photo";
    items.push({
      type,
      url: record.url,
      alt: typeof record.alt === "string" ? record.alt : null,
      width: typeof record.width === "number" ? record.width : null,
      height: typeof record.height === "number" ? record.height : null,
    });
    if (items.length >= 4) break;
  }
  return items;
}

function parseArticle(raw: unknown): TweetArticlePreview | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.title !== "string" || !record.title.trim()) return null;
  return {
    title: record.title,
    previewText:
      typeof record.previewText === "string" ? record.previewText : null,
    coverImage:
      typeof record.coverImage === "string" ? record.coverImage : null,
  };
}

function parseTweetNode(raw: unknown): QuotedTweetData | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.id !== "string" || !record.id) return null;
  if (typeof record.url !== "string" || !record.url) return null;
  if (typeof record.authorName !== "string" || !record.authorName) return null;

  return {
    id: record.id,
    url: record.url,
    authorName: record.authorName,
    authorHandle:
      typeof record.authorHandle === "string" ? record.authorHandle : "",
    authorAvatar:
      typeof record.authorAvatar === "string" ? record.authorAvatar : null,
    text: typeof record.text === "string" ? record.text : "",
    createdAt:
      typeof record.createdAt === "number" && Number.isFinite(record.createdAt)
        ? record.createdAt
        : null,
    media: parseMedia(record.media),
    article: parseArticle(record.article),
    truncated: Boolean(record.truncated),
  };
}

function parseTweetData(raw: unknown): TweetData | null {
  const base = parseTweetNode(raw);
  if (!base) return null;
  const record = raw as Record<string, unknown>;
  const quote = parseTweetNode(record.quote);
  if (!base.text && base.media.length === 0 && !base.article && !quote) {
    return null;
  }
  return { ...base, quote };
}

function loadTweet(id: string): Promise<TweetData | null> {
  const existing = tweetCache.get(id);
  if (existing) return existing;

  const pending = fetch(`/api/tweet?id=${encodeURIComponent(id)}`)
    .then(async (res) => {
      if (!res.ok) return null;
      const json = (await res.json()) as unknown;
      return parseTweetData(json);
    })
    .catch(() => null)
    .then((data) => {
      // Keep successful fetches; drop misses/errors so a later remount can retry.
      if (!data && tweetCache.get(id) === pending) {
        tweetCache.delete(id);
      }
      return data;
    });

  tweetCache.set(id, pending);
  return pending;
}

function XIcon() {
  return (
    <svg
      className="note-tweet-x-icon"
      width="13"
      height="13"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="currentColor"
        d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"
      />
    </svg>
  );
}

function ExternalIcon() {
  return (
    <svg
      className="note-link-preview-icon"
      width="12"
      height="12"
      viewBox="0 0 12 12"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="currentColor"
        d="M3.5 2.5h2v1h-2a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1v-2h1v2a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2Zm4.3 0H10v2.2L6.85 7.85l-.7-.7L8.6 3.5H7.8v-1Z"
      />
    </svg>
  );
}

function PlayBadge() {
  return (
    <span className="note-tweet-media-badge" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="16" height="16">
        <path fill="currentColor" d="M8 5.5v13l11-6.5z" />
      </svg>
    </span>
  );
}

function withEllipsis(text: string, truncated: boolean): string {
  if (!truncated || !text) return text;
  if (text.endsWith("…") || text.endsWith("...")) return text;
  return `${text}…`;
}

function TweetMediaContent({
  media,
  compact = false,
}: {
  media: TweetMediaItem[];
  compact?: boolean;
}) {
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const visible = (compact ? media.slice(0, 2) : media).filter(
    (item) => !failedUrls.includes(item.url)
  );

  if (visible.length === 0) return null;

  return (
    <span
      className={compact ? "note-tweet-media note-tweet-media-compact" : "note-tweet-media"}
      data-count={visible.length}
    >
      {visible.map((item, idx) => (
        <span key={`${item.url}-${idx}`} className="note-tweet-media-item">
          <img
            src={item.url}
            alt={item.alt ?? ""}
            width={item.width ?? undefined}
            height={item.height ?? undefined}
            style={
              visible.length === 1 && item.width && item.height
                ? { aspectRatio: `${item.width} / ${item.height}` }
                : undefined
            }
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => {
              setFailedUrls((prev) =>
                prev.includes(item.url) ? prev : [...prev, item.url]
              );
            }}
          />
          {item.type === "video" ? <PlayBadge /> : null}
          {item.type === "gif" ? (
            <span className="note-tweet-gif-badge" aria-hidden="true">
              GIF
            </span>
          ) : null}
        </span>
      ))}
    </span>
  );
}

function TweetArticleCard({ article }: { article: TweetArticlePreview }) {
  const [coverFailed, setCoverFailed] = useState(false);

  useEffect(() => {
    setCoverFailed(false);
  }, [article.coverImage]);

  return (
    <span className="note-tweet-article-inner">
      {article.coverImage && !coverFailed ? (
        <img
          className="note-tweet-article-cover"
          src={article.coverImage}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setCoverFailed(true)}
        />
      ) : null}
      <span className="note-tweet-article-body">
        <span className="note-tweet-article-title">{article.title}</span>
        {article.previewText ? (
          <span className="note-tweet-article-summary">
            {article.previewText}
          </span>
        ) : null}
      </span>
    </span>
  );
}

export function TweetEmbed({
  tweet,
  label,
  compact = false,
}: {
  tweet: TweetRef;
  label: string;
  compact?: boolean;
}) {
  const [status, setStatus] = useState<Status>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    setStatus({ kind: "loading" });

    loadTweet(tweet.id).then((data) => {
      if (cancelled) return;
      if (!data) setStatus({ kind: "fallback" });
      else setStatus({ kind: "ready", data });
    });

    return () => {
      cancelled = true;
    };
  }, [tweet.id]);

  if (status.kind === "fallback") {
    return (
      <a href={tweet.url} target="_blank" rel="noreferrer">
        {label}
      </a>
    );
  }

  if (status.kind === "loading") {
    return (
      <span
        className={`note-quote note-quote-loading note-tweet note-tweet-loading${compact ? " note-tweet-compact" : ""}`}
        aria-hidden="true"
      >
        <span className="note-quote-author">
          <span className="avatar avatar-empty" />
          <span className="note-quote-author-copy">
            <span className="note-link-preview-skeleton note-link-preview-skeleton-sm" />
            <span className="note-link-preview-skeleton note-link-preview-skeleton-md" />
          </span>
        </span>
        <span className="note-quote-skeleton-lines">
          <span className="note-link-preview-skeleton" />
          <span className="note-link-preview-skeleton note-link-preview-skeleton-md" />
        </span>
      </span>
    );
  }

  const { data } = status;
  const profileHref = data.authorHandle
    ? `https://x.com/${data.authorHandle}`
    : data.url;

  return (
    <article className={`note-quote note-tweet${compact ? " note-tweet-compact" : ""}`}>
      <div className="note-tweet-header">
        <div className="note-quote-author">
          <Avatar
            src={data.authorAvatar ?? undefined}
            pubkey={data.authorHandle || data.id}
          />
          <span className="note-quote-author-copy">
            <span className="note-tweet-author-line">
              <a
                className="note-quote-author-name"
                href={profileHref}
                target="_blank"
                rel="noreferrer"
              >
                {data.authorName}
              </a>
              {data.authorHandle ? (
                <span className="note-tweet-handle">@{data.authorHandle}</span>
              ) : null}
            </span>
            {data.createdAt !== null ? (
              <time dateTime={new Date(data.createdAt * 1000).toISOString()}>
                {formatCreateAtDate(data.createdAt)}
              </time>
            ) : null}
          </span>
        </div>
        <a
          className="note-tweet-source"
          href={data.url}
          target="_blank"
          rel="noreferrer"
          aria-label="View post on X"
          title="View post on X"
        >
          <XIcon />
          <ExternalIcon />
        </a>
      </div>

      {data.text ? (
        <p className="note-tweet-text">
          {withEllipsis(data.text, data.truncated)}
        </p>
      ) : null}

      {data.truncated ? (
        <a
          className="note-tweet-read-more"
          href={data.url}
          target="_blank"
          rel="noreferrer"
        >
          Read full post on X
        </a>
      ) : null}

      {data.article ? (
        <a
          className="note-tweet-article"
          href={data.url}
          target="_blank"
          rel="noreferrer"
        >
          <TweetArticleCard article={data.article} />
        </a>
      ) : null}

      {data.media.length > 0 ? (
        <a
          className="note-tweet-media-link"
          href={data.url}
          target="_blank"
          rel="noreferrer"
        >
          <TweetMediaContent media={data.media} compact={compact} />
        </a>
      ) : null}

      {data.quote ? (
        compact ? (
          <a
            className="note-tweet-nested-link"
            href={data.quote.url}
            target="_blank"
            rel="noreferrer"
          >
            Quoted{" "}
            {data.quote.authorHandle
              ? `@${data.quote.authorHandle}`
              : data.quote.authorName}
          </a>
        ) : (
          <a
            className="note-tweet-nested"
            href={data.quote.url}
            target="_blank"
            rel="noreferrer"
          >
            <span className="note-tweet-nested-author">
              <Avatar
                src={data.quote.authorAvatar ?? undefined}
                pubkey={data.quote.authorHandle || data.quote.id}
              />
              <span className="note-tweet-nested-name">
                {data.quote.authorName}
              </span>
              {data.quote.authorHandle ? (
                <span className="note-tweet-handle">
                  @{data.quote.authorHandle}
                </span>
              ) : null}
            </span>
            {data.quote.text ? (
              <span className="note-tweet-nested-text">
                {withEllipsis(data.quote.text, data.quote.truncated)}
              </span>
            ) : null}
            {data.quote.truncated ? (
              <span className="note-tweet-truncated-note">
                Read full post on X
              </span>
            ) : null}
            {data.quote.article ? (
              <span className="note-tweet-nested-article">
                {data.quote.article.title}
              </span>
            ) : null}
            {data.quote.media.length > 0 ? (
              <TweetMediaContent media={data.quote.media} compact />
            ) : null}
          </a>
        )
      ) : null}
    </article>
  );
}
