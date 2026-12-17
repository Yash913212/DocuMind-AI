import { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// Stable renderers preserve selection and horizontal table scroll as new tokens arrive.
const components = {
  table: ({ node: _node, ...props }) => (
    <div className="overflow-x-auto my-4">
      <table
        className="w-full text-left border-collapse"
        {...props}
      />
    </div>
  ),
  th: ({ node: _node, ...props }) => (
    <th
      className="border-b border-fog/30 p-2 font-ui-label text-brass bg-indigo/20"
      {...props}
    />
  ),
  td: ({ node: _node, ...props }) => (
    <td className="border-b border-fog/10 p-2" {...props} />
  ),
  a: ({ node: _node, ...props }) => (
    <a
      className="text-brass underline decoration-brass/30 underline-offset-2 hover:decoration-brass"
      {...props}
    />
  ),
  p: ({ node: _node, ...props }) => (
    <p
      className="mb-4 last:mb-0 leading-relaxed"
      {...props}
    />
  ),
  ul: ({ node: _node, ...props }) => (
    <ul
      className="list-disc pl-6 mb-4 space-y-1"
      {...props}
    />
  ),
  ol: ({ node: _node, ...props }) => (
    <ol
      className="list-decimal pl-6 mb-4 space-y-1"
      {...props}
    />
  ),
  h1: ({ node: _node, ...props }) => (
    <h1
      className="text-2xl font-hero text-brass mb-4 mt-6"
      {...props}
    />
  ),
  h2: ({ node: _node, ...props }) => (
    <h2
      className="text-xl font-hero text-brass mb-3 mt-5"
      {...props}
    />
  ),
  h3: ({ node: _node, ...props }) => (
    <h3
      className="text-lg font-hero text-parchment mb-2 mt-4"
      {...props}
    />
  ),
  pre: ({ node: _node, ...props }) => (
    <pre className="bg-ink/50 p-4 rounded-lg overflow-x-auto text-sm font-data-mono text-fog my-4 border border-fog/20" {...props} />
  ),
  code: ({ node: _node, ...props }) => (
    <code className="font-data-mono text-sm" {...props} />
  ),
};

const plugins = [remarkGfm];

export const MessageBody = memo(function MessageBody({ content }) {
  return <div className="markdown-body">
    <ReactMarkdown disallowedElements={["img"]} remarkPlugins={plugins} components={components}>
      {content}
    </ReactMarkdown>
  </div>;
});
