import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DomainNormalizer } from '../../src/core/profiles/domainNormalizer.ts';

test('DomainNormalizer: normalizes case, schemes, ports, paths, queries, and fragments', () => {
  assert.strictEqual(
    DomainNormalizer.normalizeHostname('HTTPS://WwW.WiKiPeDiA.ORG/wiki/Computer_science?src=search#heading'),
    'www.wikipedia.org'
  );
  assert.strictEqual(
    DomainNormalizer.normalizeHostname('http://localhost:3000/app'),
    'localhost'
  );
  assert.strictEqual(
    DomainNormalizer.normalizeHostname('git@github.com:user/repo.git'),
    'github.com'
  );
  assert.strictEqual(
    DomainNormalizer.normalizeHostname('   developer.mozilla.org/en-US/   '),
    'developer.mozilla.org'
  );
  assert.strictEqual(
    DomainNormalizer.normalizeHostname('wikipedia.org.'),
    'wikipedia.org',
    'Must strip trailing FQDN dot'
  );
  assert.strictEqual(
    DomainNormalizer.normalizeHostname('admin:secret@secure.notion.so:8443/home'),
    'secure.notion.so',
    'Must strip userinfo, port and path'
  );
  assert.strictEqual(
    DomainNormalizer.normalizeHostname('xn--hctp-1na6k.vn'),
    'xn--hctp-1na6k.vn',
    'Must preserve standard Punycode IDN hostname'
  );
});

test('DomainNormalizer: correctly matches exact domains and valid subdomains', () => {
  // Exact match
  assert.strictEqual(
    DomainNormalizer.isHostAllowedByPattern('wikipedia.org', 'wikipedia.org'),
    true
  );

  // Subdomains matched by root domain pattern
  assert.strictEqual(
    DomainNormalizer.isHostAllowedByPattern('en.wikipedia.org', 'wikipedia.org'),
    true
  );
  assert.strictEqual(
    DomainNormalizer.isHostAllowedByPattern('vi.wikipedia.org', 'wikipedia.org'),
    true
  );
  assert.strictEqual(
    DomainNormalizer.isHostAllowedByPattern('upload.wikimedia.org', 'wikimedia.org'),
    true
  );

  // Subdomains matched by explicit wildcard pattern '*.github.com'
  assert.strictEqual(
    DomainNormalizer.isHostAllowedByPattern('gist.github.com', '*.github.com'),
    true
  );
  assert.strictEqual(
    DomainNormalizer.isHostAllowedByPattern('github.com', '*.github.com'),
    true
  );
});

test('DomainNormalizer: STRICT SECURITY - Rejects lookalike, spoofed and nested attacker domains', () => {
  // Lookalike prefixes / suffixes
  assert.strictEqual(
    DomainNormalizer.isHostAllowedByPattern('notwikipedia.org', 'wikipedia.org'),
    false,
    'Must NOT match notwikipedia.org'
  );
  assert.strictEqual(
    DomainNormalizer.isHostAllowedByPattern('mywikipedia.org', 'wikipedia.org'),
    false,
    'Must NOT match mywikipedia.org'
  );
  assert.strictEqual(
    DomainNormalizer.isHostAllowedByPattern('evil-github.com', 'github.com'),
    false,
    'Must NOT match evil-github.com'
  );
  assert.strictEqual(
    DomainNormalizer.isHostAllowedByPattern('github.com.evil.com', 'github.com'),
    false,
    'Must NOT match phishing domain pretending to be github.com'
  );
  assert.strictEqual(
    DomainNormalizer.isHostAllowedByPattern('wikipedia.org.attacker.com', 'wikipedia.org'),
    false,
    'Must NOT match attacker subdomain targeting wikipedia.org'
  );
});

