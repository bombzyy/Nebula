package com.nebula.player.ui

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.nebula.player.data.AudiusRepository
import com.nebula.player.data.LocalAudioRepository
import com.nebula.player.data.LyricsRepository
import com.nebula.player.data.PreferencesStore
import com.nebula.player.data.YouTubeRepository
import com.nebula.player.model.AppSettings
import com.nebula.player.model.AppView
import com.nebula.player.model.DiscoverSource
import com.nebula.player.model.EqualizerSettings
import com.nebula.player.model.LibraryTab
import com.nebula.player.model.LyricLine
import com.nebula.player.model.LyricsMeta
import com.nebula.player.model.LyricsSource
import com.nebula.player.model.PlayerPanel
import com.nebula.player.model.RepeatMode
import com.nebula.player.model.SearchSourceFilter
import com.nebula.player.model.Track
import com.nebula.player.model.TrackSource
import com.nebula.player.player.NativeAudioEngine
import com.nebula.player.ui.components.YouTubePlayerController
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

data class NebulaUiState(
    val showSplash: Boolean = true,
    val activeView: AppView = AppView.DISCOVER,
    val discoverSource: DiscoverSource = DiscoverSource.YOUTUBE,
    val selectedCategory: String = "All",
    val trendingYouTube: List<Track> = emptyList(),
    val trendingAudius: List<Track> = emptyList(),
    val isLoadingTrending: Boolean = false,
    val trendingError: String? = null,
    val searchQuery: String = "",
    val searchFilter: SearchSourceFilter = SearchSourceFilter.ALL,
    val searchResults: List<Track> = emptyList(),
    val isSearching: Boolean = false,
    val localTracks: List<Track> = emptyList(),
    val likedTracks: List<Track> = emptyList(),
    val libraryTab: LibraryTab = LibraryTab.SONGS,
    val queue: List<Track> = emptyList(),
    val currentTrack: Track? = null,
    val isPlaying: Boolean = false,
    val isBuffering: Boolean = false,
    val currentTimeSec: Double = 0.0,
    val durationSec: Double = 0.0,
    val playbackError: String? = null,
    val volume: Float = 0.85f,
    val isShuffle: Boolean = false,
    val repeatMode: RepeatMode = RepeatMode.OFF,
    val isFullPlayerOpen: Boolean = false,
    val playerPanel: PlayerPanel = PlayerPanel.ART,
    val showYouTubeVideo: Boolean = false,
    val lyrics: List<LyricLine> = emptyList(),
    val lyricsMeta: LyricsMeta? = null,
    val isFetchingLyrics: Boolean = false,
    val settings: AppSettings = AppSettings(),
    val toastMessage: String? = null
)

class NebulaViewModel(application: Application) : AndroidViewModel(application) {
    private val prefs = PreferencesStore(application)
    private val audiusRepo = AudiusRepository()
    private val youtubeRepo = YouTubeRepository()
    private val lyricsRepo = LyricsRepository()
    private val localRepo = LocalAudioRepository(application)

    val nativeEngine = NativeAudioEngine(application)
    val youtubeController = YouTubePlayerController()

    private val _ui = MutableStateFlow(
        NebulaUiState(
            settings = prefs.loadSettings(),
            likedTracks = prefs.loadLikedTracks()
        )
    )
    val ui: StateFlow<NebulaUiState> = _ui.asStateFlow()

    private var searchJob: Job? = null
    private var lastNativeEndedTick = 0
    private var lastYouTubeEndedTick = 0

    init {
        nativeEngine.applyEqualizer(_ui.value.settings.equalizer)
        observeEngines()
        startClockLoop()

        viewModelScope.launch {
            delay(1600)
            _ui.update { it.copy(showSplash = false) }
        }
        loadTrending(DiscoverSource.YOUTUBE, "All")
    }

