package com.nebula.player.data

import com.nebula.player.BuildConfig
import com.nebula.player.model.Track
import com.nebula.player.model.TrackSource
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

/**
 * Native YouTube search & trending repository using public Piped API failover
 * plus the NEBULA API backend as a resilient fallback.
 */
class YouTubeRepository {
    private fun extractVideoId(rawUrlOrId: String): String? {
        val candidate = rawUrlOrId
            .removePrefix("youtube:")
            .substringAfter("v=", rawUrlOrId.removePrefix("youtube:"))
            .substringBefore("&")
            .substringAfterLast("/")
            .trim()
        return candidate.takeIf { Track.YOUTUBE_ID_REGEX.matches(it) }
    }

    private fun parsePipedItems(items: JSONArray, limit: Int): List<Track> {
        val results = mutableListOf<Track>()
        for (i in 0 until items.length()) {
            if (results.size >= limit) break
            val item = items.optJSONObject(i) ?: continue
            val type = item.optString("type")
            if (type.isNotBlank() && type != "stream") continue
            val videoId = extractVideoId(item.optString("url")) ?: continue
            val title = item.optString("title").trim()
            if (title.isBlank()) continue
            val artist = item.optString("uploaderName").ifBlank { "YouTube Music" }
            val duration = item.optDouble("duration", 0.0).coerceAtLeast(0.0)
            val views = item.optLong("views", 0L).coerceAtLeast(0L)
            results.add(
                Track(
                    id = "youtube:$videoId",
                    source = TrackSource.YOUTUBE,
                    title = title,
                    artist = artist,
                    album = "YouTube",
                    url = "https://www.youtube.com/watch?v=$videoId",
                    artworkUrl = "https://i.ytimg.com/vi/$videoId/hqdefault.jpg",
                    duration = duration,
                    playCount = views,
                    isLiked = false
                )
            )
        }
        return results
    }

    private fun searchViaPiped(query: String, limit: Int): List<Track> {
        val encoded = URLEncoder.encode(query, "UTF-8")
        for (instance in PIPED_INSTANCES) {
            for (filter in listOf("music_songs", "videos")) {
                try {
                    val raw = HttpClientProvider.getJson("$instance/search?q=$encoded&filter=$filter")
                    val items = JSONObject(raw).optJSONArray("items") ?: JSONArray()
                    val parsed = parsePipedItems(items, limit)
                    if (parsed.isNotEmpty()) return parsed
                } catch (_: Exception) {
                    // Fail over to next filter/instance
                }
            }
        }
        return emptyList()
    }

    private fun parseBackendTracks(raw: String): List<Track> {
        val arr = JSONObject(raw).optJSONArray("tracks") ?: JSONArray()
        return buildList {
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val videoId = extractVideoId(o.optString("id")) ?: continue
                val title = o.optString("title").trim()
                if (title.isBlank()) continue
                add(
                    Track(
                        id = "youtube:$videoId",
                        source = TrackSource.YOUTUBE,
                        title = title,
                        artist = o.optString("artist", "YouTube"),
                        album = o.optString("album", "YouTube"),
                        url = "https://www.youtube.com/watch?v=$videoId",
                        artworkUrl = o.optString("artworkUrl")
                            .takeIf { it.startsWith("https://") }
                            ?: "https://i.ytimg.com/vi/$videoId/hqdefault.jpg",
                        duration = o.optDouble("duration", 0.0),
                        playCount = o.optLong("playCount", 0L),
                        isLiked = false
                    )
                )
            }
        }
    }

    suspend fun searchTracks(query: String, limit: Int = 18): List<Track> = withContext(Dispatchers.IO) {
        val clean = query.trim()
        if (clean.isEmpty()) return@withContext emptyList()
        val piped = searchViaPiped(clean, limit)
        if (piped.isNotEmpty()) return@withContext piped

        val apiBase = BuildConfig.NEBULA_API_BASE.trimEnd('/')
        if (apiBase.startsWith("https://")) {
            try {
                val encoded = URLEncoder.encode(clean, "UTF-8")
                val raw = HttpClientProvider.getJson("$apiBase/api/youtube/search?q=$encoded&limit=$limit")
                val backend = parseBackendTracks(raw)
                if (backend.isNotEmpty()) return@withContext backend
            } catch (_: Exception) {
                // ignore
            }
        }
        emptyList()
    }

    suspend fun getTrending(category: String = "All", limit: Int = 16): List<Track> = withContext(Dispatchers.IO) {
        val query = CATEGORY_QUERIES[category] ?: "$category top songs"
        val piped = searchViaPiped(query, limit)
        if (piped.isNotEmpty()) return@withContext piped

        val apiBase = BuildConfig.NEBULA_API_BASE.trimEnd('/')
        if (apiBase.startsWith("https://")) {
            try {
                val encoded = URLEncoder.encode(category, "UTF-8")
                val raw = HttpClientProvider.getJson("$apiBase/api/youtube/trending?category=$encoded&limit=$limit")
                val backend = parseBackendTracks(raw)
                if (backend.isNotEmpty()) return@withContext backend
            } catch (_: Exception) {
                // ignore
            }
        }
        emptyList()
    }

    companion object {
        private val PIPED_INSTANCES = listOf(
            "https://api.piped.private.coffee",
            "https://pipedapi.kavin.rocks",
            "https://pipedapi.tokhmi.xyz"
        )

        private val CATEGORY_QUERIES = mapOf(
            "All" to "trending music hits 2025",
            "Hindi" to "latest hindi songs hits",
            "Pop" to "top pop songs official audio",
            "Hip-Hop" to "top hip hop songs official audio",
            "Lo-Fi" to "lofi chill beats study music",
            "Electronic" to "electronic dance music hits",
            "Indie" to "indian indie acoustic songs",
            "Punjabi" to "latest punjabi hit songs"
        )
    }
}
