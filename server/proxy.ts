import type { Request, Response } from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import { Readable } from 'node:stream';

const MAX_REDIRECTS = 5;
const REQUEST_TIMEOUT_MS = 15000;
const MAX_RANGE_VALUE = 10_000_000_000; // 10 GB ceiling

const ALLOWED_CONTENT_TYPES = [
  'audio/',
  'video/mp4',
  'video/webm',
  'application/octet-stream',
  'application/ogg',
  'application/vnd.apple.mpegurl',
  'application/x-mpegurl',
];

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata.goog',
]);

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    num = (num << 8) + n;
  }
  return num >>> 0;
}

function isBlockedIpv4(ip: string): boolean {
  const val = ipv4ToInt(ip);
  if (val === null) return true;

  const first = (val >>> 24) & 0xff;
  const second = (val >>> 16) & 0xff;

  // 0.0.0.0/8 (unspecified)
  if (first === 0) return true;
  // 10.0.0.0/8 (RFC1918 private)
  if (first === 10) return true;
  // 100.64.0.0/10 (CGNAT)
  if (first === 100 && second >= 64 && second <= 127) return true;
  // 127.0.0.0/8 (loopback)
  if (first === 127) return true;
  // 169.254.0.0/16 (link-local & cloud metadata 169.254.169.254)
  if (first === 169 && second === 254) return true;
  // 172.16.0.0/12 (RFC1918 private)
  if (first === 172 && second >= 16 && second <= 31) return true;
  // 192.0.0.0/24 (IETF protocol assignments)
  if (first === 192 && second === 0) return true;
  // 192.168.0.0/16 (RFC1918 private)
  if (first === 192 && second === 168) return true;
  // 198.18.0.0/15 (benchmarking)
  if (first === 198 && (second === 18 || second === 19)) return true;
  // 224.0.0.0/4 (multicast) & 240.0.0.0/4 (reserved/broadcast)
  if (first >= 224) return true;

  return false;
}

function isBlockedIpv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().split('%')[0];
  if (ip === '::' || ip === '::1') return true;

  // Check IPv4-mapped IPv6 addresses (::ffff:a.b.c.d or ::ffff:xxxx:xxxx)
  const v4Suffix = ip.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Suffix) {
    return isBlockedIpv4(v4Suffix[1]);
  }
  const v4Hex = ip.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (v4Hex) {
    const hi = parseInt(v4Hex[1], 16);
    const lo = parseInt(v4Hex[2], 16);
    const dotted = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
    return isBlockedIpv4(dotted);
  }

  // Unique local fc00::/7 (fc.. / fd..)
  if (/^f[cd][0-9a-f]{2}:/.test(ip) || /^f[cd][0-9a-f]{2}$/.test(ip)) return true;
  // Link-local fe80::/10 (fe80..febf)
  if (/^fe[89ab][0-9a-f]:/.test(ip)) return true;
  // Multicast ff00::/8
  if (ip.startsWith('ff')) return true;

  // 0:0:0:0:0:0:0:0 / 0:0:0:0:0:0:0:1 expanded forms
  if (/^(0+:){7}0*1?$/.test(ip)) return true;

  return false;
}

export function isBlockedIpAddress(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return isBlockedIpv4(ip);
  if (family === 6) return isBlockedIpv6(ip);
  return true;
}

/**
 * Validates that an upstream URL is strictly HTTPS, has no embedded credentials,
 * is not a blocked local/metadata hostname, and resolves strictly to public IP addresses.
 */
export async function validateUpstreamUrl(rawUrl: string): Promise<URL> {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.length > 4096) {
    throw new Error('Invalid upstream URL.');
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Malformed upstream URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS upstream URLs are permitted.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Embedded credentials in upstream URL are not permitted.');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Upstream host is blocked.');
  }

  // Literal IP check
  if (net.isIP(hostname) !== 0) {
    if (isBlockedIpAddress(hostname)) {
      throw new Error('Private or loopback IP addresses are blocked.');
    }
    return parsed;
  }

  // Resolve DNS records and reject if any resolved IP is private/loopback/link-local
  let records: Array<{ address: string; family: number }>;
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error('Unable to resolve upstream host.');
  }

  if (!records || records.length === 0) {
    throw new Error('Upstream host resolved to no addresses.');
  }

  for (const record of records) {
    if (isBlockedIpAddress(record.address)) {
      throw new Error('Upstream host resolved to a blocked IP address.');
    }
  }

  return parsed;
}

/**
 * Sanitizes incoming HTTP Range header strictly to `bytes=start-end`, `bytes=start-`,
 * or `bytes=-suffix` for safe instant seeking.
 */
