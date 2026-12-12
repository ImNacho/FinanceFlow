import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeRedirectPath,
  signSessionIdentity,
  verifySessionSignature,
} from '../auth/session-crypto.ts';
import { checkRateLimit } from '../api/rate-limit.ts';
import { htmlToText, tokenFromRecipients, userPrefixFromToken } from '../notifications/text.ts';
import {
  buildWompiIntegritySignature,
  parseWompiReference,
  PRO_PLAN_AMOUNT_IN_CENTS,
  verifyWompiWebhookSignature,
} from '../billing/wompi.ts';

describe('session-crypto', () => {
  it('signs and verifies a valid session identity', () => {
    const sig = signSessionIdentity('user-123', 'Test@Example.com');
    assert.ok(sig && sig.length === 64);
    assert.equal(verifySessionSignature('user-123', 'test@example.com', sig), true);
  });

  it('rejects tampered user id, email, or signature', () => {
    const sig = signSessionIdentity('user-123', 'user@example.com')!;
    assert.equal(verifySessionSignature('user-999', 'user@example.com', sig), false);
    assert.equal(verifySessionSignature('user-123', 'admin@example.com', sig), false);
    assert.equal(verifySessionSignature('user-123', 'user@example.com', `${sig.slice(0, -1)}0`), false);
    assert.equal(verifySessionSignature('user-123', 'user@example.com', undefined), false);
  });

  it('sanitizes redirect paths to prevent Open Redirects', () => {
    assert.equal(sanitizeRedirectPath('/admin'), '/admin');
    assert.equal(sanitizeRedirectPath('/?tab=goals'), '/?tab=goals');
    assert.equal(sanitizeRedirectPath('//evil.com'), '/');
    assert.equal(sanitizeRedirectPath('/\\evil.com'), '/');
    assert.equal(sanitizeRedirectPath('https://evil.com/phish'), '/');
    assert.equal(sanitizeRedirectPath('/ok\r\nLocation: https://evil.com'), '/');
    assert.equal(sanitizeRedirectPath(null), '/');
  });
});

describe('rate-limit', () => {
  it('allows requests up to limit and blocks subsequent ones', () => {
    const key = `test-key-${Date.now()}`;
    const r1 = checkRateLimit(key, { limit: 2, windowMs: 60_000 });
    const r2 = checkRateLimit(key, { limit: 2, windowMs: 60_000 });
    const r3 = checkRateLimit(key, { limit: 2, windowMs: 60_000 });

    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 1);
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 0);
    assert.equal(r3.allowed, false);
    assert.equal(r3.remaining, 0);
    assert.ok(r3.retryAfterSeconds >= 1);
  });
});

describe('notifications/text', () => {
  it('extracts user prefix from valid tokens and rejects malformed tokens', () => {
    assert.equal(userPrefixFromToken('ff_ios_abc12345_xyz98765'), 'abc12345');
    assert.equal(userPrefixFromToken('invalid-token'), null);
    assert.equal(userPrefixFromToken('ff_ios_toolongprefix_abc12345'), null);
  });

  it('extracts token from subaddressed email recipients', () => {
    const token = tokenFromRecipients([
      'other@example.com',
      'Pagos <pagos+ff_ios_usr00001_k9m2p4q8@financeflow.co>',
    ]);
    assert.equal(token, 'ff_ios_usr00001_k9m2p4q8');
  });

  it('strips scripts/styles and converts HTML to readable text', () => {
    const text = htmlToText(
      '<style>.x{color:red}</style><p>Compra aprobada por &dollar;45.000<br/>en Caf&eacute;</p><script>alert(1)</script>',
    );
    assert.ok(text.includes('Compra aprobada'));
    assert.ok(!text.includes('alert(1)'));
    assert.ok(!text.includes('color:red'));
  });
});

describe('billing/wompi', () => {
  it('builds deterministic SHA-256 integrity signature for Wompi checkout', () => {
    const sig = buildWompiIntegritySignature({
      reference: 'ffpro|annual|user123|abcdef',
      amountInCents: PRO_PLAN_AMOUNT_IN_CENTS.annual,
      currency: 'COP',
      integritySecret: 'test_integrity_secret',
    });
    assert.equal(sig.length, 64);
    assert.equal(
      sig,
      buildWompiIntegritySignature({
        reference: 'ffpro|annual|user123|abcdef',
        amountInCents: 14_900_000,
        currency: 'COP',
        integritySecret: 'test_integrity_secret',
      }),
    );
  });

  it('verifies valid Wompi webhook checksums and rejects tampered payloads', async () => {
    const { createHash } = await import('node:crypto');
    const eventsSecret = 'prod_events_secret_123';
    const timestamp = 1734000000;
    const raw = `txn-1APPROVED14900000${timestamp}${eventsSecret}`;
    const checksum = createHash('sha256').update(raw, 'utf-8').digest('hex');

    const payload = {
      event: 'transaction.updated',
      timestamp,
      signature: {
        properties: ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'],
        checksum,
      },
      data: {
        transaction: {
          id: 'txn-1',
          status: 'APPROVED',
          amount_in_cents: 14_900_000,
          reference: 'ffpro|annual|user-42|99aa11',
        },
      },
    };

    assert.equal(verifyWompiWebhookSignature(payload, eventsSecret), true);
    assert.equal(verifyWompiWebhookSignature(payload, 'wrong_secret'), false);
    assert.equal(
      verifyWompiWebhookSignature(
        { ...payload, data: { transaction: { ...payload.data.transaction, status: 'DECLINED' } } },
        eventsSecret,
      ),
      false,
    );
  });

  it('parses Wompi payment references safely', () => {
    assert.deepEqual(parseWompiReference('ffpro|lifetime|google-abc|123456'), {
      planId: 'lifetime',
      userId: 'google-abc',
    });
    assert.equal(parseWompiReference('other|annual|u1|123'), null);
    assert.equal(parseWompiReference('ffpro|unknown|u1|123'), null);
    assert.equal(parseWompiReference(undefined), null);
  });
});
