import type { ReactNode } from 'react';

// A deliberately small Markdown subset. No raw HTML, images, embedded players or remote requests.
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index} className="rounded bg-muted px-1 py-0.5 text-sm">{part.slice(1, -1)}</code>;
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (link) return <a key={index} href={link[2]} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{link[1]}</a>;
    return part;
  });
}
export default function CourseMarkdown({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    if (line.startsWith('```')) {
      const code: string[] = [];
      while (++i < lines.length && !lines[i].startsWith('```')) code.push(lines[i]);
      blocks.push(<pre key={i} className="overflow-x-auto rounded-lg bg-muted p-4 text-sm"><code>{code.join('\n')}</code></pre>);
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      blocks.push(<div role="heading" aria-level={Number(heading[1].length)} key={i} className="text-lg font-medium pt-3">{inline(heading[2])}</div>);
      continue;
    }
    if (/^\s*([-*+]\s+|\d+\.\s+)/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: ReactNode[] = [];
      const pattern = ordered ? /^\s*\d+\.\s+(.+)$/ : /^\s*[-*+]\s+(.+)$/;
      while (i < lines.length) {
        const item = lines[i].match(pattern);
        if (!item) { i--; break; }
        items.push(<li key={i}>{inline(item[1])}</li>); i++;
      }
      blocks.push(ordered ? <ol key={i} className="list-decimal pl-6 space-y-1">{items}</ol> : <ul key={i} className="list-disc pl-6 space-y-1">{items}</ul>);
      continue;
    }
    if (line.startsWith('> ')) {
      blocks.push(<blockquote key={i} className="border-l-2 border-primary/40 pl-4 text-muted-foreground">{inline(line.slice(2))}</blockquote>);
      continue;
    }
    const paragraph = [line];
    while (i + 1 < lines.length && lines[i + 1].trim() && !/^(#|```|>|[-*+]\s|\d+\.\s)/.test(lines[i + 1])) paragraph.push(lines[++i]);
    blocks.push(<p key={i} className="whitespace-pre-wrap">{inline(paragraph.join('\n'))}</p>);
  }
  return <article className="space-y-4 break-words text-sm leading-8">{blocks}</article>;
}
