import { extname } from 'node:path';

interface FileKind {
  mimeType: string;
  extensions: string[];
  matches: (content: Buffer) => boolean;
}

const startsWith =
  (...bytes: number[]) =>
  (content: Buffer) =>
    content.subarray(0, bytes.length).equals(Buffer.from(bytes));

const FILE_KINDS: FileKind[] = [
  {
    mimeType: 'application/pdf',
    extensions: ['.pdf'],
    matches: startsWith(0x25, 0x50, 0x44, 0x46, 0x2d),
  },
  {
    mimeType: 'image/jpeg',
    extensions: ['.jpg', '.jpeg'],
    matches: startsWith(0xff, 0xd8, 0xff),
  },
  {
    mimeType: 'image/png',
    extensions: ['.png'],
    matches: startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
  },
  {
    mimeType: 'image/webp',
    extensions: ['.webp'],
    matches: (content) =>
      content.toString('latin1', 0, 4) === 'RIFF' && content.toString('latin1', 8, 12) === 'WEBP',
  },
];

/** What the content says, not what the browser claims. Null when it is not admitted. */
export function detectMimeType(fileName: string, content: Buffer): string | null {
  const extension = extname(fileName).toLowerCase();
  const kind = FILE_KINDS.find(({ matches }) => matches(content));
  return kind?.extensions.includes(extension) ? kind.mimeType : null;
}
