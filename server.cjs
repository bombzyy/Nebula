"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express = __toESM(require("express"), 1);
var import_path = __toESM(require("path"), 1);
var import_vite = require("vite");
var import_genai = require("@google/genai");

// server/proxy.ts
var import_promises = __toESM(require("node:dns/promises"), 1);
var import_node_net = __toESM(require("node:net"), 1);
var import_node_stream = require("node:stream");
var MAX_REDIRECTS = 5;
var REQUEST_TIMEOUT_MS = 15e3;
var MAX_RANGE_VALUE = 1e10;
var ALLOWED_CONTENT_TYPES = [
  "audio/",
  "video/mp4",
  "video/webm",
  "application/octet-stream",
  "application/ogg",
  "application/vnd.apple.mpegurl",
  "application/x-mpegurl"
];
var BLOCKED_HOSTNAMES = /* @__PURE__ */ new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata.goog"
]);
function ipv4ToInt(ip) {
  const parts = ip.split(".");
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
function isBlockedIpv4(ip) {
  const val = ipv4ToInt(ip);
  if (val === null) return true;
  const first = val >>> 24 & 255;
  const second = val >>> 16 & 255;
  if (first === 0) return true;
  if (first === 10) return true;
  if (first === 100 && second >= 64 && second <= 127) return true;
  if (first === 127) return true;
  if (first === 169 && second === 254) return true;
  if (first === 172 && second >= 16 && second <= 31) return true;
  if (first === 192 && second === 0) return true;
  if (first === 192 && second === 168) return true;
  if (first === 198 && (second === 18 || second === 19)) return true;
  if (first >= 224) return true;
  return false;
}
function isBlockedIpv6(rawIp) {
  const ip = rawIp.toLowerCase().split("%")[0];
  if (ip === "::" || ip === "::1") return true;
  const v4Suffix = ip.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Suffix) {
    return isBlockedIpv4(v4Suffix[1]);
  }
  const v4Hex = ip.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (v4Hex) {
    const hi = parseInt(v4Hex[1], 16);
    const lo = parseInt(v4Hex[2], 16);
    const dotted = `${hi >> 8 & 255}.${hi & 255}.${lo >> 8 & 255}.${lo & 255}`;
    return isBlockedIpv4(dotted);
  }
  if (/^f[cd][0-9a-f]{2}:/.test(ip) || /^f[cd][0-9a-f]{2}$/.test(ip)) return true;
  if (/^fe[89ab][0-9a-f]:/.test(ip)) return true;
  if (ip.startsWith("ff")) return true;
  if (/^(0+:){7}0*1?$/.test(ip)) return true;
  return false;
}
function isBlockedIpAddress(ip) {
  const family = import_node_net.default.isIP(ip);
  if (family === 4) return isBlockedIpv4(ip);
  if (family === 6) return isBlockedIpv6(ip);
  return true;
}
async function validateUpstreamUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string" || rawUrl.length > 4096) {
    throw new Error("Invalid upstream URL.");
  }
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Malformed upstream URL.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Only HTTPS upstream URLs are permitted.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Embedded credentials in upstream URL are not permitted.");
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    throw new Error("Upstream host is blocked.");
  }
  if (import_node_net.default.isIP(hostname) !== 0) {
    if (isBlockedIpAddress(hostname)) {
      throw new Error("Private or loopback IP addresses are blocked.");
    }
    return parsed;
  }
  let records;
  try {
    records = await import_promises.default.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error("Unable to resolve upstream host.");
  }
  if (!records || records.length === 0) {
    throw new Error("Upstream host resolved to no addresses.");
  }
  for (const record of records) {
    if (isBlockedIpAddress(record.address)) {
      throw new Error("Upstream host resolved to a blocked IP address.");
    }
  }
  return parsed;
}
function sanitizeRangeHeader(rawRange) {
  if (!rawRange || typeof rawRange !== "string") return null;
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
function isAllowedContentType(contentType) {
  if (!contentType) return true;
  const lower = contentType.toLowerCase().split(";")[0].trim();
  if (!lower) return true;
  return ALLOWED_CONTENT_TYPES.some(
    (prefix) => prefix.endsWith("/") ? lower.startsWith(prefix) : lower === prefix
  );
}
async function safeFetch(initialUrl, init = {}, options = {}) {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const validated = await validateUpstreamUrl(currentUrl);
    const response = await fetch(validated.toString(), {
      ...init,
      redirect: "manual"
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new Error("Upstream redirect missing Location header.");
      }
      if (hop === MAX_REDIRECTS) {
        throw new Error("Too many upstream redirects.");
      }
      currentUrl = new URL(location, validated.toString()).toString();
      await response.body?.cancel().catch(() => void 0);
      continue;
    }
    if (options.requireMediaType) {
      const ct = response.headers.get("content-type");
      if (!isAllowedContentType(ct)) {
        await response.body?.cancel().catch(() => void 0);
        throw new Error("Upstream response is not an audio stream.");
      }
    }
    return response;
  }
  throw new Error("Too many upstream redirects.");
}
async function handleAudioProxy(req, res) {
  const rawUrl = typeof req.query.url === "string" ? req.query.url : "";
  if (!rawUrl) {
    res.status(400).json({ error: "Missing url query parameter." });
    return;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const onClose = () => {
    controller.abort();
  };
  req.on("close", onClose);
  try {
    const headers = {
      "User-Agent": "GlassnoteAudioProxy/1.0",
      Accept: "audio/*,*/*;q=0.8"
    };
    const sanitizedRange = sanitizeRangeHeader(
      typeof req.headers.range === "string" ? req.headers.range : void 0
    );
    if (sanitizedRange) {
      headers.Range = sanitizedRange;
    }
    const upstream = await safeFetch(
      rawUrl,
      {
        method: req.method === "HEAD" ? "HEAD" : "GET",
        headers,
        signal: controller.signal
      },
      { requireMediaType: true }
    );
    clearTimeout(timeout);
    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status).json({ error: `Upstream audio error (${upstream.status}).` });
      return;
    }
    const contentType = upstream.headers.get("content-type") || "audio/mpeg";
    res.status(upstream.status);
    res.setHeader("Content-Type", contentType);
    res.setHeader("Accept-Ranges", upstream.headers.get("accept-ranges") || "bytes");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=300");
    const contentLength = upstream.headers.get("content-length");
    if (contentLength) {
      res.setHeader("Content-Length", contentLength);
    }
    const contentRange = upstream.headers.get("content-range");
    if (contentRange) {
      res.setHeader("Content-Range", contentRange);
    }
    if (req.method === "HEAD" || !upstream.body) {
      res.end();
      return;
    }
    const nodeStream = import_node_stream.Readable.fromWeb(upstream.body);
    nodeStream.on("error", () => {
      if (!res.headersSent) {
        res.status(502).json({ error: "Stream interrupted." });
      } else {
        res.end();
      }
    });
    nodeStream.pipe(res);
  } catch (err) {
    clearTimeout(timeout);
    const message = err instanceof Error ? err.message : "Proxy request failed.";
    if (controller.signal.aborted && req.destroyed) {
      return;
    }
    if (!res.headersSent) {
      const isPolicyError = message.includes("HTTPS") || message.includes("blocked") || message.includes("Malformed") || message.includes("Invalid") || message.includes("not an audio");
      res.status(isPolicyError ? 403 : 502).json({ error: message });
    }
  } finally {
    req.off("close", onClose);
  }
}

