import { detectMimeType } from './file-type.js';

const pdf = Buffer.from('%PDF-1.7 content');
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const webp = Buffer.from('RIFF\0\0\0\0WEBPVP8 ');

test('trusts the content, and the extension must agree', () => {
  expect(detectMimeType('invoice.PDF', pdf)).toBe('application/pdf');
  expect(detectMimeType('photo.png', png)).toBe('image/png');
  expect(detectMimeType('photo.webp', webp)).toBe('image/webp');
  expect(detectMimeType('photo.jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');

  expect(detectMimeType('invoice.pdf', Buffer.from('<script>'))).toBeNull();
  expect(detectMimeType('invoice.exe', pdf)).toBeNull();
  expect(detectMimeType('photo.pdf', png)).toBeNull();
  expect(detectMimeType('empty.pdf', Buffer.alloc(0))).toBeNull();
});
