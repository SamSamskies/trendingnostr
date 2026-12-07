import {
  Children,
  createContext,
  isValidElement,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import Markdown, { type Components, type Options } from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  isChartFenceClassName,
  parseChartSpec,
} from "./ask-ai-chart";
import {
  AskAiChart,
  AskAiChartPending,
  AskAiChartUnavailable,
} from "./AskAiChart";
import { isSafeHttpUrl } from "./identity";

const PendingContext = createContext(false);

const REMARK_PLUGINS: Options["remarkPlugins"] = [
  [remarkGfm, { singleTilde: false }],
];

function transformSafeUrl(value: string): string {
  return isSafeHttpUrl(value) ? value : "";
}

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

function AskAiChartBlock({ source }: { source: string }) {
  const pending = useContext(PendingContext);
  const spec = useMemo(() => parseChartSpec(source), [source]);
  if (spec) return <AskAiChart spec={spec} />;
  return pending ? <AskAiChartPending /> : <AskAiChartUnavailable />;
}

const MARKDOWN_COMPONENTS: Components = {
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
      return <AskAiChartBlock source={chartSource} />;
    }
    return <pre>{children}</pre>;
  },
  img() {
    return null;
  },
};

export function AskAiMarkdown({
  children,
  pending = false,
}: {
  children: string;
  pending?: boolean;
}) {
  return (
    <div className="ask-ai-md">
      <PendingContext.Provider value={pending}>
        <Markdown
          remarkPlugins={REMARK_PLUGINS}
          urlTransform={transformSafeUrl}
          components={MARKDOWN_COMPONENTS}
        >
          {children}
        </Markdown>
      </PendingContext.Provider>
    </div>
  );
}