    private fun observeEngines() {
        viewModelScope.launch {
            nativeEngine.state.collect { snap ->
                val cur = _ui.value.currentTrack
                if (cur != null && cur.source != TrackSource.YOUTUBE) {
                    _ui.update {
                        it.copy(
                            isPlaying = snap.isPlaying,
                            isBuffering = snap.isBuffering,
                            currentTimeSec = snap.currentTimeSec,
                            durationSec = if (snap.durationSec > 0) snap.durationSec else it.durationSec,
                            playbackError = snap.error
                        )
                    }
                    if (snap.endedTick > lastNativeEndedTick) {
                        lastNativeEndedTick = snap.endedTick
                        handleTrackEnded()
                    }
                }
            }
        }
        viewModelScope.launch {
            youtubeController.state.collect { snap ->
                val cur = _ui.value.currentTrack
                if (cur != null && cur.source == TrackSource.YOUTUBE) {
                    _ui.update {
                        it.copy(
                            isPlaying = snap.isPlaying,
                            isBuffering = snap.isBuffering,
                            currentTimeSec = snap.currentTimeSec,
                            durationSec = if (snap.durationSec > 0) snap.durationSec else it.durationSec,
                            playbackError = snap.error
                        )
                    }
                    if (snap.endedTick > lastYouTubeEndedTick) {
                        lastYouTubeEndedTick = snap.endedTick
                        handleTrackEnded()
                    }
                }
            }
        }
    }

    private fun startClockLoop() {
        viewModelScope.launch {
            while (isActive) {
                val cur = _ui.value.currentTrack
                if (cur != null) {
                    if (cur.source == TrackSource.YOUTUBE) {
                        youtubeController.interpolateClock()
                    } else {
                        nativeEngine.pollPosition()
                    }
                }
                delay(50)
            }
        }
    }

    fun setView(view: AppView) {
        _ui.update { it.copy(activeView = view) }
    }

    fun setDiscoverSource(source: DiscoverSource) {
        _ui.update { it.copy(discoverSource = source) }
        val hasData = if (source == DiscoverSource.YOUTUBE) _ui.value.trendingYouTube.isNotEmpty() else _ui.value.trendingAudius.isNotEmpty()
        if (!hasData) {
            loadTrending(source, _ui.value.selectedCategory)
        }
    }

    fun selectCategory(category: String) {
        _ui.update { it.copy(selectedCategory = category) }
        loadTrending(_ui.value.discoverSource, category)
    }

    fun loadTrending(source: DiscoverSource = _ui.value.discoverSource, category: String = _ui.value.selectedCategory) {
        viewModelScope.launch {
            _ui.update { it.copy(isLoadingTrending = true, trendingError = null) }
            try {
                val likedIds = _ui.value.likedTracks.map { it.id }.toSet()
                val fetched = if (source == DiscoverSource.YOUTUBE) {
                    youtubeRepo.getTrending(category, 16)
                } else {
                    audiusRepo.getTrending(category, 20)
                }.map { it.copy(isLiked = it.id in likedIds) }

                _ui.update {
                    if (source == DiscoverSource.YOUTUBE) {
                        it.copy(
                            trendingYouTube = fetched,
                            isLoadingTrending = false,
                            trendingError = if (fetched.isEmpty()) "No YouTube tracks found right now." else null
                        )
                    } else {
                        it.copy(
                            trendingAudius = fetched,
                            isLoadingTrending = false,
                            trendingError = if (fetched.isEmpty()) "No Audius tracks found right now." else null
                        )
                    }
                }
            } catch (_: Exception) {
                _ui.update {
                    it.copy(
                        isLoadingTrending = false,
                        trendingError = "Could not load tracks. Check connection and retry."
                    )
                }
            }
        }
    }

    fun updateSearchQuery(query: String) {
        _ui.update { it.copy(searchQuery = query) }
        searchJob?.cancel()
        if (query.trim().length < 2) {
            _ui.update { it.copy(searchResults = emptyList(), isSearching = false) }
            return
        }
        searchJob = viewModelScope.launch {
            delay(380)
            executeSearch(query.trim(), _ui.value.searchFilter)
        }
    }

    fun setSearchFilter(filter: SearchSourceFilter) {
        _ui.update { it.copy(searchFilter = filter) }
        val q = _ui.value.searchQuery.trim()
        if (q.length >= 2) {
            searchJob?.cancel()
            searchJob = viewModelScope.launch { executeSearch(q, filter) }
        }
    }

    fun triggerSearchNow(query: String) {
        _ui.update { it.copy(searchQuery = query) }
        searchJob?.cancel()
        searchJob = viewModelScope.launch { executeSearch(query.trim(), _ui.value.searchFilter) }
    }