export function sanitizeRangeHeader(rawRange: string | undefined): string | null {
  if (!rawRange || typeof rawRange !== 'string') return null;
  const trimmed = rawRange.trim();
  const match = trimmed.match(/^bytes=(\d*)-(\d*)$/);
  if (!match) return null;

  const [, startStr, endStr] = match;
  if (!startStr && !endStr) return null;

  if (startStr && endStr) {
    const start = Number(startStr);
    const end = Number(endStr);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return null;
    if (start < 0 || end < start || end > MAX_RANGE_VALUE) return null;
    return `bytes=${start}-${end}`;
  }

  if (startStr) {
    const start = Number(startStr);
    if (!Number.isSafeInteger(start) || start < 0 || start > MAX_RANGE_VALUE) return null;
    return `bytes=${start}-`;
  }

  const suffix = Number(endStr);
  if (!Number.isSafeInteger(suffix) || suffix <= 0 || suffix > MAX_RANGE_VALUE) return null;
  return `bytes=-${suffix}`;
}

function isAllowedContentType(contentType: string | null): boolean {
  if (!contentType) return true; // Some CDNs omit content-type on partial responses
  const lower = contentType.toLowerCase().split(';')[0].trim();
  if (!lower) return true;
  return ALLOWED_CONTENT_TYPES.some((prefix) =>
    prefix.endsWith('/') ? lower.startsWith(prefix) : lower === prefix
  );
}

/**
 * Performs an HTTPS-only fetch with manual redirect re-validation to block SSRF across hops.
 */
export async function safeFetch(
  initialUrl: string,
  init: RequestInit = {},
  options: { requireMediaType?: boolean } = {}
): Promise<globalThis.Response> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const validated = await validateUpstreamUrl(currentUrl);
    const response = await fetch(validated.toString(), {
      ...init,
      redirect: 'manual',
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error('Upstream redirect missing Location header.');
      }
      if (hop === MAX_REDIRECTS) {
        throw new Error('Too many upstream redirects.');
      }
      currentUrl = new URL(location, validated.toString()).toString();
      // Drain body before following redirect
      await response.body?.cancel().catch(() => undefined);
      continue;
    }

    if (options.requireMediaType) {
      const ct = response.headers.get('content-type');
      if (!isAllowedContentType(ct)) {
        await response.body?.cancel().catch(() => undefined);
        throw new Error('Upstream response is not an audio stream.');
      }
    }

    return response;
  }

  throw new Error('Too many upstream redirects.');
}

/**
 * Express handler for `/api/proxy?url=...` (mirroring glassnote-core `proxy.rs`).
 * Supports instant seeking via sanitized `Range` header forwarding.
 */
export async function handleAudioProxy(req: Request, res: Response): Promise<void> {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
  if (!rawUrl) {
    res.status(400).json({ error: 'Missing url query parameter.' });
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const onClose = () => {
    controller.abort();
  };
  req.on('close', onClose);

  try {
    const headers: Record<string, string> = {
      'User-Agent': 'GlassnoteAudioProxy/1.0',
      Accept: 'audio/*,*/*;q=0.8',
    };

    const sanitizedRange = sanitizeRangeHeader(
      typeof req.headers.range === 'string' ? req.headers.range : undefined
    );
    if (sanitizedRange) {
      headers.Range = sanitizedRange;
    }

    const upstream = await safeFetch(
      rawUrl,
      {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        headers,
        signal: controller.signal,
      },
      { requireMediaType: true }
    );

    // Clear initial connection timeout once headers arrive so long streams stay alive
    clearTimeout(timeout);

    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status).json({ error: `Upstream audio error (${upstream.status}).` });
      return;
    }

    const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
    res.status(upstream.status);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=300');

    const contentLength = upstream.headers.get('content-length');
    if (contentLength) {
      res.setHeader('Content-Length', contentLength);
    }

    const contentRange = upstream.headers.get('content-range');
    if (contentRange) {
      res.setHeader('Content-Range', contentRange);
    }

    if (req.method === 'HEAD' || !upstream.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(upstream.body as unknown as import('node:stream/web').ReadableStream);
    nodeStream.on('error', () => {
      if (!res.headersSent) {
        res.status(502).json({ error: 'Stream interrupted.' });
      } else {
        res.end();
      }
    });
    nodeStream.pipe(res);
  } catch (err: unknown) {
    clearTimeout(timeout);
    const message = err instanceof Error ? err.message : 'Proxy request failed.';
    if (controller.signal.aborted && req.destroyed) {
      return;
    }
    if (!res.headersSent) {
      const isPolicyError =
        message.includes('HTTPS') ||
        message.includes('blocked') ||
        message.includes('Malformed') ||
        message.includes('Invalid') ||
        message.includes('not an audio');
      res.status(isPolicyError ? 403 : 502).json({ error: message });
    }
  } finally {
    req.off('close', onClose);
  }
}
