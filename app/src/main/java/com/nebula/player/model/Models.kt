package com.nebula.player.model

enum class TrackSource {
    LOCAL,
    AUDIUS,
    YOUTUBE
}

data class LyricWord(
    val text: String,
    val start: Double,
    val end: Double
)

data class LyricLine(
    val time: Double,
    val endTime: Double? = null,
    val text: String,
    val words: List<LyricWord> = emptyList(),
    val speaker: String? = null,
    val lane: Int = 0,
    val isInterpolated: Boolean = false
)

enum class LyricsSource(val label: String) {
    LRCLIB_ENHANCED("LRCLIB · Enhanced word sync"),
    LRCLIB_LRC("LRCLIB · Syllable-interpolated"),
    LRCLIB_PLAIN("LRCLIB · Plain lyrics"),
    NONE("No synced lyrics")
}

data class LyricsMeta(
    val source: LyricsSource,
    val hasDuetLanes: Boolean = false,
    val cleanedTitle: String = "",
    val cleanedArtist: String = "",
    val cached: Boolean = false
)

data class LyricsResult(
    val lines: List<LyricLine>,
    val meta: LyricsMeta
)

data class Track(
    val id: String,
    val source: TrackSource,
    val title: String,
    val artist: String,
    val album: String = "",
    val genre: String = "",
    val url: String,
    val artworkUrl: String? = null,
    val duration: Double = 0.0,
    val playCount: Long = 0L,
    val isLiked: Boolean = false,
    val lyrics: List<LyricLine>? = null,
    val lyricsMeta: LyricsMeta? = null
) {
    val youtubeVideoId: String?
        get() = if (source == TrackSource.YOUTUBE) {
            id.removePrefix("youtube:").takeIf { YOUTUBE_ID_REGEX.matches(it) }
        } else {
            null
        }

    companion object {
        val YOUTUBE_ID_REGEX = Regex("^[A-Za-z0-9_-]{11}$")
    }
}

enum class AppTheme(val id: String, val displayName: String) {
    BURGUNDY("burgundy", "Vintage Burgundy"),
    MIDNIGHT("midnight", "Midnight Blue"),
    FOREST("forest", "Deep Forest"),
    OCEAN("ocean", "Ocean Depth");

    companion object {
        fun fromId(id: String?): AppTheme = entries.find { it.id == id } ?: BURGUNDY
    }
}

enum class PlayerThemeMode(val id: String) {
    SOLID("solid"),
    ADAPTIVE("adaptive");

    companion object {
        fun fromId(id: String?): PlayerThemeMode = entries.find { it.id == id } ?: SOLID
    }
}

data class EqualizerSettings(
    val bass: Int = 0,
    val mid: Int = 0,
    val treble: Int = 0,
    val is3DMode: Boolean = false,
    val preset: String = "flat"
)

data class AppSettings(
    val theme: AppTheme = AppTheme.BURGUNDY,
    val isLightMode: Boolean = false,
    val crossfadeDuration: Int = 2,
    val playerThemeMode: PlayerThemeMode = PlayerThemeMode.SOLID,
    val adaptiveSaturation: Int = 65,
    val enableAmbientEffect: Boolean = true,
    val equalizer: EqualizerSettings = EqualizerSettings()
)

enum class AppView {
    DISCOVER,
    SEARCH,
    LIBRARY,
    SETTINGS
}

enum class LibraryTab(val label: String) {
    SONGS("Songs"),
    ALBUMS("Albums"),
    ARTISTS("Artists"),
    LIKED("Liked")
}

enum class SearchSourceFilter(val label: String) {
    ALL("All"),
    YOUTUBE("YouTube"),
    AUDIUS("Audius")
}

enum class DiscoverSource(val label: String) {
    YOUTUBE("YouTube"),
    AUDIUS("Audius")
}

enum class RepeatMode {
    OFF,
    ALL,
    ONE
}

enum class PlayerPanel {
    ART,
    EQ,
    LYRICS
}

object MusicCategories {
    val ALL = listOf("All", "Hindi", "Pop", "Hip-Hop", "Lo-Fi", "Electronic", "Indie", "Punjabi")
    val QUICK_SEARCHES = listOf("Anuv Jain", "Arijit Singh", "Lo-Fi Chill", "The Weeknd", "Karan Aujla", "Synthwave")
}

fun formatTime(seconds: Double): String {
    if (!seconds.isFinite() || seconds <= 0.0) return "0:00"
    val total = seconds.toInt()
    val m = total / 60
    val s = total % 60
    return "$m:${s.toString().padStart(2, '0')}"
}

fun formatPlayCount(count: Long): String {
    return when {
        count >= 1_000_000L -> String.format("%.1fM", count / 1_000_000.0)
        count >= 1_000L -> String.format("%.1fK", count / 1_000.0)
        count > 0L -> count.toString()
        else -> ""
    }
}
