import test from 'node:test';
import assert from 'node:assert/strict';
import { detectFormat } from '../lib/files.js';

test('file type comes from content', () => {
  assert.equal(detectFormat(Buffer.from('%PDF-1.7')), 'pdf');
  assert.equal(detectFormat(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'jpg');
  assert.equal(detectFormat(Buffer.from('<script>')), undefined);
});