// server/audiusClient.ts
var APP_NAME = "glassnote_nebula";
var DISCOVERY_ROOT = "https://api.audius.co";
var HOST_CACHE_TTL_MS = 10 * 60 * 1e3;
var REQUEST_TIMEOUT_MS2 = 7e3;
var FALLBACK_HOSTS = [
  "https://discoveryprovider.audius.co",
  "https://discoveryprovider2.audius.co",
  "https://discoveryprovider3.audius.co",
  "https://audius-discovery-1.cultur3stake.com",
  "https://audius-metadata-1.figment.io"
];
var AudiusClient = class {
  hosts = [];
  hostsFetchedAt = 0;
  async getDiscoveryHosts() {
    const now = Date.now();
    if (this.hosts.length > 0 && now - this.hostsFetchedAt < HOST_CACHE_TTL_MS) {
      return this.hosts;
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS2);
      const res = await safeFetch(DISCOVERY_ROOT, {
        headers: { Accept: "application/json", "User-Agent": "GlassnotePlayer/1.0" },
        signal: controller.signal
      });
      clearTimeout(timeout);
      if (res.ok) {
        const json = await res.json();
        const valid = (json.data || []).filter((h) => typeof h === "string" && h.startsWith("https://")).map((h) => h.replace(/\/+$/, "")).slice(0, 8);
        if (valid.length > 0) {
          this.hosts = valid;
          this.hostsFetchedAt = now;
          return this.hosts;
        }
      }
    } catch {
    }
    this.hosts = [...FALLBACK_HOSTS];
    this.hostsFetchedAt = now;
    return this.hosts;
  }
  async requestJson(pathWithQuery) {
    const hosts = await this.getDiscoveryHosts();
    let lastError = new Error("No Audius discovery hosts available.");
    for (const host of hosts) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS2);
      try {
        const url = `${host}${pathWithQuery}`;
        const res = await safeFetch(url, {
          headers: { Accept: "application/json", "User-Agent": "GlassnotePlayer/1.0" },
          signal: controller.signal
        });
        clearTimeout(timeout);
        if (!res.ok) {
          lastError = new Error(`Audius host ${host} returned ${res.status}`);
          continue;
        }
        const payload = await res.json();
        if (this.hosts[0] !== host) {
          this.hosts = [host, ...this.hosts.filter((h) => h !== host)];
        }
        return { data: payload.data, host };
      } catch (err) {
        clearTimeout(timeout);
        lastError = err;
      }
    }
    throw lastError instanceof Error ? lastError : new Error("All Audius discovery hosts failed.");
  }
  normalizeTrack(track, host) {
    if (!track.id || !track.title) return null;
    const rawStreamUrl = `${host}/v1/tracks/${encodeURIComponent(track.id)}/stream?app_name=${APP_NAME}`;
    const artworkUrl = track.artwork?.["480x480"] || track.artwork?.["1000x1000"] || track.artwork?.["150x150"] || void 0;
    return {
      id: `audius:${track.id}`,
      source: "audius",
      title: track.title.trim(),
      artist: (track.user?.name || track.user?.handle || "Unknown Artist").trim(),
      album: track.genre ? `${track.genre} \xB7 Audius` : "Audius Discovery",
      genre: track.genre || void 0,
      duration: typeof track.duration === "number" && Number.isFinite(track.duration) ? track.duration : 0,
      artworkUrl,
      rawStreamUrl,
      streamUrl: `/api/proxy?url=${encodeURIComponent(rawStreamUrl)}`,
      playCount: typeof track.play_count === "number" ? track.play_count : void 0
    };
  }
  async getTrending(genre, limit = 20) {
    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
    const params = new URLSearchParams({
      app_name: APP_NAME,
      limit: String(safeLimit),
      time: "week"
    });
    if (genre && genre !== "All") {
      params.set("genre", genre);
    }
    const { data, host } = await this.requestJson(
      `/v1/tracks/trending?${params.toString()}`
    );
    const tracks = (Array.isArray(data) ? data : []).map((item) => this.normalizeTrack(item, host)).filter((t) => t !== null);
    return { tracks, host };
  }
  async searchTracks(query, limit = 20) {
    const trimmed = query.trim();
    if (!trimmed) return { tracks: [], host: "" };
    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
    const params = new URLSearchParams({
      query: trimmed,
      app_name: APP_NAME,
      limit: String(safeLimit)
    });
    const { data, host } = await this.requestJson(
      `/v1/tracks/search?${params.toString()}`
    );
    const tracks = (Array.isArray(data) ? data : []).map((item) => this.normalizeTrack(item, host)).filter((t) => t !== null);
    return { tracks, host };
  }
  async getTrackStreamUrl(trackId) {
    const cleanId = trackId.replace(/^audius:/, "").trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cleanId)) {
      throw new Error("Invalid Audius track identifier.");
    }
    const hosts = await this.getDiscoveryHosts();
    for (const host of hosts) {
      const candidate = `${host}/v1/tracks/${encodeURIComponent(cleanId)}/stream?app_name=${APP_NAME}`;
      try {
        const res = await safeFetch(candidate, { method: "HEAD" });
        if (res.ok || res.status === 206) {
          return `/api/proxy?url=${encodeURIComponent(candidate)}`;
        }
      } catch {
      }
    }
    const fallback = `${hosts[0]}/v1/tracks/${encodeURIComponent(cleanId)}/stream?app_name=${APP_NAME}`;
    return `/api/proxy?url=${encodeURIComponent(fallback)}`;
  }
};
var audiusClient = new AudiusClient();

