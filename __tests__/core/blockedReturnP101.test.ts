import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOCKED_REDIRECT_REGEX_FILTER,
  BLOCKED_RETURN_QUERY_MARKER,
  BLOCKED_RETURN_USE_REGEX_SUBSTITUTION,
  MAX_RETURN_URL_LENGTH,
  buildBlockedPageUrl,
  getBlockedPageBaseUrl,
  getReturnHostForDisplay,
  isOwnBlockedPageUrl,
  parseBlockedReturnUrl,
} from '../../src/core/blocking/blockedReturn.ts';

const EXT_ID = 'abcdefghijklmnopabcdefghijklmnop';
const OTHER_EXT_ID = 'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz';

test('P10.1 blockedReturn: constants and base URL helpers match spec', () => {
  assert.strictEqual(BLOCKED_RETURN_USE_REGEX_SUBSTITUTION, true);
  assert.strictEqual(MAX_RETURN_URL_LENGTH, 8192);
  assert.strictEqual(BLOCKED_RETURN_QUERY_MARKER, '?u=');
  assert.strictEqual(BLOCKED_REDIRECT_REGEX_FILTER, '^https?://.+$');
  assert.strictEqual(
    getBlockedPageBaseUrl(EXT_ID),
    `chrome-extension://${EXT_ID}/blocked.html`
  );
  assert.strictEqual(getBlockedPageBaseUrl(''), '/blocked.html');
  assert.strictEqual(getBlockedPageBaseUrl('bad/id'), '/blocked.html');
});

test('P10.1 blockedReturn: buildBlockedPageUrl and parseBlockedReturnUrl round-trip complex http/https URLs', () => {
  const urls = [
    'https://example.com',
    'https://example.com/path/to/page?a=1&b=2#section-3',
    'http://localhost:8080/search?q=hello%20world&lang=vi#top',
    'https://example.com/wiki/T%C3%A0i_li%E1%BB%87u?u=inner_value&x=9#m%E1%BB%A5c',
    'https://example.com/path?redirect=https://other.example/a?b=1&c=2#frag',
  ];

  for (const original of urls) {
    const blocked = buildBlockedPageUrl(EXT_ID, original);
    assert.ok(blocked.startsWith(`chrome-extension://${EXT_ID}/blocked.html?u=`));
    assert.strictEqual(blocked, `chrome-extension://${EXT_ID}/blocked.html?u=${original}`);
    assert.strictEqual(parseBlockedReturnUrl(blocked, EXT_ID), new URL(original).href);
  }
});

test('P10.1 blockedReturn: double ?u= preserves everything after the FIRST ?u=', () => {
  const target = 'https://example.com/page?u=https://nested.example/?k=v&z=1#h';
  const blocked = `chrome-extension://${EXT_ID}/blocked.html?u=${target}`;
  assert.strictEqual(parseBlockedReturnUrl(blocked, EXT_ID), new URL(target).href);
});

test('P10.1 blockedReturn: Unicode path/query normalizes safely via URL parser', () => {
  const raw = 'https://example.com/tài-liệu?q=tập trung#phần-1';
  const blocked = buildBlockedPageUrl(EXT_ID, raw);
  assert.strictEqual(parseBlockedReturnUrl(blocked, EXT_ID), new URL(raw).href);
});

test('P10.1 blockedReturn: rejects non-http/https schemes, nested blocked.html, and wrong extension ID', () => {
  const forbiddenTargets = [
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'file:///etc/passwd',
    'chrome://settings',
    'chrome://extensions',
    `chrome-extension://${EXT_ID}/popup.html`,
    `chrome-extension://${EXT_ID}/blocked.html?u=https://example.com`,
    'blob:https://example.com/1234',
    'about:blank',
    'mailto:user@example.com',
    '',
    '   https://example.com',
    'https://example.com   ',
    'https://example.com/\nfoo',
    'https://example.com/\u0000bar',
    'not-a-url',
  ];

  for (const target of forbiddenTargets) {
    assert.strictEqual(
      buildBlockedPageUrl(EXT_ID, target),
      `chrome-extension://${EXT_ID}/blocked.html`,
      `buildBlockedPageUrl should omit ?u= for ${JSON.stringify(target)}`
    );
    const crafted = `chrome-extension://${EXT_ID}/blocked.html?u=${target}`;
    assert.strictEqual(
      parseBlockedReturnUrl(crafted, EXT_ID),
      null,
      `parseBlockedReturnUrl should reject ${JSON.stringify(target)}`
    );
  }

  const validBlocked = buildBlockedPageUrl(EXT_ID, 'https://example.com/ok');
  assert.strictEqual(parseBlockedReturnUrl(validBlocked, OTHER_EXT_ID), null);
  assert.strictEqual(isOwnBlockedPageUrl(validBlocked, EXT_ID), true);
  assert.strictEqual(isOwnBlockedPageUrl(validBlocked, OTHER_EXT_ID), false);
  assert.strictEqual(isOwnBlockedPageUrl(`chrome-extension://${EXT_ID}/blocked.html`, EXT_ID), true);
  assert.strictEqual(isOwnBlockedPageUrl(`chrome-extension://${EXT_ID}/blocked.html#x`, EXT_ID), true);
  assert.strictEqual(isOwnBlockedPageUrl(`chrome-extension://${EXT_ID}/blocked.html-evil`, EXT_ID), false);
});

test('P10.1 blockedReturn: rejects URLs longer than MAX_RETURN_URL_LENGTH (8192)', () => {
  const base = 'https://example.com/';
  const exact = base + 'a'.repeat(MAX_RETURN_URL_LENGTH - base.length);
  const tooLong = exact + 'a';

  assert.strictEqual(exact.length, MAX_RETURN_URL_LENGTH);
  assert.strictEqual(
    buildBlockedPageUrl(EXT_ID, exact),
    `chrome-extension://${EXT_ID}/blocked.html?u=${exact}`
  );
  assert.strictEqual(
    parseBlockedReturnUrl(`chrome-extension://${EXT_ID}/blocked.html?u=${exact}`, EXT_ID),
    exact
  );

  assert.strictEqual(
    buildBlockedPageUrl(EXT_ID, tooLong),
    `chrome-extension://${EXT_ID}/blocked.html`
  );
  assert.strictEqual(
    parseBlockedReturnUrl(`chrome-extension://${EXT_ID}/blocked.html?u=${tooLong}`, EXT_ID),
    null
  );
});

test('P10.1 blockedReturn: getReturnHostForDisplay exposes only hostname', () => {
  assert.strictEqual(
    getReturnHostForDisplay('https://sub.example.com:8443/secret?token=abc#frag'),
    'sub.example.com'
  );
  assert.strictEqual(getReturnHostForDisplay('javascript:alert(1)'), null);
  assert.strictEqual(getReturnHostForDisplay('chrome://settings'), null);
});
