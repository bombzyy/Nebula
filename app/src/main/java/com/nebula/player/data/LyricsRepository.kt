package com.nebula.player.data

import com.nebula.player.model.LyricLine
import com.nebula.player.model.LyricWord
import com.nebula.player.model.LyricsMeta
import com.nebula.player.model.LyricsResult
import com.nebula.player.model.LyricsSource
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import kotlin.math.max

/**
 * Multi-tier native LRCLIB lyrics client with:
 * - YouTube title noise cleaning
 * - Enhanced (<mm:ss.xx>) word-synced LRC parsing
 * - Standard LRC parsing with syllable-weighted word interpolation
 * - Overlapping duet lane assignment
 * - 12-hour in-memory cache
 */
class LyricsRepository {
    private data class CacheEntry(val result: LyricsResult, val savedAt: Long)

    private val cache = object : LinkedHashMap<String, CacheEntry>(64, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, CacheEntry>?): Boolean {
            return size > 120
        }
    }

    fun cleanTrackMetadata(rawTitle: String, rawArtist: String): Pair<String, String> {
        var title = rawTitle
        var artist = rawArtist
            .replace(Regex("\\s*-\\s*Topic$", RegexOption.IGNORE_CASE), "")
            .replace(Regex("\\bVEVO\\b", RegexOption.IGNORE_CASE), "")
            .trim()

        val noisePatterns = listOf(
            Regex("\\((?:official\\s*)?(?:music\\s*)?(?:video|audio|lyric(?:s)?|visualizer|mv|hd|4k|8k|remastered|live|explicit|clean|prod\\.[^)]*)\\)", RegexOption.IGNORE_CASE),
            Regex("\\[(?:official\\s*)?(?:music\\s*)?(?:video|audio|lyric(?:s)?|visualizer|mv|hd|4k|8k|remastered|live|explicit|clean|prod\\.[^]]*)\\]", RegexOption.IGNORE_CASE),
            Regex("\\s*[|•·]\\s*(?:official|lyrics|audio|video|hd|4k).*$", RegexOption.IGNORE_CASE),
            Regex("\\s+(?:ft\\.|feat\\.|featuring)\\s+[^()\\[]+$", RegexOption.IGNORE_CASE)
        )
        for (regex in noisePatterns) {
            title = title.replace(regex, " ")
        }
        title = title.replace(Regex("\\s{2,}"), " ").trim()

        if (title.contains(" - ")) {
            val parts = title.split(" - ", limit = 2)
            if (parts[0].trim().length in 2..40 && parts[1].trim().length >= 2) {
                if (artist.isBlank() || artist.equals("YouTube", true) || artist.equals("YouTube Music", true)) {
                    artist = parts[0].trim()
                }
                title = parts[1].trim()
            }
        }
        return title.ifBlank { rawTitle.trim() } to artist.trim()
    }

    private fun countSyllables(word: String): Double {
        val clean = word.lowercase().replace(Regex("[^a-z]"), "")
        if (clean.isEmpty()) return 1.0
        val vowelGroups = Regex("[aeiouy]+").findAll(clean).count()
        var count = max(1, vowelGroups).toDouble()
        if (clean.endsWith("e") && count > 1.0) count -= 0.4
        if (word.endsWith(",") || word.endsWith(";") || word.endsWith(".")) count += 0.5
        return max(0.8, count)
    }

    private fun interpolateWords(text: String, start: Double, end: Double): List<LyricWord> {
        val tokens = text.split(Regex("\\s+")).filter { it.isNotBlank() }
        if (tokens.isEmpty()) return emptyList()
        val duration = max(0.4, end - start)
        val weights = tokens.map(::countSyllables)
        val totalWeight = weights.sum().coerceAtLeast(1.0)
        var cursor = start
        return tokens.mapIndexed { idx, token ->
            val slice = duration * (weights[idx] / totalWeight)
            val wordEnd = if (idx == tokens.lastIndex) end else cursor + slice
            val w = LyricWord(token, cursor, wordEnd)
            cursor = wordEnd
            w
        }
    }

    private fun assignOverlapLanes(lines: List<LyricLine>): Pair<List<LyricLine>, Boolean> {
        var hasDuet = false
        val laneEndTimes = mutableListOf<Double>()
        val assigned = lines.map { line ->
            val end = line.endTime ?: (line.time + 3.0)
            var lane = laneEndTimes.indexOfFirst { it <= line.time + 0.05 }
            if (lane == -1) {
                lane = laneEndTimes.size
                laneEndTimes.add(end)
            } else {
                laneEndTimes[lane] = end
            }
            if (lane > 0) hasDuet = true
            line.copy(lane = lane.coerceAtMost(1))
        }
        return assigned to hasDuet
    }

    private fun parseLrc(lrc: String, fallbackDuration: Double): Pair<List<LyricLine>, Boolean> {
        val lineRegex = Regex("^\\[(\\d{1,2}):(\\d{2})(?:[.:](\\d{1,3}))?](.*)$")
        val enhancedWordRegex = Regex("<(\\d{1,2}):(\\d{2})(?:[.:](\\d{1,3}))?>\\s*([^<]+)")
        var isEnhanced = false

        data class RawEntry(val time: Double, val text: String, val rawBody: String)
        val entries = mutableListOf<RawEntry>()

        for (rawLine in lrc.lines()) {
            val match = lineRegex.find(rawLine.trim()) ?: continue
            val min = match.groupValues[1].toDoubleOrNull() ?: 0.0
            val sec = match.groupValues[2].toDoubleOrNull() ?: 0.0
            val fracStr = match.groupValues[3]
            val frac = when (fracStr.length) {
                1 -> (fracStr.toDoubleOrNull() ?: 0.0) / 10.0
                2 -> (fracStr.toDoubleOrNull() ?: 0.0) / 100.0
                3 -> (fracStr.toDoubleOrNull() ?: 0.0) / 1000.0
                else -> 0.0
            }
            val body = match.groupValues[4].trim()
            if (body.isBlank()) continue
            val cleanText = body.replace(Regex("<\\d{1,2}:\\d{2}(?:[.:]\\d{1,3})?>\\s*"), "").trim()
            if (cleanText.isBlank()) continue
            entries.add(RawEntry(min * 60.0 + sec + frac, cleanText, body))
        }

        val sorted = entries.sortedBy { it.time }
        val lines = sorted.mapIndexed { idx, entry ->
            val nextTime = sorted.getOrNull(idx + 1)?.time
            val endTime = when {
                nextTime != null && nextTime > entry.time -> nextTime.coerceAtMost(entry.time + 7.5)
                fallbackDuration > entry.time -> fallbackDuration.coerceAtMost(entry.time + 5.0)
                else -> entry.time + 4.0
            }

            val wordMatches = enhancedWordRegex.findAll(entry.rawBody).toList()
            val words = if (wordMatches.isNotEmpty()) {
                isEnhanced = true
                wordMatches.mapIndexed { wi, wm ->
                    val wMin = wm.groupValues[1].toDoubleOrNull() ?: 0.0
                    val wSec = wm.groupValues[2].toDoubleOrNull() ?: 0.0
                    val wFracStr = wm.groupValues[3]
                    val wFrac = when (wFracStr.length) {
                        1 -> (wFracStr.toDoubleOrNull() ?: 0.0) / 10.0
                        2 -> (wFracStr.toDoubleOrNull() ?: 0.0) / 100.0
                        3 -> (wFracStr.toDoubleOrNull() ?: 0.0) / 1000.0
                        else -> 0.0
                    }
                    val wStart = wMin * 60.0 + wSec + wFrac
                    val wNext = wordMatches.getOrNull(wi + 1)?.let { nextM ->
                        val nm = nextM.groupValues[1].toDoubleOrNull() ?: 0.0
                        val ns = nextM.groupValues[2].toDoubleOrNull() ?: 0.0
                        nm * 60.0 + ns
                    } ?: endTime
                    LyricWord(wm.groupValues[4].trim(), wStart, max(wStart + 0.15, wNext))
                }
            } else {
                interpolateWords(entry.text, entry.time, endTime)
            }

            LyricLine(
                time = entry.time,
                endTime = endTime,
                text = entry.text,
                words = words,
                isInterpolated = wordMatches.isEmpty()
            )
        }
        return lines to isEnhanced
    }

    private fun parsePlain(plain: String, duration: Double): List<LyricLine> {
        val rawLines = plain.lines().map { it.trim() }.filter { it.isNotBlank() }
        if (rawLines.isEmpty()) return emptyList()
        val total = if (duration > 10.0) duration else rawLines.size * 3.5
        val step = (total / rawLines.size).coerceAtLeast(2.0)
        return rawLines.mapIndexed { idx, line ->
            val start = idx * step
            val end = start + step
            LyricLine(
                time = start,
                endTime = end,
                text = line,
                words = interpolateWords(line, start, end),
                isInterpolated = true
            )
        }
    }

    private fun extractFromRecord(
        obj: JSONObject,
        cleanedTitle: String,
        cleanedArtist: String,
        duration: Double
    ): LyricsResult? {
        val synced = obj.optString("syncedLyrics").trim()
        val plain = obj.optString("plainLyrics").trim()
        if (synced.isNotBlank()) {
            val (parsed, isEnhanced) = parseLrc(synced, duration)
            if (parsed.isNotEmpty()) {
                val (laned, hasDuet) = assignOverlapLanes(parsed)
                return LyricsResult(
                    lines = laned,
                    meta = LyricsMeta(
                        source = if (isEnhanced) LyricsSource.LRCLIB_ENHANCED else LyricsSource.LRCLIB_LRC,
                        hasDuetLanes = hasDuet,
                        cleanedTitle = cleanedTitle,
                        cleanedArtist = cleanedArtist
                    )
                )
            }
        }
        if (plain.isNotBlank()) {
            val lines = parsePlain(plain, duration)
            if (lines.isNotEmpty()) {
                return LyricsResult(
                    lines = lines,
                    meta = LyricsMeta(
                        source = LyricsSource.LRCLIB_PLAIN,
                        hasDuetLanes = false,
                        cleanedTitle = cleanedTitle,
                        cleanedArtist = cleanedArtist
                    )
                )
            }
        }
        return null
    }

    suspend fun fetchLyrics(
        rawTitle: String,
        rawArtist: String,
        duration: Double = 0.0,
        forceRefresh: Boolean = false
    ): LyricsResult = withContext(Dispatchers.IO) {
        val (cleanedTitle, cleanedArtist) = cleanTrackMetadata(rawTitle, rawArtist)
        val cacheKey = "${cleanedTitle.lowercase()}|${cleanedArtist.lowercase()}"

        if (!forceRefresh) {
            synchronized(cache) {
                val entry = cache[cacheKey]
                if (entry != null && System.currentTimeMillis() - entry.savedAt < CACHE_TTL_MS) {
                    return@withContext entry.result.copy(
                        meta = entry.result.meta.copy(cached = true)
                    )
                }
            }
        }

        val encTitle = URLEncoder.encode(cleanedTitle, "UTF-8")
        val encArtist = URLEncoder.encode(cleanedArtist, "UTF-8")

        // Tier 1: exact lookup
        try {
            val url = buildString {
                append("https://lrclib.net/api/get?track_name=")
                append(encTitle)
                if (cleanedArtist.isNotBlank()) {
                    append("&artist_name=")
                    append(encArtist)
                }
                if (duration > 10.0) {
                    append("&duration=")
                    append(duration.toInt())
                }
            }
            val raw = HttpClientProvider.getJson(url)
            val result = extractFromRecord(JSONObject(raw), cleanedTitle, cleanedArtist, duration)
            if (result != null) {
                synchronized(cache) { cache[cacheKey] = CacheEntry(result, System.currentTimeMillis()) }
                return@withContext result
            }
        } catch (_: Exception) {
            // Fall through to search
        }

        // Tier 2: fuzzy search
        try {
            val q = URLEncoder.encode("$cleanedTitle $cleanedArtist".trim(), "UTF-8")
            val raw = HttpClientProvider.getJson("https://lrclib.net/api/search?q=$q")
            val arr = JSONArray(raw)
            var fallbackResult: LyricsResult? = null
            for (i in 0 until arr.length()) {
                val candidate = extractFromRecord(arr.optJSONObject(i) ?: continue, cleanedTitle, cleanedArtist, duration)
                if (candidate != null) {
                    if (candidate.meta.source == LyricsSource.LRCLIB_ENHANCED ||
                        candidate.meta.source == LyricsSource.LRCLIB_LRC
                    ) {
                        synchronized(cache) { cache[cacheKey] = CacheEntry(candidate, System.currentTimeMillis()) }
                        return@withContext candidate
                    } else if (fallbackResult == null) {
                        fallbackResult = candidate
                    }
                }
            }
            if (fallbackResult != null) {
                synchronized(cache) { cache[cacheKey] = CacheEntry(fallbackResult, System.currentTimeMillis()) }
                return@withContext fallbackResult
            }
        } catch (_: Exception) {
            // return empty below
        }

        LyricsResult(
            lines = emptyList(),
            meta = LyricsMeta(
                source = LyricsSource.NONE,
                cleanedTitle = cleanedTitle,
                cleanedArtist = cleanedArtist
            )
        )
    }

    companion object {
        private const val CACHE_TTL_MS = 12 * 60 * 60 * 1000L
    }
}
