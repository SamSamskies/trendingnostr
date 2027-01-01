import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** Must match `--note-body-collapsed-max` in index.css. */
const COLLAPSED_MAX_HEIGHT_PX = 580;
/** Only collapse when content exceeds the cap by more than this (avoids "Show more" for a line or two). */
const COLLAPSED_OVERFLOW_SLACK_PX = 56;
/** Must match `.note-link-preview-wide .note-link-preview-thumb` max-height (20rem @ 16px). */
const LINK_PREVIEW_WIDE_THUMB_MAX_PX = 320;
/** Domain + clamped title/desc + padding under a wide OG thumb. */
const LINK_PREVIEW_WIDE_BODY_PX = 120;
/** Side-card floor while a preview has no pending wide image. */
const LINK_PREVIEW_SIDE_MIN_PX = 100;
/** Must match `.note-tweet-media[data-count="1"]` max-height (16rem @ 16px). */
const TWEET_SINGLE_MEDIA_MAX_PX = 256;
/** Must match `.note-tweet-media-compact[data-count="1"]` max-height (11rem @ 16px). */
const TWEET_COMPACT_MEDIA_MAX_PX = 176;
/** Must match `.note-tweet-article-cover` max-height (12rem @ 16px). */
const TWEET_ARTICLE_COVER_MAX_PX = 192;

/**
 * Landscape OG thumbs flip to stacked wide layout only after onLoad
 * (`note-link-preview-wide`). Detect that pending growth so overflow is
 * measured before the snap. Mirrors LinkPreview's wide heuristic and the
 * `min-width: 641px` media query in index.css.
 */
function linkPreviewPendingWideHeight(
  card: HTMLElement,
  rootWidth: number
): number | null {
  if (card.classList.contains("note-link-preview-wide")) return null;
  if (
    typeof matchMedia === "function" &&
    !matchMedia("(min-width: 641px)").matches
  ) {
    return null;
  }

  const thumb = card.querySelector<HTMLImageElement>(
    "img.note-link-preview-thumb"
  );
  if (!thumb) return null;

  const knownWide =
    thumb.complete &&
    thumb.naturalWidth > 0 &&
    thumb.naturalWidth >= 400 &&
    thumb.naturalWidth >= thumb.naturalHeight * 1.2;
  const stillLoading = !thumb.complete || thumb.naturalWidth === 0;
  if (!knownWide && !stillLoading) return null;

  const width = card.clientWidth || rootWidth;
  if (width <= 0) return null;
  const thumbH = Math.min(width / 1.91, LINK_PREVIEW_WIDE_THUMB_MAX_PX);
  return thumbH + LINK_PREVIEW_WIDE_BODY_PX;
}

/**
 * Lazy images/videos often have 0 height until loaded. Estimate a 9:16 box
 * (tall portrait / story) so overflow is detected before media loads and we
 * avoid expand-then-collapse. Prefer overestimating vs understating taller
 * media. Only add the deficit vs current layout height — scrollHeight may
 * already include a partial box while complete/metadata is still false.
 */
function unloadedMediaExtraHeight(root: HTMLElement): number {
  let extra = 0;
  const rootWidth = root.clientWidth;

  // Standalone images, plus lone MediaGrid images (natural aspect, no reserved
  // cell). Multi-item grids keep square aspect-ratio cells — skip those thumbs.
  for (const img of root.querySelectorAll<HTMLImageElement>(
    "img.note-image, .note-media-grid[data-count='1'] img.note-media-grid-thumb"
  )) {
    if (img.complete) continue;
    const width = img.clientWidth || rootWidth;
    if (width <= 0) continue;
    extra += Math.max(0, (width * 16) / 9 - img.clientHeight);
  }

  // Ready tweet cards: reserve space for lazy single photos and article covers
  // so late image loads do not snap a near-limit note closed.
  for (const img of root.querySelectorAll<HTMLImageElement>(
    ".note-tweet-media[data-count='1'] img"
  )) {
    if (img.complete) continue;
    const width =
      img.clientWidth ||
      img.closest<HTMLElement>(".note-tweet")?.clientWidth ||
      rootWidth;
    if (width <= 0) continue;
    const attrW = Number(img.getAttribute("width"));
    const attrH = Number(img.getAttribute("height"));
    const rawHeight =
      attrW > 0 && attrH > 0 ? width * (attrH / attrW) : width / 1.5;
    const cap = img.closest(".note-tweet-media-compact")
      ? TWEET_COMPACT_MEDIA_MAX_PX
      : TWEET_SINGLE_MEDIA_MAX_PX;
    extra += Math.max(0, Math.min(rawHeight, cap) - img.clientHeight);
  }

  for (const img of root.querySelectorAll<HTMLImageElement>(
    "img.note-tweet-article-cover"
  )) {
    if (img.complete) continue;
    const width =
      img.clientWidth ||
      img.closest<HTMLElement>(".note-tweet-article")?.clientWidth ||
      rootWidth;
    if (width <= 0) continue;
    extra += Math.max(
      0,
      Math.min(width / 1.91, TWEET_ARTICLE_COVER_MAX_PX) - img.clientHeight
    );
  }

  for (const video of root.querySelectorAll<HTMLVideoElement>(
    "video.note-video"
  )) {
    if (video.closest(".note-media-grid")) continue;
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) continue;
    const width = video.clientWidth || rootWidth;
    if (width <= 0) continue;
    extra += Math.max(0, (width * 16) / 9 - video.clientHeight);
  }

  // Link-preview / quote cards reserve space while loading so overflow is detected early.
  for (const card of root.querySelectorAll<HTMLElement>(
    ".note-link-preview, .note-quote-loading"
  )) {
    if (card.classList.contains("note-quote-loading")) {
      const floor = card.classList.contains("note-tweet-loading") ? 148 : 88;
      extra += Math.max(0, floor - card.clientHeight);
      continue;
    }

    const pendingWide = linkPreviewPendingWideHeight(card, rootWidth);
    const minHeight = pendingWide ?? LINK_PREVIEW_SIDE_MIN_PX;
    extra += Math.max(0, minHeight - card.clientHeight);
  }

  return extra;
}