test('DomainNormalizer: validateAllowlistPattern forbids dangerous and overly broad wildcards', () => {
  const r1 = DomainNormalizer.validateAllowlistPattern('*');
  assert.strictEqual(r1.isValid, false);
  assert.ok(r1.error?.includes('too broad'));

  const r2 = DomainNormalizer.validateAllowlistPattern('*.com');
  assert.strictEqual(r2.isValid, false);

  const r3 = DomainNormalizer.validateAllowlistPattern('*.org');
  assert.strictEqual(r3.isValid, false);

  const r4 = DomainNormalizer.validateAllowlistPattern('');
  assert.strictEqual(r4.isValid, false);

  const rValid1 = DomainNormalizer.validateAllowlistPattern('wikipedia.org');
  assert.strictEqual(rValid1.isValid, true);
  assert.strictEqual(rValid1.normalizedDomain, 'wikipedia.org');

  const rValid2 = DomainNormalizer.validateAllowlistPattern('*.github.com');
  assert.strictEqual(rValid2.isValid, true);
});

test('DomainNormalizer: isUrlAllowed blocks everything if allowlist is empty', () => {
  assert.strictEqual(DomainNormalizer.isUrlAllowed('https://wikipedia.org', []), false);
  assert.strictEqual(DomainNormalizer.isUrlAllowed('https://github.com', []), false);
});

test('DomainNormalizer: isUrlAllowed allows whitelisted domains and blocks other websites', () => {
  const allowlist = ['wikipedia.org', 'scholar.google.com', 'coursera.org'];

  assert.strictEqual(DomainNormalizer.isUrlAllowed('https://en.wikipedia.org/wiki/Main_Page', allowlist), true);
  assert.strictEqual(DomainNormalizer.isUrlAllowed('https://scholar.google.com/scholar?q=ai', allowlist), true);
  assert.strictEqual(DomainNormalizer.isUrlAllowed('https://coursera.org/learn/ml', allowlist), true);

  // Distraction sites must be strictly blocked
  assert.strictEqual(DomainNormalizer.isUrlAllowed('https://www.youtube.com', allowlist), false);
  assert.strictEqual(DomainNormalizer.isUrlAllowed('https://facebook.com', allowlist), false);
  assert.strictEqual(DomainNormalizer.isUrlAllowed('https://reddit.com', allowlist), false);
  assert.strictEqual(DomainNormalizer.isUrlAllowed('https://notwikipedia.org', allowlist), false);
});

test('DomainNormalizer: validateAllowlistPattern accepts exact localhost exception and rejects other dotless hostnames', () => {
  for (const validInput of [
    'localhost',
    'LocalHost',
    'LOCALHOST',
    'http://localhost:5173',
    'https://localhost:3000/app?tab=1#top',
    'localhost:8080',
    'localhost.',
  ]) {
    const res = DomainNormalizer.validateAllowlistPattern(validInput);
    assert.strictEqual(res.isValid, true, `Expected '${validInput}' to be valid`);
    assert.strictEqual(res.normalizedDomain, 'localhost');
  }

  for (const invalidDotless of [
    'intranet',
    'myhost',
    'dev',
    'local',
    'localhost2',
    'my-localhost',
    'evil-localhost',
    'server',
  ]) {
    const res = DomainNormalizer.validateAllowlistPattern(invalidDotless);
    assert.strictEqual(res.isValid, false, `Expected dotless '${invalidDotless}' to be rejected`);
    assert.strictEqual(res.errorCode, 'DOMAIN_INVALID_FORMAT');
  }
});

test('DomainNormalizer: localhost pattern ignores ports and does NOT cross-match 127.0.0.1 or lookalikes', () => {
  assert.strictEqual(DomainNormalizer.isUrlAllowed('http://localhost:5173', ['localhost']), true);
  assert.strictEqual(DomainNormalizer.isUrlAllowed('http://localhost:5173', ['LocalHost']), true);
  assert.strictEqual(DomainNormalizer.isUrlAllowed('https://localhost:3000/api', ['localhost']), true);
  assert.strictEqual(DomainNormalizer.isUrlAllowed('http://localhost/health', ['localhost']), true);
  assert.strictEqual(DomainNormalizer.isUrlAllowed('http://app.localhost:5173', ['localhost']), true);

  // Must NOT cross-match loopback IP or IPv6 or lookalikes
  assert.strictEqual(DomainNormalizer.isUrlAllowed('http://127.0.0.1:5173', ['localhost']), false);
  assert.strictEqual(DomainNormalizer.isUrlAllowed('http://127.0.0.1', ['localhost']), false);
  assert.strictEqual(DomainNormalizer.isUrlAllowed('http://[::1]:5173', ['localhost']), false);
  assert.strictEqual(DomainNormalizer.isUrlAllowed('http://localhost:5173', ['127.0.0.1']), false);
  assert.strictEqual(DomainNormalizer.isUrlAllowed('https://localhost.evil.com', ['localhost']), false);
  assert.strictEqual(DomainNormalizer.isUrlAllowed('https://evil-localhost', ['localhost']), false);
  assert.strictEqual(DomainNormalizer.isUrlAllowed('https://mylocalhost.com', ['localhost']), false);
});

