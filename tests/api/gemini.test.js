import { Readable } from 'node:stream';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler, {
    C_Sliding_Window_Limiter,
    F_Get_Validated_Video_Uri,
    F_Reset_Rate_Limiter,
    F_Sanitize_For_Logs,
    F_Validate_Contents,
} from '../../api/gemini.js';

const F_Invoke = async ({ method = 'GET', url = '/', body = '', headers = {} } = {}) => {
    F_Reset_Rate_Limiter();
    const request = Readable.from(body ? [Buffer.from(body)] : []);
    request.method = method;
    request.url = url;
    request.headers = headers;
    const response = {
        headers: {},
        setHeader(name, value) { this.headers[name] = value; },
        end(value = '') { this.body = value; },
    };
    await handler(request, response);
    return response;
};

test('accepts text and supported inline images within the request contract', () => {
    assert.equal(F_Validate_Contents([{ text: 'Describe this garment.' }, {
        inlineData: { data: 'aGVsbG8=', mimeType: 'image/jpeg' },
    }]), true);
});

test('rejects unsupported inline image types', () => {
    assert.equal(F_Validate_Contents([{ inlineData: { data: 'aGVsbG8=', mimeType: 'image/svg+xml' } }]), false);
});

test('rejects provider URLs outside the validated video download path', () => {
    assert.equal(F_Get_Validated_Video_Uri('https://example.com/file'), null);
    assert.equal(F_Get_Validated_Video_Uri('https://generativelanguage.googleapis.com/v1beta/files/abc:download?key=secret'), null);
});

test('returns no-store JSON for unsupported methods', async () => {
    const response = await F_Invoke({ method: 'PUT' });
    assert.equal(response.statusCode, 405);
    assert.equal(response.headers.allow, 'GET, POST, OPTIONS');
    assert.equal(response.headers['cache-control'], 'no-store');
});

test('rejects request bodies above the configured function-safe limit', async () => {
    const response = await F_Invoke({ method: 'POST', body: ' '.repeat(4_000_001) });
    assert.equal(response.statusCode, 413);
});

test('returns a clean unavailable response when Gemini is not configured', async () => {
    delete process.env.GEMINI_API_KEY;
    const response = await F_Invoke({ method: 'GET', url: '/api/gemini?videoUri=https%3A%2F%2Fgenerativelanguage.googleapis.com%2Fv1beta%2Ffiles%2Fabc%3Adownload' });
    assert.equal(response.statusCode, 503);
    assert.match(response.body, /not configured yet/i);
});

test('blocks cross-origin requests (403) and allows same-origin OPTIONS preflight (204)', async () => {
    const blocked = await F_Invoke({
        method: 'POST',
        headers: { origin: 'https://evil.example', host: 'kabak-ai.vercel.app' },
        body: '{}',
    });
    assert.equal(blocked.statusCode, 403);

    const allowed = await F_Invoke({
        method: 'OPTIONS',
        headers: { origin: 'https://kabak-ai.vercel.app', host: 'kabak-ai.vercel.app' },
    });
    assert.equal(allowed.statusCode, 204);
    assert.equal(allowed.headers['access-control-allow-origin'], 'https://kabak-ai.vercel.app');
});

test('enforces sliding-window per-IP rate limiting and redacts secrets from logs', () => {
    const limiter = new C_Sliding_Window_Limiter(2, 60_000);
    assert.equal(limiter.F_Check('203.0.113.5', 1000).allowed, true);
    assert.equal(limiter.F_Check('203.0.113.5', 2000).allowed, true);
    const limited = limiter.F_Check('203.0.113.5', 3000);
    assert.equal(limited.allowed, false);
    assert.ok(limited.retry_after_sec >= 58);

    const scrubbed = F_Sanitize_For_Logs('x-goog-api-key: AIzaSyDummySecretValue1234567890 ?key=abc123');
    assert.equal(scrubbed.includes('AIzaSyDummySecretValue1234567890'), false);
    assert.equal(scrubbed.includes('abc123'), false);
    assert.equal(scrubbed.includes('[REDACTED]'), true);
});