function isClippedByOverflow(content: HTMLElement, target: HTMLElement): boolean {
  const contentRect = content.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  // Fully or partially below the visible max-height clip.
  return targetRect.bottom > contentRect.bottom + 1;
}

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function getFocusableElements(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.tabIndex >= 0
  );
}

/** Last tab stop in document order that precedes `content` (and is not inside it). */
function focusPreviousOutside(content: HTMLElement): void {
  const all = getFocusableElements(content.ownerDocument.body);
  let previous: HTMLElement | undefined;
  for (const el of all) {
    if (el === content || content.contains(el)) break;
    previous = el;
  }
  previous?.focus();
}

export function NoteBody({ children }: { children: ReactNode }) {
  const contentRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  // Measure before paint so long notes never flash at full height then snap closed.
  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    const measure = () => {
      const height = el.scrollHeight + unloadedMediaExtraHeight(el);
      setOverflows(
        height > COLLAPSED_MAX_HEIGHT_PX + COLLAPSED_OVERFLOW_SLACK_PX
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);

    // Lazy media may not resize the container until load/error; remeasure then.
    el.addEventListener("load", measure, true);
    el.addEventListener("error", measure, true);
    el.addEventListener("loadedmetadata", measure, true);

    return () => {
      observer.disconnect();
      el.removeEventListener("load", measure, true);
      el.removeEventListener("error", measure, true);
      el.removeEventListener("loadedmetadata", measure, true);
    };
  }, []);

  const collapsed = overflows && !expanded;

  // Overflow:hidden hides clipped links visually but leaves them in the tab order.
  // Tab into clipped content → "Show more". Shift+Tab from "Show more" → skip
  // clipped nodes so focus can reach the author link / note menu.
  useLayoutEffect(() => {
    if (!collapsed) return;
    const content = contentRef.current;
    if (!content) return;

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || !content.contains(target)) return;
      if (target === content || !isClippedByOverflow(content, target)) return;

      // Came from the toggle via Shift+Tab — do not bounce focus back onto it.
      if (event.relatedTarget === toggleRef.current) {
        const unclipped = getFocusableElements(content).filter(
          (el) => !isClippedByOverflow(content, el)
        );
        if (unclipped.length > 0) {
          unclipped[unclipped.length - 1].focus();
        } else {
          focusPreviousOutside(content);
        }
        return;
      }

      toggleRef.current?.focus();
    };

    content.addEventListener("focusin", onFocusIn);
    return () => content.removeEventListener("focusin", onFocusIn);
  }, [collapsed]);

  return (
    <div className={`note-body${collapsed ? " note-body-collapsed" : ""}`}>
      <div className="note-body-clip">
        <div ref={contentRef} className="note-body-content">
          {children}
        </div>
        {collapsed ? (
          <button
            type="button"
            className="note-body-fade"
            aria-label="Show more"
            tabIndex={-1}
            onClick={() => {
              setExpanded(true);
              // This overlay unmounts on expand; move focus to the toggle so
              // it does not fall back to document.body.
              toggleRef.current?.focus();
            }}
          />
        ) : null}
      </div>
      {overflows ? (
        <button
          ref={toggleRef}
          type="button"
          className="note-body-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      ) : null}
    </div>
  );
}