    private suspend fun executeSearch(query: String, filter: SearchSourceFilter) {
        if (query.isBlank()) return
        _ui.update { it.copy(isSearching = true) }
        val likedIds = _ui.value.likedTracks.map { it.id }.toSet()
        val yt = if (filter == SearchSourceFilter.ALL || filter == SearchSourceFilter.YOUTUBE) {
            try { youtubeRepo.searchTracks(query, 14) } catch (_: Exception) { emptyList() }
        } else emptyList()
        val aud = if (filter == SearchSourceFilter.ALL || filter == SearchSourceFilter.AUDIUS) {
            try { audiusRepo.searchTracks(query, 14) } catch (_: Exception) { emptyList() }
        } else emptyList()

        val merged = when (filter) {
            SearchSourceFilter.YOUTUBE -> yt
            SearchSourceFilter.AUDIUS -> aud
            SearchSourceFilter.ALL -> {
                val combined = mutableListOf<Track>()
                val max = maxOf(yt.size, aud.size)
                for (i in 0 until max) {
                    yt.getOrNull(i)?.let(combined::add)
                    aud.getOrNull(i)?.let(combined::add)
                }
                combined
            }
        }.map { it.copy(isLiked = it.id in likedIds) }

        _ui.update { it.copy(searchResults = merged, isSearching = false) }
    }

    fun setLibraryTab(tab: LibraryTab) {
        _ui.update { it.copy(libraryTab = tab) }
    }

    fun scanDeviceMusic() {
        viewModelScope.launch {
            val scanned = localRepo.scanDeviceMusic()
            val likedIds = _ui.value.likedTracks.map { it.id }.toSet()
            _ui.update {
                val merged = (scanned + it.localTracks).distinctBy { t -> t.id }
                    .map { t -> t.copy(isLiked = t.id in likedIds) }
                it.copy(
                    localTracks = merged,
                    toastMessage = if (scanned.isNotEmpty()) "Found ${scanned.size} local tracks" else "No local audio files found"
                )
            }
        }
    }

    fun importAudioUris(uris: List<Uri>) {
        if (uris.isEmpty()) return
        viewModelScope.launch {
            val imported = localRepo.importFromUris(uris)
            _ui.update {
                val merged = (imported + it.localTracks).distinctBy { t -> t.id }
                it.copy(
                    localTracks = merged,
                    activeView = AppView.LIBRARY,
                    libraryTab = LibraryTab.SONGS,
                    toastMessage = "Imported ${imported.size} track(s)"
                )
            }
            imported.firstOrNull()?.let { first ->
                playTrack(first, _ui.value.localTracks)
            }
        }
    }

    fun playTrack(track: Track, contextQueue: List<Track> = _ui.value.queue) {
        val isLiked = _ui.value.likedTracks.any { it.id == track.id }
        val normalized = track.copy(isLiked = isLiked || track.isLiked)
        val newQueue = if (contextQueue.isNotEmpty()) contextQueue else listOf(normalized)

        _ui.update {
            it.copy(
                currentTrack = normalized,
                queue = newQueue,
                currentTimeSec = 0.0,
                durationSec = normalized.duration,
                isBuffering = true,
                playbackError = null,
                lyrics = emptyList(),
                lyricsMeta = null,
                showYouTubeVideo = if (normalized.source == TrackSource.YOUTUBE) it.showYouTubeVideo else false
            )
        }

        if (normalized.source == TrackSource.YOUTUBE) {
            nativeEngine.stop()
            val vid = normalized.youtubeVideoId
            if (vid != null) {
                youtubeController.loadAndPlay(vid, normalized.duration, _ui.value.volume)
            } else {
                _ui.update { it.copy(playbackError = "Invalid YouTube track.", isBuffering = false) }
            }
        } else {
            youtubeController.stop()
            nativeEngine.loadAndPlay(normalized, _ui.value.volume)
        }

        fetchLyricsFor(normalized, forceRefresh = false)
    }

    fun fetchLyricsFor(track: Track? = _ui.value.currentTrack, forceRefresh: Boolean = false) {
        val target = track ?: return
        viewModelScope.launch {
            _ui.update { it.copy(isFetchingLyrics = true) }
            val result = lyricsRepo.fetchLyrics(target.title, target.artist, target.duration, forceRefresh)
            if (_ui.value.currentTrack?.id == target.id) {
                _ui.update {
                    it.copy(
                        lyrics = result.lines,
                        lyricsMeta = result.meta.copy(
                            source = if (result.lines.isEmpty()) LyricsSource.NONE else result.meta.source
                        ),
                        isFetchingLyrics = false
                    )
                }
            }
        }
    }

    fun togglePlayPause() {
        val cur = _ui.value.currentTrack ?: return
        if (_ui.value.isPlaying) {
            if (cur.source == TrackSource.YOUTUBE) youtubeController.pause() else nativeEngine.pause()
        } else {
            if (cur.source == TrackSource.YOUTUBE) youtubeController.play() else nativeEngine.play()
        }
    }

