import type { ReactNode } from "react";

/** WhatsApp-style formatting: *bold*, _italic_, ~strike~ and line breaks. Nothing else is interpreted. */
export function WaText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, index) => (
        <span key={index}>
          {inline(line, index)}
          {index < lines.length - 1 && <br />}
        </span>
      ))}
    </>
  );
}

function inline(line: string, key: number): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let n = 0;
  while ((match = pattern.exec(line))) {
    const token = match[0];
    const before = line[match.index - 1];
    const after = line[match.index + token.length];
    // Only treat markers as formatting at word edges, like WhatsApp does.
    if ((before && /[\p{L}\p{N}]/u.test(before)) || (after && /[\p{L}\p{N}]/u.test(after))) continue;
    if (match.index > last) out.push(line.slice(last, match.index));
    const inner = token.slice(1, -1);
    const k = `${key}-${n++}`;
    if (token[0] === "*") out.push(<strong key={k}>{inner}</strong>);
    else if (token[0] === "_") out.push(<em key={k}>{inner}</em>);
    else out.push(<s key={k}>{inner}</s>);
    last = match.index + token.length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}
