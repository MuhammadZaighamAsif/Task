import { Fragment } from "react";
import { formatAssistantText, parseInline } from "@/lib/ai/assistant";

function Inline({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((node, i) => {
        if (node.type === "bold") return <strong key={i} className="font-semibold">{node.text}</strong>;
        if (node.type === "code") {
          return (
            <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
              {node.text}
            </code>
          );
        }
        return <Fragment key={i}>{node.text}</Fragment>;
      })}
    </>
  );
}

/** Renders an assistant reply as plain text with paragraph and list formatting. Never uses HTML injection. */
export function MessageText({ text }: { text: string }) {
  const blocks = formatAssistantText(text);
  return (
    <div className="flex flex-col gap-3 text-sm leading-relaxed break-words text-foreground">
      {blocks.map((block, i) => {
        switch (block.type) {
          case "heading":
            return (
              <p key={i} className="font-semibold">
                <Inline text={block.text} />
              </p>
            );
          case "list": {
            const Tag = block.ordered ? "ol" : "ul";
            return (
              <Tag
                key={i}
                className={block.ordered ? "ml-5 flex list-decimal flex-col gap-1.5" : "ml-5 flex list-disc flex-col gap-1.5"}
              >
                {block.items.map((item, j) => (
                  <li key={j} className="pl-1">
                    <Inline text={item} />
                  </li>
                ))}
              </Tag>
            );
          }
          case "code":
            return (
              <pre key={i} className="overflow-x-auto rounded-lg border border-border bg-muted px-3 py-2 font-mono text-xs leading-relaxed">
                <code>{block.text}</code>
              </pre>
            );
          case "paragraph":
            return (
              <p key={i} className="whitespace-pre-line">
                <Inline text={block.text} />
              </p>
            );
        }
      })}
    </div>
  );
}