    fun seekTo(seconds: Double) {
        val cur = _ui.value.currentTrack ?: return
        if (cur.source == TrackSource.YOUTUBE) {
            youtubeController.seekTo(seconds)
        } else {
            nativeEngine.seekTo(seconds)
        }
    }

    fun setVolume(vol: Float) {
        val clamped = vol.coerceIn(0f, 1f)
        _ui.update { it.copy(volume = clamped) }
        nativeEngine.setVolume(clamped)
        youtubeController.setVolume(clamped)
    }

    fun playNext() {
        val state = _ui.value
        val q = state.queue
        val cur = state.currentTrack ?: return
        if (q.isEmpty()) return
        val nextTrack = if (state.isShuffle && q.size > 1) {
            q.filter { it.id != cur.id }.random()
        } else {
            val idx = q.indexOfFirst { it.id == cur.id }
            q[(idx + 1).mod(q.size)]
        }
        playTrack(nextTrack, q)
    }

    fun playPrevious() {
        val state = _ui.value
        if (state.currentTimeSec > 4.0) {
            seekTo(0.0)
            return
        }
        val q = state.queue
        val cur = state.currentTrack ?: return
        if (q.isEmpty()) return
        val idx = q.indexOfFirst { it.id == cur.id }
        val prevTrack = q[(idx - 1 + q.size).mod(q.size)]
        playTrack(prevTrack, q)
    }

    private fun handleTrackEnded() {
        val state = _ui.value
        val cur = state.currentTrack ?: return
        when (state.repeatMode) {
            RepeatMode.ONE -> playTrack(cur, state.queue)
            RepeatMode.ALL -> playNext()
            RepeatMode.OFF -> {
                val idx = state.queue.indexOfFirst { it.id == cur.id }
                if (idx >= 0 && idx < state.queue.lastIndex) {
                    playNext()
                }
            }
        }
    }

    fun toggleShuffle() {
        _ui.update { it.copy(isShuffle = !it.isShuffle) }
    }

    fun cycleRepeat() {
        _ui.update {
            val next = when (it.repeatMode) {
                RepeatMode.OFF -> RepeatMode.ALL
                RepeatMode.ALL -> RepeatMode.ONE
                RepeatMode.ONE -> RepeatMode.OFF
            }
            it.copy(repeatMode = next)
        }
    }

    fun toggleLike(track: Track) {
        _ui.update { state ->
            val exists = state.likedTracks.any { it.id == track.id }
            val updatedLiked = if (exists) {
                state.likedTracks.filterNot { it.id == track.id }
            } else {
                listOf(track.copy(isLiked = true)) + state.likedTracks
            }
            val nowLiked = !exists
            prefs.saveLikedTracks(updatedLiked)

            fun mark(list: List<Track>) = list.map { if (it.id == track.id) it.copy(isLiked = nowLiked) else it }

            state.copy(
                likedTracks = updatedLiked,
                trendingYouTube = mark(state.trendingYouTube),
                trendingAudius = mark(state.trendingAudius),
                searchResults = mark(state.searchResults),
                localTracks = mark(state.localTracks),
                queue = mark(state.queue),
                currentTrack = state.currentTrack?.let { if (it.id == track.id) it.copy(isLiked = nowLiked) else it }
            )
        }
    }

    fun openFullPlayer(open: Boolean) {
        _ui.update { it.copy(isFullPlayerOpen = open) }
    }

    fun setPlayerPanel(panel: PlayerPanel) {
        _ui.update {
            it.copy(
                playerPanel = if (it.playerPanel == panel && panel != PlayerPanel.ART) PlayerPanel.ART else panel
            )
        }
    }

    fun toggleYouTubeVideo() {
        _ui.update { it.copy(showYouTubeVideo = !it.showYouTubeVideo) }
    }

    fun updateSettings(newSettings: AppSettings) {
        prefs.saveSettings(newSettings)
        nativeEngine.applyEqualizer(newSettings.equalizer)
        _ui.update { it.copy(settings = newSettings) }
    }

    fun updateEqualizer(eq: EqualizerSettings) {
        updateSettings(_ui.value.settings.copy(equalizer = eq))
    }

    fun clearToast() {
        _ui.update { it.copy(toastMessage = null) }
    }

    override fun onCleared() {
        super.onCleared()
        nativeEngine.release()
    }
}