// server/youtubeClient.ts
var import_node_child_process = require("node:child_process");
var import_node_util = require("node:util");
var execFileAsync = (0, import_node_util.promisify)(import_node_child_process.execFile);
var STREAM_CACHE_TTL_MS = 3 * 60 * 60 * 1e3;
var SEARCH_CACHE_TTL_MS = 5 * 60 * 1e3;
var REQUEST_TIMEOUT_MS3 = 8e3;
var VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
var PIPED_INSTANCES = [
  "https://api.piped.private.coffee",
  "https://pipedapi.kavin.rocks",
  "https://pipedapi.in.projectsegfau.lt",
  "https://pipedapi.leptons.xyz"
];
var TRENDING_QUERIES = {
  All: "popular hit songs 2025 official audio",
  Hindi: "popular hindi romantic songs anuv jain arijit singh",
  Pop: "english pop hit songs official audio",
  "Hip-Hop": "popular hip hop rap songs official audio",
  "Lo-Fi": "lofi chill vocal songs",
  Electronic: "electronic dance pop songs official audio",
  Indie: "indie acoustic songs official audio",
  Punjabi: "latest punjabi hit songs official audio"
};
function highResYouTubeThumb(videoId) {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}
var YouTubeClient = class {
  streamCache = /* @__PURE__ */ new Map();
  searchCache = /* @__PURE__ */ new Map();
  ytDlpAvailable = null;
  pruneCache() {
    const now = Date.now();
    for (const [key, entry] of this.streamCache.entries()) {
      if (entry.expiresAt <= now) {
        this.streamCache.delete(key);
      }
    }
    for (const [key, entry] of this.searchCache.entries()) {
      if (entry.expiresAt <= now) {
        this.searchCache.delete(key);
      }
    }
  }
  async isYtDlpInstalled() {
    if (this.ytDlpAvailable !== null) return this.ytDlpAvailable;
    try {
      await execFileAsync("yt-dlp", ["--version"], {
        timeout: 3e3,
        shell: false
      });
      this.ytDlpAvailable = true;
    } catch {
      this.ytDlpAvailable = false;
    }
    return this.ytDlpAvailable;
  }
  sanitizeQuery(query) {
    return query.replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, 140);
  }
  extractVideoId(raw) {
    const stripped = raw.replace(/^youtube:/, "").trim();
    if (VIDEO_ID_REGEX.test(stripped)) return stripped;
    const match = stripped.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
    if (match) return match[1];
    return null;
  }
  async getTrending(category = "All", limit = 20) {
    const query = TRENDING_QUERIES[category] || TRENDING_QUERIES.All;
    const result = await this.search(query, Math.min(30, limit + 6));
    const singles = result.tracks.filter((t) => t.duration === 0 || t.duration >= 60 && t.duration <= 660);
    const finalTracks = (singles.length >= 6 ? singles : result.tracks).slice(0, limit);
    return { tracks: finalTracks, resolver: result.resolver };
  }
  async search(query, limit = 15) {
    const cleanQuery = this.sanitizeQuery(query);
    if (!cleanQuery) return { tracks: [], resolver: "piped" };
    const safeLimit = Math.max(1, Math.min(30, Math.floor(limit)));
    const cacheKey = `${cleanQuery.toLowerCase()}::${safeLimit}`;
    this.pruneCache();
    const cached = this.searchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return { tracks: cached.tracks, resolver: cached.resolver };
    }
    if (await this.isYtDlpInstalled()) {
      try {
        const { stdout } = await execFileAsync(
          "yt-dlp",
          [
            "--no-warnings",
            "--flat-playlist",
            "--dump-json",
            "--no-playlist",
            "--",
            `ytsearch${safeLimit}:${cleanQuery}`
          ],
          {
            timeout: 12e3,
            maxBuffer: 4 * 1024 * 1024,
            shell: false
          }
        );
        const lines = stdout.split("\n").map((line) => line.trim()).filter(Boolean);
        const tracks = [];
        for (const line of lines) {
          try {
            const item = JSON.parse(line);
            if (!item.id || !VIDEO_ID_REGEX.test(item.id) || !item.title) continue;
            tracks.push({
              id: `youtube:${item.id}`,
              source: "youtube",
              title: item.title.trim(),
              artist: (item.uploader || item.channel || "YouTube").trim(),
              album: "YouTube Music",
              duration: typeof item.duration === "number" && Number.isFinite(item.duration) ? item.duration : 0,
              artworkUrl: highResYouTubeThumb(item.id),
              streamUrl: `/api/youtube/stream/${item.id}`
            });
          } catch {
          }
        }
        if (tracks.length > 0) {
          this.searchCache.set(cacheKey, {
            tracks,
            resolver: "yt-dlp",
            expiresAt: Date.now() + SEARCH_CACHE_TTL_MS
          });
          return { tracks, resolver: "yt-dlp" };
        }
      } catch {
      }
    }
    const pipedTracks = await this.searchViaPiped(cleanQuery, safeLimit, "music_songs");
    if (pipedTracks.length > 0) {
      this.searchCache.set(cacheKey, {
        tracks: pipedTracks,
        resolver: "piped",
        expiresAt: Date.now() + SEARCH_CACHE_TTL_MS
      });
      return { tracks: pipedTracks, resolver: "piped" };
    }
    const fallbackVideos = await this.searchViaPiped(cleanQuery, safeLimit, "videos");
    if (fallbackVideos.length > 0) {
      this.searchCache.set(cacheKey, {
        tracks: fallbackVideos,
        resolver: "piped",
        expiresAt: Date.now() + SEARCH_CACHE_TTL_MS
      });
    }
    return { tracks: fallbackVideos, resolver: "piped" };
  }
  async searchViaPiped(query, limit, filter) {
    const encoded = encodeURIComponent(query);
    for (const instance of PIPED_INSTANCES) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS3);
      try {
        const res = await safeFetch(`${instance}/search?q=${encoded}&filter=${filter}`, {
          headers: { Accept: "application/json", "User-Agent": "GlassnotePlayer/1.0" },
          signal: controller.signal
        });
        clearTimeout(timeout);
        if (!res.ok) continue;
        const json = await res.json();
        const items = Array.isArray(json.items) ? json.items : [];
        const tracks = [];
        const seen = /* @__PURE__ */ new Set();
        for (const item of items) {
          if (item.type && item.type !== "stream") continue;
          if (item.isShort) continue;
          const videoId = item.url ? this.extractVideoId(item.url) : null;
          if (!videoId || seen.has(videoId) || !item.title) continue;
          seen.add(videoId);
          tracks.push({
            id: `youtube:${videoId}`,
            source: "youtube",
            title: item.title.trim(),
            artist: (item.uploaderName || "YouTube").trim(),
            album: "YouTube Music",
            duration: typeof item.duration === "number" && item.duration > 0 ? item.duration : 0,
            artworkUrl: highResYouTubeThumb(videoId),
            streamUrl: `/api/youtube/stream/${videoId}`
          });
          if (tracks.length >= limit) break;
        }
        if (tracks.length > 0) return tracks;
      } catch {
        clearTimeout(timeout);
      }
    }
    return [];
  }
  async resolveAudioStream(rawId) {
    const videoId = this.extractVideoId(rawId);
    if (!videoId) {
      throw new Error("Invalid YouTube video ID.");
    }
    this.pruneCache();
    const cached = this.streamCache.get(videoId);
    if (cached && cached.expiresAt > Date.now()) {
      return { rawUrl: cached.rawUrl, resolver: cached.resolver, cached: true };
    }
    if (await this.isYtDlpInstalled()) {
      try {
        const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
        const { stdout } = await execFileAsync(
          "yt-dlp",
          [
            "--no-warnings",
            "--no-playlist",
            "-f",
            "bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio",
            "-g",
            "--",
            watchUrl
          ],
          {
            timeout: 15e3,
            maxBuffer: 1024 * 1024,
            shell: false
          }
        );
        const resolvedUrl = stdout.split("\n").map((s) => s.trim()).find((s) => s.startsWith("https://"));
        if (resolvedUrl) {
          this.streamCache.set(videoId, {
            rawUrl: resolvedUrl,
            expiresAt: Date.now() + STREAM_CACHE_TTL_MS,
            resolver: "yt-dlp"
          });
          return { rawUrl: resolvedUrl, resolver: "yt-dlp", cached: false };
        }
      } catch {
      }
    }
    const pipedUrl = await this.resolveViaPiped(videoId);
    if (pipedUrl) {
      this.streamCache.set(videoId, {
        rawUrl: pipedUrl,
        expiresAt: Date.now() + STREAM_CACHE_TTL_MS,
        resolver: "piped"
      });
      return { rawUrl: pipedUrl, resolver: "piped", cached: false };
    }
    throw new Error("Direct stream extraction unavailable on this server.");
  }
  async resolveViaPiped(videoId) {
    for (const instance of PIPED_INSTANCES) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS3);
      try {
        const res = await safeFetch(`${instance}/streams/${encodeURIComponent(videoId)}`, {
          headers: { Accept: "application/json", "User-Agent": "GlassnotePlayer/1.0" },
          signal: controller.signal
        });
        clearTimeout(timeout);
        if (!res.ok) continue;
        const json = await res.json();
        const audioStreams = (json.audioStreams || []).filter(
          (s) => typeof s.url === "string" && s.url.startsWith("https://")
        );
        if (audioStreams.length === 0) continue;
        audioStreams.sort((a, b) => {
          const aM4a = a.mimeType?.includes("mp4") ? 1 : 0;
          const bM4a = b.mimeType?.includes("mp4") ? 1 : 0;
          if (aM4a !== bM4a) return bM4a - aM4a;
          return (b.bitrate || 0) - (a.bitrate || 0);
        });
        return audioStreams[0].url;
      } catch {
        clearTimeout(timeout);
      }
    }
    return null;
  }
  async checkYtDlp() {
    return this.isYtDlpInstalled();
  }
  getStatus() {
    this.pruneCache();
    return {
      engine: this.ytDlpAvailable ? "yt-dlp" : "youtube-embed-fallback",
      cacheEntries: this.streamCache.size
    };
  }
};
var youtubeClient = new YouTubeClient();

