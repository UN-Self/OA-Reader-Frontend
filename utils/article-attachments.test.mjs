import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeArticleAttachments } from './article-attachments.ts';

test('normalizeArticleAttachments keeps standard name/url schema', () => {
  const attachments = normalizeArticleAttachments([
    {
      name: '通知.pdf',
      url: 'https://example.com/files/notice.pdf',
    },
  ]);

  assert.deepEqual(attachments, [
    {
      name: '通知.pdf',
      url: 'https://example.com/files/notice.pdf',
    },
  ]);
});

test('normalizeArticleAttachments falls back to generated names', () => {
  const attachments = normalizeArticleAttachments([
    {
      link: 'https://example.com/files/no-name.pdf',
    },
    {},
  ]);

  assert.deepEqual(attachments, [
    {
      name: 'https://example.com/files/no-name.pdf',
      url: 'https://example.com/files/no-name.pdf',
    },
    {
      name: '附件2',
      url: '',
    },
  ]);
});
