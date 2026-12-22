import { memo } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";

export const RichText = memo(function RichText({ text }: { text: string }) {
  return (
    <div className="markdown">
      <Markdown
        skipHtml
        remarkPlugins={[gfm]}
        components={{
          img: ({ alt }) => <>{alt}</>,
          a: ({ href, children }) =>
            href && /^https?:\/\//i.test(href) ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ) : (
              <>{children}</>
            ),
          table: ({ children }) => (
            <div className="table-scroll">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {text}
      </Markdown>
    </div>
  );
});
