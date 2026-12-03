import { isValidElement, type ReactNode } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { parseChartSpec } from "./ask-ai-chart";
import { AskAiChart, AskAiChartPending } from "./AskAiChart";
import { isSafeHttpUrl } from "./identity";

function hrefIfSafe(href: string | undefined): string | undefined {
  if (!href || !isSafeHttpUrl(href)) return undefined;
  return href;
}

function extractChartCode(children: ReactNode): string | null {
  if (!isValidElement<{ className?: string; children?: ReactNode }>(children)) {
    return null;
  }
  const className = children.props.className ?? "";
  if (!/\blanguage-chart\b/.test(className)) return null;
  const raw = children.props.children;
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) {
    return raw.map((part) => (typeof part === "string" ? part : "")).join("");
  }
  return "";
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
        remarkPlugins={[remarkGfm]}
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
              const spec = parseChartSpec(chartSource);
              if (spec) return <AskAiChart spec={spec} />;
              if (pending) return <AskAiChartPending />;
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