test('B3 (AUD-012): matches legacy unnormalized allowlist patterns (uppercase, www., trailing /, port, raw Unicode, userinfo) without over-matching', () => {
  // Uppercase, scheme, port, trailing slash, FQDN dot, userinfo in stored allowlist patterns
  assert.strictEqual(
    DomainNormalizer.isUrlAllowed('https://www.wikipedia.org:8080/foo', ['WIKIPEDIA.ORG']),
    true
  );
  assert.strictEqual(
    DomainNormalizer.isUrlAllowed('https://en.wikipedia.org/wiki', ['https://WIKIPEDIA.ORG:8080/wiki/']),
    true
  );
  assert.strictEqual(
    DomainNormalizer.isUrlAllowed('https://wikipedia.org/page', ['user:pass@wikipedia.org./']),
    true
  );

  // Explicit www. stored pattern stays scoped to www subdomain (does not widen to unrelated subdomains)
  assert.strictEqual(
    DomainNormalizer.isUrlAllowed('https://www.wikipedia.org:8080/foo', ['www.wikipedia.org']),
    true
  );
  assert.strictEqual(
    DomainNormalizer.isUrlAllowed('https://en.wikipedia.org/foo', ['www.wikipedia.org']),
    false
  );

  // Legacy raw Unicode pattern stored in profile matches Punycode & Unicode URLs
  assert.strictEqual(
    DomainNormalizer.isUrlAllowed('https://xn--mnchen-3ya.de/rathaus', ['münchen.de']),
    true
  );
  assert.strictEqual(
    DomainNormalizer.isUrlAllowed('https://münchen.de/rathaus', ['münchen.de']),
    true
  );
  assert.strictEqual(
    DomainNormalizer.isUrlAllowed('https://sub.xn--mnchen-3ya.de/', ['münchen.de']),
    true
  );
  assert.strictEqual(
    DomainNormalizer.isUrlAllowed('https://münchen.de.evil.com/', ['münchen.de']),
    false
  );
  assert.strictEqual(
    DomainNormalizer.isUrlAllowed('https://xn--mnchen-3ya.de.evil.com/', ['münchen.de']),
    false
  );
});

test('B3 (AUD-012 + AUD-029): rejects all path/query/hash/backslash/@ userinfo spoof vectors while allowing valid authority userinfo', () => {
  const allowlist = ['wikipedia.org'];

  // Reject spoof / bypass vectors
  for (const evilUrl of [
    'https://evil.com/x?u=@wikipedia.org',
    'https://evil.com/@wikipedia.org',
    'https://wikipedia.org.evil.com/',
    'https://evil.com#@wikipedia.org',
    'https://evil.com\\@wikipedia.org',
    'https://evil.com\\?next=@wikipedia.org',
    'https://wikipedia.org@evil.com/',
    'https://user@wikipedia.org@evil.com/',
  ]) {
    assert.strictEqual(
      DomainNormalizer.isUrlAllowed(evilUrl, allowlist),
      false,
      `Expected malicious URL '${evilUrl}' to be blocked`
    );
  }

  // Legitimate userinfo in authority & normal URLs still work
  assert.strictEqual(
    DomainNormalizer.isUrlAllowed('https://user:pass@wikipedia.org/', allowlist),
    true
  );
  assert.strictEqual(
    DomainNormalizer.isUrlAllowed('https://user@evil.com@wikipedia.org/', allowlist),
    true
  );
  assert.strictEqual(
    DomainNormalizer.isUrlAllowed('https://www.wikipedia.org:8080/foo', allowlist),
    true
  );
});