// server/lyricsClient.ts
var LRCLIB_BASE = "https://lrclib.net/api";
var CACHE_TTL_MS = 12 * 60 * 60 * 1e3;
var REQUEST_TIMEOUT_MS4 = 7e3;
function cleanTrackMetadata(rawTitle, rawArtist) {
  let title = (rawTitle || "").trim();
  let artist = (rawArtist || "").trim();
  artist = artist.replace(/\s*-\s*topic$/i, "").replace(/\s*vevo$/i, "").replace(/\s*\(official.*?\)\s*/gi, "").replace(/\s*official$/i, "").trim();
  const noisePattern = /\s*[\(\[](?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video|visualizer|hd|4k)|lyric\s*video|lyrics?|audio|music\s*video|visualizer|full\s*song|hd|hq|4k|remaster(?:ed)?(?:\s*\d{4})?|prod\.?\s*by\s*[^\)\]]+|mv|m\/v|live\s*performance|explicit|clean)[\)\]]/gi;
  title = title.replace(noisePattern, "");
  title = title.replace(/\s*\|\s*(official|lyrics?|audio|video|hd|4k).*$/i, "");
  title = title.replace(/\s*[\(\[]?(?:feat\.?|ft\.?|featuring)\s+[^\)\]]+[\)\]]?/gi, "");
  const isGenericArtist = !artist || /^(unknown artist|youtube|various artists|audius discovery)$/i.test(artist);
  if (isGenericArtist && title.includes(" - ")) {
    const parts = title.split(" - ");
    if (parts.length >= 2) {
      artist = parts[0].trim();
      title = parts.slice(1).join(" - ").trim();
    }
  } else if (artist && title.toLowerCase().startsWith(`${artist.toLowerCase()} - `)) {
    title = title.slice(artist.length + 3).trim();
  }
  title = title.replace(/\s{2,}/g, " ").trim();
  artist = artist.replace(/\s{2,}/g, " ").trim();
  return {
    title: title || rawTitle.trim(),
    artist: artist || rawArtist.trim()
  };
}
function estimateSyllables(word) {
  const cleaned = word.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!cleaned) return 1;
  if (cleaned.length <= 3) return 1;
  const trimmed = cleaned.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}
