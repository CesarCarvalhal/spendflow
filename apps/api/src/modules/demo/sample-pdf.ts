/** A one-page PDF with a few lines of text, so the demo needs no files in the repository. */
export function createSamplePdf(lines: string[]): Buffer {
  const text = lines
    .map((line) => line.replaceAll(/[\\()]/g, '\\$&').replaceAll('€', '\\200'))
    .map((line, index) => `${index === 0 ? '/F1 20 Tf' : '/F1 12 Tf'} (${line}) Tj 0 -28 Td`)
    .join('\n');
  const content = `BT\n60 760 Td\n${text}\nET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];

  let file = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = file.length;
    file += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  const size = objects.length + 1;
  const table = `xref\n0 ${size}\n0000000000 65535 f \n${offsets.join('')}`;
  const trailer = `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${file.length}\n%%EOF\n`;
  // One byte per character, so the offsets above are right with accents too.
  return Buffer.from(file + table + trailer, 'latin1');
}
