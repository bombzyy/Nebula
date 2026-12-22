package com.nebula.player.data

import android.content.Context
import com.nebula.player.model.AppSettings
import com.nebula.player.model.AppTheme
import com.nebula.player.model.EqualizerSettings
import com.nebula.player.model.PlayerThemeMode
import com.nebula.player.model.Track
import com.nebula.player.model.TrackSource
import org.json.JSONArray
import org.json.JSONObject

class PreferencesStore(context: Context) {
    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun loadSettings(): AppSettings {
        val raw = prefs.getString(KEY_SETTINGS, null) ?: return AppSettings()
        return try {
            val obj = JSONObject(raw)
            val eqObj = obj.optJSONObject("equalizer")
            AppSettings(
                theme = AppTheme.fromId(obj.optString("theme")),
                isLightMode = obj.optBoolean("isLightMode", false),
                crossfadeDuration = obj.optInt("crossfadeDuration", 2).coerceIn(0, 8),
                playerThemeMode = PlayerThemeMode.fromId(obj.optString("playerThemeMode")),
                adaptiveSaturation = obj.optInt("adaptiveSaturation", 65).coerceIn(0, 100),
                enableAmbientEffect = obj.optBoolean("enableAmbientEffect", true),
                equalizer = EqualizerSettings(
                    bass = eqObj?.optInt("bass", 0)?.coerceIn(-10, 10) ?: 0,
                    mid = eqObj?.optInt("mid", 0)?.coerceIn(-10, 10) ?: 0,
                    treble = eqObj?.optInt("treble", 0)?.coerceIn(-10, 10) ?: 0,
                    is3DMode = eqObj?.optBoolean("is3DMode", false) ?: false,
                    preset = eqObj?.optString("preset", "flat") ?: "flat"
                )
            )
        } catch (_: Exception) {
            AppSettings()
        }
    }

    fun saveSettings(settings: AppSettings) {
        val eqObj = JSONObject().apply {
            put("bass", settings.equalizer.bass)
            put("mid", settings.equalizer.mid)
            put("treble", settings.equalizer.treble)
            put("is3DMode", settings.equalizer.is3DMode)
            put("preset", settings.equalizer.preset)
        }
        val obj = JSONObject().apply {
            put("theme", settings.theme.id)
            put("isLightMode", settings.isLightMode)
            put("crossfadeDuration", settings.crossfadeDuration)
            put("playerThemeMode", settings.playerThemeMode.id)
            put("adaptiveSaturation", settings.adaptiveSaturation)
            put("enableAmbientEffect", settings.enableAmbientEffect)
            put("equalizer", eqObj)
        }
        prefs.edit().putString(KEY_SETTINGS, obj.toString()).apply()
    }

    fun loadLikedTracks(): List<Track> {
        val raw = prefs.getString(KEY_LIKED_TRACKS, null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val source = when (o.optString("source")) {
                        "AUDIUS" -> TrackSource.AUDIUS
                        "YOUTUBE" -> TrackSource.YOUTUBE
                        else -> TrackSource.LOCAL
                    }
                    val id = o.optString("id")
                    val url = o.optString("url")
                    if (id.isBlank() || url.isBlank()) continue
                    add(
                        Track(
                            id = id,
                            source = source,
                            title = o.optString("title", "Unknown Track"),
                            artist = o.optString("artist", "Unknown Artist"),
                            album = o.optString("album", ""),
                            genre = o.optString("genre", ""),
                            url = url,
                            artworkUrl = o.optString("artworkUrl").ifBlank { null },
                            duration = o.optDouble("duration", 0.0),
                            playCount = o.optLong("playCount", 0L),
                            isLiked = true
                        )
                    )
                }
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun saveLikedTracks(tracks: List<Track>) {
        val arr = JSONArray()
        tracks.filter { it.isLiked && it.source != TrackSource.LOCAL }.forEach { t ->
            arr.put(
                JSONObject().apply {
                    put("id", t.id)
                    put("source", t.source.name)
                    put("title", t.title)
                    put("artist", t.artist)
                    put("album", t.album)
                    put("genre", t.genre)
                    put("url", t.url)
                    put("artworkUrl", t.artworkUrl ?: "")
                    put("duration", t.duration)
                    put("playCount", t.playCount)
                }
            )
        }
        prefs.edit().putString(KEY_LIKED_TRACKS, arr.toString()).apply()
    }

    companion object {
        private const val PREFS_NAME = "nebula_native_prefs"
        private const val KEY_SETTINGS = "nebula_settings_v2"
        private const val KEY_LIKED_TRACKS = "nebula_liked_tracks_v1"
    }
}