function interpolateWords(text, startTime, endTime) {
  const rawTokens = text.trim().split(/\s+/).filter(Boolean);
  if (rawTokens.length === 0) return [];
  const duration = Math.max(0.4, endTime - startTime);
  const weights = rawTokens.map((token) => {
    const syllables = estimateSyllables(token);
    const pauseBonus = /[,;:.!?—]$/.test(token) ? 0.45 : 0;
    return syllables + 0.35 + pauseBonus;
  });
  const totalWeight = weights.reduce((sum, w) => sum + w, 0) || rawTokens.length;
  let cursor = startTime;
  return rawTokens.map((token, idx) => {
    const slice = weights[idx] / totalWeight * duration;
    const wordStart = cursor;
    const wordEnd = idx === rawTokens.length - 1 ? startTime + duration : cursor + slice;
    cursor = wordEnd;
    return {
      text: token,
      start: Number(wordStart.toFixed(3)),
      end: Number(Math.max(wordStart + 0.08, wordEnd).toFixed(3))
    };
  });
}
function assignOverlapLanes(lines) {
  const sorted = [...lines].sort((a, b) => a.time - b.time || a.endTime - b.endTime);
  const speakerToLane = /* @__PURE__ */ new Map();
  const laneEndTimes = [];
  let maxLane = 0;
  const assigned = sorted.map((line) => {
    let lane = 0;
    if (line.speaker) {
      const normalized = line.speaker.toLowerCase();
      if (!speakerToLane.has(normalized)) {
        speakerToLane.set(normalized, speakerToLane.size % 3);
      }
      lane = speakerToLane.get(normalized);
    } else {
      const freeIndex = laneEndTimes.findIndex((endT) => endT <= line.time + 0.05);
      if (freeIndex !== -1) {
        lane = freeIndex;
      } else {
        lane = Math.min(2, laneEndTimes.length);
      }
    }
    laneEndTimes[lane] = Math.max(laneEndTimes[lane] || 0, line.endTime);
    if (lane > maxLane) maxLane = lane;
    return {
      ...line,
      lane
    };
  });
  return {
    lines: assigned,
    hasDuetLanes: maxLane > 0
  };
}
function parseLyricsfileYaml(raw) {
  if (!/^\s*(?:lyrics|lines)\s*:/m.test(raw) && !raw.includes("words:")) {
    return null;
  }
  const lines = [];
  const rawRows = raw.split(/\r?\n/);
  let currentLine = null;
  let inWords = false;
  let currentWord = null;
  const flushWord = () => {
    if (currentLine && currentWord && currentWord.text) {
      const start = typeof currentWord.start === "number" ? currentWord.start : currentLine.time;
      const end = typeof currentWord.end === "number" ? currentWord.end : start + 0.3;
      currentLine.words.push({
        text: currentWord.text,
        start,
        end: Math.max(start + 0.06, end)
      });
    }
    currentWord = null;
  };
  const flushLine = () => {
    flushWord();
    if (!currentLine) return;
    const text = currentLine.text.trim() || currentLine.words.map((w) => w.text).join(" ").trim();
    if (text) {
      const start = currentLine.time > 0 ? currentLine.time : currentLine.words[0]?.start ?? 0;
      const end = currentLine.endTime > start ? currentLine.endTime : currentLine.words[currentLine.words.length - 1]?.end ?? start + 3.2;
      const words = currentLine.words.length > 0 ? currentLine.words : interpolateWords(text, start, end);
      lines.push({
        time: start,
        endTime: end,
        text,
        speaker: currentLine.speaker,
        words,
        isInterpolated: currentLine.words.length === 0
      });
    }
    currentLine = null;
    inWords = false;
  };
  const parseTimestamp = (value) => {
    const clean = value.replace(/["']/g, "").trim();
    const numeric = Number(clean);
    if (Number.isFinite(numeric)) {
      return numeric > 1e3 ? numeric / 1e3 : numeric;
    }
    const mmss = clean.match(/^(\d+):(\d+(?:\.\d+)?)$/);
    if (mmss) {
      return Number(mmss[1]) * 60 + Number(mmss[2]);
    }
    return null;
  };
  for (const row of rawRows) {
    const trimmed = row.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed === "---") continue;
    if (/^-\s*(?:text|start|time|speaker|voice)\s*:/.test(trimmed)) {
      const indent = row.search(/\S/);
      if (inWords && indent >= 6) {
        flushWord();
        currentWord = {};
      } else {
        flushLine();
        currentLine = { time: 0, endTime: 0, text: "", words: [] };
      }
      const afterDash = trimmed.slice(1).trim();
      const kv2 = afterDash.match(/^([a-zA-Z_]+)\s*:\s*(.*)$/);
      if (kv2) {
        const [, k, vRaw] = kv2;
        const v = vRaw.replace(/^["']|["']$/g, "").trim();
        if (currentWord) {
          if (k === "text" || k === "word") currentWord.text = v;
          if (k === "start" || k === "time") currentWord.start = parseTimestamp(v) ?? void 0;
          if (k === "end") currentWord.end = parseTimestamp(v) ?? void 0;
        } else if (currentLine) {
          if (k === "text") currentLine.text = v;
          if (k === "speaker" || k === "voice") currentLine.speaker = v;
          if (k === "start" || k === "time") currentLine.time = parseTimestamp(v) ?? 0;
          if (k === "end") currentLine.endTime = parseTimestamp(v) ?? 0;
        }
      }
      continue;
    }
    if (!currentLine) continue;
    if (/^words\s*:/.test(trimmed)) {
      inWords = true;
      continue;
    }
    if (inWords && trimmed.startsWith("-")) {
      flushWord();
      currentWord = {};
      const afterDash = trimmed.slice(1).trim();
      const kv2 = afterDash.match(/^([a-zA-Z_]+)\s*:\s*(.*)$/);
      if (kv2) {
        const [, k, vRaw] = kv2;
        const v = vRaw.replace(/^["']|["']$/g, "").trim();
        if (k === "text" || k === "word") currentWord.text = v;
        if (k === "start" || k === "time") currentWord.start = parseTimestamp(v) ?? void 0;
        if (k === "end") currentWord.end = parseTimestamp(v) ?? void 0;
      }
      continue;
    }
    const kv = trimmed.match(/^([a-zA-Z_]+)\s*:\s*(.*)$/);
    if (kv) {
      const [, k, vRaw] = kv;
      const v = vRaw.replace(/^["']|["']$/g, "").trim();
      if (currentWord && inWords) {
        if (k === "text" || k === "word") currentWord.text = v;
        if (k === "start" || k === "time") currentWord.start = parseTimestamp(v) ?? void 0;
        if (k === "end") currentWord.end = parseTimestamp(v) ?? void 0;
      } else {
        if (k === "text") currentLine.text = v;
        if (k === "speaker" || k === "voice") currentLine.speaker = v;
        if (k === "start" || k === "time") currentLine.time = parseTimestamp(v) ?? 0;
        if (k === "end") currentLine.endTime = parseTimestamp(v) ?? 0;
      }
    }
  }
  flushLine();
  return lines.length > 0 ? lines : null;
}
function parseLrc(raw, trackDuration) {
  const entries = [];
  let foundEnhanced = false;
  const lineTagRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  const wordTagRegex = /<(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?>\s*([^<]+)/g;
  for (const rawLine of raw.split(/\r?\n/)) {
    const timestamps = [];
    lineTagRegex.lastIndex = 0;
    let m;
    while ((m = lineTagRegex.exec(rawLine)) !== null) {
      const mins = Number(m[1]);
      const secs = Number(m[2]);
      const fracStr = m[3] || "0";
      const frac = Number(fracStr) / Math.pow(10, fracStr.length);
      timestamps.push(mins * 60 + secs + frac);
    }
    if (timestamps.length === 0) continue;
    let body = rawLine.replace(lineTagRegex, "").trim();
    if (!body) continue;
    let speaker;
    const speakerMatch = body.match(/^(v\d+|[A-Za-z][A-Za-z0-9 ]{0,12}):\s+(.+)$/);
    if (speakerMatch && !body.includes("<")) {
      speaker = speakerMatch[1].trim();
      body = speakerMatch[2].trim();
    }
    let inlineWords;
    if (wordTagRegex.test(body)) {
      foundEnhanced = true;
      wordTagRegex.lastIndex = 0;
      const parsedWords = [];
      let wm;
      while ((wm = wordTagRegex.exec(body)) !== null) {
        const wMin = Number(wm[1]);
        const wSec = Number(wm[2]);
        const wFracStr = wm[3] || "0";
        const wFrac = Number(wFracStr) / Math.pow(10, wFracStr.length);
        const wordText = wm[4].trim();
        if (wordText) {
          parsedWords.push({ start: wMin * 60 + wSec + wFrac, text: wordText });
        }
      }
      if (parsedWords.length > 0) {
        inlineWords = parsedWords.map((w, idx) => {
          const nextStart = parsedWords[idx + 1]?.start ?? w.start + 0.55;
          return {
            text: w.text,
            start: Number(w.start.toFixed(3)),
            end: Number(Math.max(w.start + 0.08, nextStart).toFixed(3))
          };
        });
        body = inlineWords.map((w) => w.text).join(" ");
      }
    }
    for (const time of timestamps) {
      entries.push({ time, rawText: body, speaker, inlineWords });
    }
  }
  entries.sort((a, b) => a.time - b.time);
  const lines = entries.map((entry, idx) => {
    const nextTime = entries[idx + 1]?.time;
    const fallbackEnd = trackDuration > entry.time ? Math.min(trackDuration, entry.time + 5) : entry.time + 3.8;
    const endTime = nextTime && nextTime > entry.time ? Math.min(nextTime, entry.time + 7.5) : fallbackEnd;
    const hasInline = Boolean(entry.inlineWords && entry.inlineWords.length > 0);
    const words = hasInline ? entry.inlineWords : interpolateWords(entry.rawText, entry.time, endTime);
    return {
      time: Number(entry.time.toFixed(3)),
      endTime: Number(endTime.toFixed(3)),
      text: entry.rawText,
      speaker: entry.speaker,
      words,
      isInterpolated: !hasInline
    };
  });
  return { lines, enhanced: foundEnhanced };
}
function parsePlainLyrics(raw, trackDuration) {
  const rows = raw.split(/\r?\n/).map((r) => r.trim()).filter(Boolean);
  if (rows.length === 0) return [];
  const duration = Math.max(rows.length * 3, trackDuration > 15 ? trackDuration * 0.9 : rows.length * 3.5);
  const step = duration / rows.length;
  return rows.map((text, idx) => {
    const start = idx * step;
    const end = start + Math.max(1.8, step * 0.92);
    return {
      time: Number(start.toFixed(3)),
      endTime: Number(end.toFixed(3)),
      text,
      words: interpolateWords(text, start, end),
      isInterpolated: true
    };
  });
}
var LyricsClient = class {
  cache = /* @__PURE__ */ new Map();
  cacheKey(title, artist, duration) {
    return `${artist.toLowerCase()}::${title.toLowerCase()}::${Math.round(duration || 0)}`;
  }
  async fetchLrcLibJson(url) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS4);
    try {
      const res = await safeFetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "GlassnotePlayer/1.0 (https://lrclib.net)"
        },
        signal: controller.signal
      });
      clearTimeout(timeout);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      clearTimeout(timeout);
      return null;
    }
  }
  buildResult(record, cleanedTitle, cleanedArtist, duration) {
    const effectiveDuration = record.duration || duration || 180;
    if (record.syncedLyrics && record.syncedLyrics.trim()) {
      const yamlLines = parseLyricsfileYaml(record.syncedLyrics);
      if (yamlLines && yamlLines.length > 0) {
        const laned = assignOverlapLanes(yamlLines);
        return {
          lines: laned.lines,
          source: "lrclib-yaml",
          hasDuetLanes: laned.hasDuetLanes,
          cleanedTitle,
          cleanedArtist,
          cached: false
        };
      }
      const parsed = parseLrc(record.syncedLyrics, effectiveDuration);
      if (parsed.lines.length > 0) {
        const laned = assignOverlapLanes(parsed.lines);
        return {
          lines: laned.lines,
          source: parsed.enhanced ? "lrclib-enhanced" : "lrclib-lrc",
          hasDuetLanes: laned.hasDuetLanes,
          cleanedTitle,
          cleanedArtist,
          cached: false
        };
      }
    }
    if (record.plainLyrics && record.plainLyrics.trim()) {
      const plainLines = parsePlainLyrics(record.plainLyrics, effectiveDuration);
      if (plainLines.length > 0) {
        const laned = assignOverlapLanes(plainLines);
        return {
          lines: laned.lines,
          source: "lrclib-plain",
          hasDuetLanes: false,
          cleanedTitle,
          cleanedArtist,
          cached: false
        };
      }
    }
    return null;
  }
  async getLyrics(rawTitle, rawArtist, rawDuration = 0) {
    const cleaned = cleanTrackMetadata(rawTitle, rawArtist);
    const key = this.cacheKey(cleaned.title, cleaned.artist, rawDuration);
    const existing = this.cache.get(key);
    if (existing && existing.expiresAt > Date.now()) {
      return { ...existing.value, cached: true };
    }
    const params = new URLSearchParams({
      track_name: cleaned.title,
      artist_name: cleaned.artist
    });
    if (rawDuration > 5) {
      params.set("duration", String(Math.round(rawDuration)));
    }
    const exact = await this.fetchLrcLibJson(`${LRCLIB_BASE}/get?${params.toString()}`);
    if (exact) {
      const built = this.buildResult(exact, cleaned.title, cleaned.artist, rawDuration);
      if (built) {
        this.cache.set(key, { value: built, expiresAt: Date.now() + CACHE_TTL_MS });
        return built;
      }
    }
    const searchQuery = [cleaned.artist, cleaned.title].filter(Boolean).join(" ");
    const results = await this.fetchLrcLibJson(
      `${LRCLIB_BASE}/search?q=${encodeURIComponent(searchQuery)}`
    );
    if (Array.isArray(results) && results.length > 0) {
      const sorted = [...results].sort((a, b) => {
        const aSync = a.syncedLyrics ? 100 : a.plainLyrics ? 10 : 0;
        const bSync = b.syncedLyrics ? 100 : b.plainLyrics ? 10 : 0;
        const aDurDiff = rawDuration > 5 && a.duration ? Math.abs(a.duration - rawDuration) : 15;
        const bDurDiff = rawDuration > 5 && b.duration ? Math.abs(b.duration - rawDuration) : 15;
        return bSync - bDurDiff - (aSync - aDurDiff);
      });
      for (const candidate of sorted.slice(0, 3)) {
        const built = this.buildResult(candidate, cleaned.title, cleaned.artist, rawDuration);
        if (built) {
          this.cache.set(key, { value: built, expiresAt: Date.now() + CACHE_TTL_MS });
          return built;
        }
      }
    }
    if (cleaned.title && cleaned.title !== searchQuery) {
      const titleResults = await this.fetchLrcLibJson(
        `${LRCLIB_BASE}/search?track_name=${encodeURIComponent(cleaned.title)}`
      );
      if (Array.isArray(titleResults) && titleResults.length > 0) {
        const synced = titleResults.find((r) => Boolean(r.syncedLyrics)) || titleResults[0];
        const built = this.buildResult(synced, cleaned.title, cleaned.artist, rawDuration);
        if (built) {
          this.cache.set(key, { value: built, expiresAt: Date.now() + CACHE_TTL_MS });
          return built;
        }
      }
    }
    const empty = {
      lines: [],
      source: "none",
      hasDuetLanes: false,
      cleanedTitle: cleaned.title,
      cleanedArtist: cleaned.artist,
      cached: false
    };
    this.cache.set(key, { value: empty, expiresAt: Date.now() + 15 * 60 * 1e3 });
    return empty;
  }
};
var lyricsClient = new LyricsClient();

// server.ts
var import_node_stream2 = require("node:stream");
var app = (0, import_express.default)();
var PORT = 3e3;
app.use(import_express.default.json({ limit: "1mb" }));
var getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is missing.");
  }
  return new import_genai.GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
};
app.get("/api/proxy", handleAudioProxy);
app.head("/api/proxy", handleAudioProxy);
app.get("/api/audius/trending", async (req, res) => {
  try {
    const genre = typeof req.query.genre === "string" ? req.query.genre : void 0;
    const limit = typeof req.query.limit === "string" ? Number(req.query.limit) : 24;
    const result = await audiusClient.getTrending(genre, Number.isFinite(limit) ? limit : 24);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Audius trending request failed.";
    res.status(502).json({ error: message, tracks: [] });
  }
});
app.get("/api/audius/search", async (req, res) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!q) {
      return res.json({ tracks: [], host: "" });
    }
    const limit = typeof req.query.limit === "string" ? Number(req.query.limit) : 20;
    const result = await audiusClient.searchTracks(q, Number.isFinite(limit) ? limit : 20);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Audius search failed.";
    res.status(502).json({ error: message, tracks: [] });
  }
});
app.get("/api/audius/stream/:id", async (req, res) => {
  try {
    const proxied = await audiusClient.getTrackStreamUrl(req.params.id);
    res.redirect(302, proxied);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unable to resolve Audius stream.";
    res.status(400).json({ error: message });
  }
});
app.get("/api/youtube/trending", async (req, res) => {
  try {
    const category = typeof req.query.category === "string" ? req.query.category : "All";
    const limit = typeof req.query.limit === "string" ? Number(req.query.limit) : 20;
    const result = await youtubeClient.getTrending(category, Number.isFinite(limit) ? limit : 20);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "YouTube trending failed.";
    res.status(502).json({ error: message, tracks: [] });
  }
});
app.get("/api/youtube/search", async (req, res) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!q) {
      return res.json({ tracks: [], resolver: "piped" });
    }
    const limit = typeof req.query.limit === "string" ? Number(req.query.limit) : 15;
    const result = await youtubeClient.search(q, Number.isFinite(limit) ? limit : 15);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "YouTube search failed.";
    res.status(502).json({ error: message, tracks: [] });
  }
});
app.get("/api/youtube/stream/:id", async (req, res) => {
  const controller = new AbortController();
  const onClose = () => controller.abort();
  req.on("close", onClose);
  try {
    const resolved = await youtubeClient.resolveAudioStream(req.params.id);
    if (req.query.mode === "json") {
      res.json({
        streamUrl: `/api/proxy?url=${encodeURIComponent(resolved.rawUrl)}`,
        resolver: resolved.resolver,
        cached: resolved.cached
      });
      return;
    }
    const headers = {
      "User-Agent": "GlassnoteAudioProxy/1.0",
      Accept: "audio/*,*/*;q=0.8"
    };
    const sanitizedRange = sanitizeRangeHeader(
      typeof req.headers.range === "string" ? req.headers.range : void 0
    );
    if (sanitizedRange) {
      headers.Range = sanitizedRange;
    }
    const upstream = await safeFetch(
      resolved.rawUrl,
      { method: "GET", headers, signal: controller.signal },
      { requireMediaType: true }
    );
    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status).json({ error: `Upstream audio returned ${upstream.status}.` });
      return;
    }
    res.status(upstream.status);
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "audio/mp4");
    res.setHeader("Accept-Ranges", upstream.headers.get("accept-ranges") || "bytes");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Stream-Resolver", resolved.resolver);
    const contentLength = upstream.headers.get("content-length");
    if (contentLength) res.setHeader("Content-Length", contentLength);
    const contentRange = upstream.headers.get("content-range");
    if (contentRange) res.setHeader("Content-Range", contentRange);
    if (!upstream.body) {
      res.end();
      return;
    }
    const stream = import_node_stream2.Readable.fromWeb(upstream.body);
    stream.on("error", () => {
      if (!res.headersSent) res.status(502).json({ error: "Audio stream interrupted." });
      else res.end();
    });
    stream.pipe(res);
  } catch (err) {
    if (controller.signal.aborted && req.destroyed) return;
    const message = err instanceof Error ? err.message : "YouTube stream resolution failed.";
    if (!res.headersSent) {
      const isBadId = message.includes("Invalid YouTube video ID");
      res.status(isBadId ? 400 : 502).json({ error: message });
    }
  } finally {
    req.off("close", onClose);
  }
});
app.get("/api/search", async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const source = typeof req.query.source === "string" ? req.query.source : "all";
  if (!q) {
    return res.json({ tracks: [], audiusCount: 0, youtubeCount: 0, youtubeResolver: "piped" });
  }
  const [audiusResult, youtubeResult] = await Promise.allSettled([
    source === "youtube" ? Promise.resolve({ tracks: [], host: "" }) : audiusClient.searchTracks(q, 16),
    source === "audius" ? Promise.resolve({ tracks: [], resolver: "piped" }) : youtubeClient.search(q, 12)
  ]);
  const audiusTracks = audiusResult.status === "fulfilled" ? audiusResult.value.tracks : [];
  const youtubeTracks = youtubeResult.status === "fulfilled" ? youtubeResult.value.tracks : [];
  const youtubeResolver = youtubeResult.status === "fulfilled" ? youtubeResult.value.resolver : "piped";
  const merged = [];
  const maxLen = Math.max(audiusTracks.length, youtubeTracks.length);
  for (let i = 0; i < maxLen; i++) {
    if (audiusTracks[i]) merged.push(audiusTracks[i]);
    if (youtubeTracks[i]) merged.push(youtubeTracks[i]);
  }
  res.json({
    tracks: source === "audius" ? audiusTracks : source === "youtube" ? youtubeTracks : merged,
    audiusCount: audiusTracks.length,
    youtubeCount: youtubeTracks.length,
    youtubeResolver
  });
});
app.post("/api/lyrics", async (req, res) => {
  try {
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const artist = typeof req.body?.artist === "string" ? req.body.artist.trim() : "";
    const duration = typeof req.body?.duration === "number" ? req.body.duration : 0;
    if (!title) {
      return res.status(400).json({ error: "Track title is required." });
    }
    const result = await lyricsClient.getLyrics(title, artist, duration);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Lyrics lookup failed.";
    res.status(502).json({ error: message, lines: [], source: "none", hasDuetLanes: false });
  }
});
app.get("/api/engine/status", async (_req, res) => {
  await youtubeClient.checkYtDlp();
  res.json({
    youtube: youtubeClient.getStatus(),
    audius: { mode: "rest-v1-failover" },
    lyrics: { mode: "lrclib-multi-tier" },
    proxy: { scheme: "https-only", ipFilter: "private-loopback-blocked", rangeSanitization: true }
  });
});
app.post("/api/gemini/trivia", async (req, res) => {
  try {
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const artist = typeof req.body?.artist === "string" ? req.body.artist.trim() : "";
    if (!title || !artist) {
      return res.status(400).json({ error: "Title and artist are required." });
    }
    const cleaned = cleanTrackMetadata(title, artist);
    const ai = getAiClient();
    const prompt = `Tell me 3 fascinating, short, and obscure facts about the song "${cleaned.title}" by "${cleaned.artist}". Keep it under 100 words. Return plain text only.`;
    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: prompt
    });
    res.json({ text: response.text || "Could not generate trivia." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to generate trivia.";
    console.error("Gemini Trivia Error:", message);
    res.status(500).json({ error: message });
  }
});
app.post("/api/gemini/lyrics", async (req, res) => {
  try {
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const artist = typeof req.body?.artist === "string" ? req.body.artist.trim() : "";
    const duration = typeof req.body?.duration === "number" ? req.body.duration : 180;
    if (!title || !artist) {
      return res.status(400).json({ error: "Title and artist are required." });
    }
    const cleaned = cleanTrackMetadata(title, artist);
    const ai = getAiClient();
    const songDuration = Math.round(duration || 180);
    const prompt = `Provide synced lyrics for the song "${cleaned.title}" by "${cleaned.artist}".
The song duration is approximately ${songDuration} seconds.
Return a JSON array of objects, each with "time" (number in seconds) and "text" (string).
Distribute the lines smoothly across ${songDuration} seconds.`;
    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: import_genai.Type.ARRAY,
          items: {
            type: import_genai.Type.OBJECT,
            properties: {
              time: { type: import_genai.Type.NUMBER, description: "Start time of the lyric line in seconds" },
              text: { type: import_genai.Type.STRING, description: "Lyric text" }
            },
            required: ["time", "text"]
          }
        }
      }
    });
    if (!response.text) {
      return res.json({ lyrics: [], lines: [], source: "none" });
    }
    const rawLyrics = JSON.parse(response.text);
    const enriched = rawLyrics.map((entry, idx) => {
      const nextTime = rawLyrics[idx + 1]?.time;
      const endTime = nextTime && nextTime > entry.time ? Math.min(nextTime, entry.time + 7) : entry.time + 3.8;
      return {
        time: entry.time,
        endTime,
        text: entry.text,
        words: interpolateWords(entry.text, entry.time, endTime),
        isInterpolated: true
      };
    });
    const laned = assignOverlapLanes(enriched);
    res.json({
      lyrics: rawLyrics,
      lines: laned.lines,
      source: "ai-fallback",
      hasDuetLanes: laned.hasDuetLanes,
      cleanedTitle: cleaned.title,
      cleanedArtist: cleaned.artist
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch lyrics.";
    console.error("Gemini Lyrics Error:", message);
    res.status(500).json({ error: message });
  }
});
app.post("/api/gemini/dj-intro", async (req, res) => {
  try {
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const artist = typeof req.body?.artist === "string" ? req.body.artist.trim() : "";
    if (!title || !artist) {
      return res.status(400).json({ error: "Title and artist are required." });
    }
    const cleaned = cleanTrackMetadata(title, artist);
    const ai = getAiClient();
    const scriptPrompt = `You are a charismatic radio DJ. Write a very short, high-energy, 1-sentence intro (max 15 words) for the song "${cleaned.title}" by "${cleaned.artist}". Do not include quotes.`;
    const textResponse = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: scriptPrompt
    });
    const script = textResponse.text;
    if (!script) {
      return res.status(500).json({ error: "No DJ script generated." });
    }
    let audioData;
    try {
      const ttsResponse = await ai.models.generateContent({
        model: "gemini-3.1-flash-tts-preview",
        contents: [{ parts: [{ text: script }] }],
        config: {
          responseModalities: [import_genai.Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: "Fenrir" }
            }
          }
        }
      });
      audioData = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    } catch {
    }
    res.json({ text: script, audioData });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to generate DJ intro.";
    console.error("Gemini DJ Error:", message);
    res.status(500).json({ error: message });
  }
});
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path.default.join(process.cwd(), "dist");
    app.use(import_express.default.static(distPath));
    app.get("*all", (_req, res) => {
      res.sendFile(import_path.default.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}
startServer();
//# sourceMappingURL=server.cjs.map
