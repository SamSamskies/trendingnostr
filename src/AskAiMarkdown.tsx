import { Children, isValidElement, type ReactNode } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  isChartFenceClassName,
  resolveChartState,
} from "./ask-ai-chart";
import {
  AskAiChart,
  AskAiChartPending,
  AskAiChartUnavailable,
} from "./AskAiChart";
import { isSafeHttpUrl } from "./identity";

function hrefIfSafe(href: string | undefined): string | undefined {
  if (!href || !isSafeHttpUrl(href)) return undefined;
  return href;
}

function extractChartCode(children: ReactNode): string | null {
  for (const child of Children.toArray(children)) {
    if (!isValidElement<{ className?: string; children?: ReactNode }>(child)) {
      continue;
    }
    if (!isChartFenceClassName(child.props.className)) continue;
    const raw = child.props.children;
    if (typeof raw === "string") return raw;
    if (Array.isArray(raw)) {
      return raw.map((part) => (typeof part === "string" ? part : "")).join("");
    }
    return "";
  }
  return null;
}

export function AskAiMarkdown({
  children,
  pending = false,
}: {
  children: string;
  pending?: boolean;
}) {
  return (
    <div className="ask-ai-md">
      <Markdown
        remarkPlugins={[[remarkGfm, { singleTilde: false }]]}
        urlTransform={(value) => (isSafeHttpUrl(value) ? value : "")}
        components={{
          a({ href, children }) {
            const safe = hrefIfSafe(href);
            if (!safe) return <>{children}</>;
            return (
              <a href={safe} target="_blank" rel="noreferrer">
                {children}
              </a>
            );
          },
          pre({ children }) {
            const chartSource = extractChartCode(children);
            if (chartSource !== null) {
              const state = resolveChartState(chartSource, pending);
              if (state.kind === "chart") return <AskAiChart spec={state.spec} />;
              if (state.kind === "pending") return <AskAiChartPending />;
              return <AskAiChartUnavailable />;
            }
            return <pre>{children}</pre>;
          },
          img() {
            return null;
          },
        }}
      >
        {children}
      </Markdown>
    </div>
  );
}
