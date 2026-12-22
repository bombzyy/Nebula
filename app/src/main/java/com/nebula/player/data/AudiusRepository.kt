package com.nebula.player.data

import com.nebula.player.model.Track
import com.nebula.player.model.TrackSource
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

/**
 * Zero-key Audius REST v1 client with automatic discovery-host failover.
 */
class AudiusRepository {
    @Volatile
    private var cachedHost: String? = null
    @Volatile
    private var hostFetchedAt: Long = 0L

    private fun resolveDiscoveryHosts(): List<String> {
        val now = System.currentTimeMillis()
        val cached = cachedHost
        if (cached != null && now - hostFetchedAt < HOST_TTL_MS) {
            return listOf(cached) + FALLBACK_HOSTS.filter { it != cached }
        }
        return try {
            val body = HttpClientProvider.getJson("https://api.audius.co")
            val data = JSONObject(body).optJSONArray("data") ?: JSONArray()
            val discovered = buildList {
                for (i in 0 until data.length()) {
                    val host = data.optString(i).trimEnd('/')
                    if (host.startsWith("https://")) add(host)
                }
            }
            if (discovered.isNotEmpty()) {
                cachedHost = discovered.first()
                hostFetchedAt = now
                (discovered.take(4) + FALLBACK_HOSTS).distinct()
            } else {
                FALLBACK_HOSTS
            }
        } catch (_: Exception) {
            FALLBACK_HOSTS
        }
    }

    private fun fetchWithFailover(path: String): Pair<String, JSONArray> {
        val hosts = resolveDiscoveryHosts()
        var lastError: Exception? = null
        for (host in hosts) {
            try {
                val raw = HttpClientProvider.getJson("$host$path")
                val arr = JSONObject(raw).optJSONArray("data") ?: JSONArray()
                cachedHost = host
                hostFetchedAt = System.currentTimeMillis()
                return host to arr
            } catch (e: Exception) {
                lastError = e
            }
        }
        throw lastError ?: IllegalStateException("Audius discovery hosts unavailable")
    }

    private fun mapTrack(host: String, o: JSONObject): Track? {
        val id = o.optString("id").trim()
        if (id.isBlank()) return null
        val title = o.optString("title").ifBlank { "Untitled" }
        val user = o.optJSONObject("user")
        val artist = user?.optString("name")?.ifBlank { null }
            ?: user?.optString("handle")?.ifBlank { null }
            ?: "Unknown Artist"
        val artworkObj = o.optJSONObject("artwork")
        val artwork = artworkObj?.optString("480x480")?.ifBlank { null }
            ?: artworkObj?.optString("150x150")?.ifBlank { null }
            ?: artworkObj?.optString("1000x1000")?.ifBlank { null }
        val safeArtwork = artwork?.takeIf { it.startsWith("https://") }
        val streamUrl = "$host/v1/tracks/$id/stream?app_name=$APP_NAME"
        return Track(
            id = "audius:$id",
            source = TrackSource.AUDIUS,
            title = title,
            artist = artist,
            album = o.optString("mood").ifBlank { "Audius" },
            genre = o.optString("genre", ""),
            url = streamUrl,
            artworkUrl = safeArtwork,
            duration = o.optDouble("duration", 0.0),
            playCount = o.optLong("play_count", 0L),
            isLiked = false
        )
    }

    suspend fun getTrending(genre: String? = null, limit: Int = 20): List<Track> = withContext(Dispatchers.IO) {
        val genreParam = if (!genre.isNullOrBlank() && !genre.equals("All", ignoreCase = true)) {
            "&genre=${URLEncoder.encode(genre, "UTF-8")}"
        } else {
            ""
        }
        val (host, arr) = fetchWithFailover("/v1/tracks/trending?app_name=$APP_NAME&limit=$limit$genreParam")
        buildList {
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                mapTrack(host, obj)?.let(::add)
            }
        }
    }

    suspend fun searchTracks(query: String, limit: Int = 20): List<Track> = withContext(Dispatchers.IO) {
        val clean = query.trim()
        if (clean.isEmpty()) return@withContext emptyList()
        val encoded = URLEncoder.encode(clean, "UTF-8")
        val (host, arr) = fetchWithFailover("/v1/tracks/search?query=$encoded&app_name=$APP_NAME&limit=$limit")
        buildList {
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                mapTrack(host, obj)?.let(::add)
            }
        }
    }

    companion object {
        private const val APP_NAME = "NEBULA"
        private const val HOST_TTL_MS = 10 * 60 * 1000L
        private val FALLBACK_HOSTS = listOf(
            "https://discoveryprovider.audius.co",
            "https://discoveryprovider2.audius.co",
            "https://discoveryprovider3.audius.co"
        )
    }
}
