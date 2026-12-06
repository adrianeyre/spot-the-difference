import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

// The root CHANGELOG.md, which the release workflow writes on every release, bundled when the
// site is built. Before the first release there is none, so it is looked up rather than imported.
const files = import.meta.glob<string>('../../CHANGELOG.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const changelog = Object.values(files)[0] ?? '';

// Rendered to React elements, never as raw HTML. Each release's heading is an h3 under the
// dialog's own h2 title, and its sections h4s; links open in a new tab and say so.
const components: Components = {
  h1: ({ node: _node, ...props }) => <h3 {...props} />,
  h2: ({ node: _node, ...props }) => <h3 {...props} />,
  h3: ({ node: _node, ...props }) => <h4 {...props} />,
  h4: ({ node: _node, ...props }) => <h5 {...props} />,
  h5: ({ node: _node, ...props }) => <h6 {...props} />,
  h6: ({ node: _node, ...props }) => <h6 {...props} />,
  a: ({ node: _node, children, ...props }) => (
    <a {...props} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  ),
  img: ({ alt }) => <span>{alt}</span>,
};

/** The changelog, shown in its dialog from the footer's version. */
export default function Changelog({ text = changelog }: { text?: string }) {
  if (text.trim() === '') {
    return (
      <p>
        No releases yet. Each release&apos;s new features and fixes will be listed here, newest
        first.
      </p>
    );
  }
  return (
    <Markdown remarkPlugins={[remarkGfm]} components={components}>
      {text}
    </Markdown>
  );
}
