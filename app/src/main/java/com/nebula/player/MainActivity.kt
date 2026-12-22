package com.nebula.player

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Album
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.LibraryMusic
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import com.nebula.player.model.AppView
import com.nebula.player.model.Track
import com.nebula.player.model.TrackSource
import com.nebula.player.ui.NebulaViewModel
import com.nebula.player.ui.components.AudioVisualizer
import com.nebula.player.ui.components.PersistentYouTubeHost
import com.nebula.player.ui.components.VisualizerStyle
import com.nebula.player.ui.screens.DiscoverScreen
import com.nebula.player.ui.screens.FullPlayerOverlay
import com.nebula.player.ui.screens.LibraryScreen
import com.nebula.player.ui.screens.SearchScreen
import com.nebula.player.ui.screens.SettingsScreen
import com.nebula.player.ui.screens.SplashScreen
import com.nebula.player.ui.theme.LocalNebulaColors
import com.nebula.player.ui.theme.NebulaIndigo
import com.nebula.player.ui.theme.NebulaIndigoSoft
import com.nebula.player.ui.theme.NebulaPink
import com.nebula.player.ui.theme.resolveNebulaColors
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = 0xFF2A0A0A.toInt()
        window.navigationBarColor = 0xFF07090F.toInt()

        setContent {
            NebulaNativeApp()
        }
    }
}

@Composable
private fun NebulaNativeApp(vm: NebulaViewModel = viewModel()) {
    val state by vm.ui.collectAsState()
    val context = LocalContext.current
    val colors = resolveNebulaColors(state.settings)

    val audioPermission = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        Manifest.permission.READ_MEDIA_AUDIO
    } else {
        Manifest.permission.READ_EXTERNAL_STORAGE
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) vm.scanDeviceMusic()
    }

    val importLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenMultipleDocuments()
    ) { uris ->
        if (uris.isNotEmpty()) vm.importAudioUris(uris)
    }

    val requestScan: () -> Unit = {
        val granted = ContextCompat.checkSelfPermission(context, audioPermission) == PackageManager.PERMISSION_GRANTED
        if (granted) {
            vm.scanDeviceMusic()
        } else {
            permissionLauncher.launch(audioPermission)
        }
    }

    val launchAudioImport: () -> Unit = {
        importLauncher.launch(arrayOf("audio/*"))
    }

    LaunchedEffect(state.toastMessage) {
        if (state.toastMessage != null) {
            delay(2400)
            vm.clearToast()
        }
    }

    BackHandler(enabled = state.isFullPlayerOpen || state.activeView == AppView.SETTINGS) {
        when {
            state.isFullPlayerOpen -> vm.openFullPlayer(false)
            state.activeView == AppView.SETTINGS -> vm.setView(AppView.DISCOVER)
        }
    }

    CompositionLocalProvider(LocalNebulaColors provides colors) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Brush.verticalGradient(listOf(colors.bgTop, colors.bgBottom)))
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .statusBarsPadding()
                    .navigationBarsPadding()
            ) {
                // Classic NEBULA Header
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(70.dp)
                        .padding(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(Brush.linearGradient(listOf(NebulaIndigo, NebulaPink))),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Album,
                                contentDescription = "NEBULA",
                                tint = Color.White,
                                modifier = Modifier.size(22.dp)
                            )
                        }
                        Spacer(Modifier.width(10.dp))
                        Text(
                            text = "NEBULA",
                            color = colors.textPrimary,
                            fontSize = 20.sp,
                            fontWeight = FontWeight.Black,
                            letterSpacing = 2.5.sp
                        )
                    }

                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = { vm.setView(AppView.SETTINGS) }) {
                            Icon(
                                imageVector = Icons.Rounded.Settings,
                                contentDescription = "Settings",
                                tint = if (state.activeView == AppView.SETTINGS) NebulaIndigoSoft else colors.textSecondary
                            )
                        }
                        IconButton(onClick = launchAudioImport) {
                            Icon(
                                imageVector = Icons.Rounded.Add,
                                contentDescription = "Import audio",
                                tint = colors.textSecondary
                            )
                        }
                    }
                }

                // Classic 3-tab Navigation Bar (hidden on Settings)
                if (state.activeView != AppView.SETTINGS) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 4.dp)
                            .clip(RoundedCornerShape(50))
                            .background(if (colors.isLight) Color(0xFFE2E8F0) else Color(0x12FFFFFF))
                            .padding(4.dp)
                    ) {
                        TopNavTab("Discover", Icons.Rounded.Explore, state.activeView == AppView.DISCOVER, Modifier.weight(1f)) {
                            vm.setView(AppView.DISCOVER)
                        }
                        TopNavTab("Search", Icons.Rounded.Search, state.activeView == AppView.SEARCH, Modifier.weight(1f)) {
                            vm.setView(AppView.SEARCH)
                        }
                        TopNavTab("Library", Icons.Rounded.LibraryMusic, state.activeView == AppView.LIBRARY, Modifier.weight(1f)) {
                            vm.setView(AppView.LIBRARY)
                        }
                    }
                }

                // Active Screen
                Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                    when (state.activeView) {
                        AppView.DISCOVER -> DiscoverScreen(
                            source = state.discoverSource,
                            selectedCategory = state.selectedCategory,
                            tracks = if (state.discoverSource == com.nebula.player.model.DiscoverSource.YOUTUBE) {
                                state.trendingYouTube
                            } else {
                                state.trendingAudius
                            },
                            currentTrackId = state.currentTrack?.id,
                            isLoading = state.isLoadingTrending,
                            error = state.trendingError,
                            onSelectSource = vm::setDiscoverSource,
                            onSelectCategory = vm::selectCategory,
                            onRetry = { vm.loadTrending() },
                            onPlayTrack = vm::playTrack,
                            onToggleLike = vm::toggleLike
                        )
                        AppView.SEARCH -> SearchScreen(
                            query = state.searchQuery,
                            filter = state.searchFilter,
                            results = state.searchResults,
                            currentTrackId = state.currentTrack?.id,
                            isSearching = state.isSearching,
                            onQueryChange = vm::updateSearchQuery,
                            onSubmit = vm::triggerSearchNow,
                            onFilterChange = vm::setSearchFilter,
                            onPlayTrack = vm::playTrack,
                            onToggleLike = vm::toggleLike
                        )
                        AppView.LIBRARY -> LibraryScreen(
                            activeTab = state.libraryTab,
                            localTracks = state.localTracks,
                            likedTracks = state.likedTracks,
                            currentTrackId = state.currentTrack?.id,
                            onSelectTab = vm::setLibraryTab,
                            onScanDevice = requestScan,
                            onImportAudio = launchAudioImport,
                            onPlayTrack = vm::playTrack,
                            onToggleLike = vm::toggleLike
                        )
                        AppView.SETTINGS -> SettingsScreen(
                            settings = state.settings,
                            trackCount = (state.localTracks + state.likedTracks).distinctBy { it.id }.size,
                            onUpdateSettings = vm::updateSettings,
                            onImportAudio = launchAudioImport,
                            onBack = { vm.setView(AppView.DISCOVER) }
                        )
                    }
                }
            }

            // Floating Rounded-Full Mini Player
            val current = state.currentTrack
            if (current != null && !state.isFullPlayerOpen) {
                MiniPlayerBar(
                    track = current,
                    isPlaying = state.isPlaying,
                    onOpen = { vm.openFullPlayer(true) },
                    onTogglePlayPause = vm::togglePlayPause,
                    onNext = vm::playNext,
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .navigationBarsPadding()
                        .padding(horizontal = 16.dp, vertical = 14.dp)
                )
            }

            // Full Player Overlay
            AnimatedVisibility(
                visible = state.isFullPlayerOpen && current != null,
                enter = slideInVertically { it } + fadeIn(),
                exit = slideOutVertically { it } + fadeOut()
            ) {
                if (current != null) {
                    FullPlayerOverlay(
                        track = current,
                        isPlaying = state.isPlaying,
                        isBuffering = state.isBuffering,
                        currentTimeSec = state.currentTimeSec,
                        durationSec = state.durationSec,
                        playbackError = state.playbackError,
                        volume = state.volume,
                        isShuffle = state.isShuffle,
                        repeatMode = state.repeatMode,
                        activePanel = state.playerPanel,
                        showYouTubeVideo = state.showYouTubeVideo,
                        lyrics = state.lyrics,
                        lyricsMeta = state.lyricsMeta,
                        isFetchingLyrics = state.isFetchingLyrics,
                        settings = state.settings,
                        onCollapse = { vm.openFullPlayer(false) },
                        onPanelChange = vm::setPlayerPanel,
                        onToggleVideo = vm::toggleYouTubeVideo,
                        onTogglePlayPause = vm::togglePlayPause,
                        onPrev = vm::playPrevious,
                        onNext = vm::playNext,
                        onSeek = vm::seekTo,
                        onVolumeChange = vm::setVolume,
                        onToggleShuffle = vm::toggleShuffle,
                        onCycleRepeat = vm::cycleRepeat,
                        onToggleLike = { vm.toggleLike(current) },
                        onEqualizerChange = vm::updateEqualizer,
                        onReloadLyrics = { vm.fetchLyricsFor(current, forceRefresh = true) }
                    )
                }
            }

            // Persistent YouTube Player Host (hidden quietly for audio-only, expanded rounded window when Video toggled on)
            val showVideo = state.showYouTubeVideo && state.currentTrack?.source == TrackSource.YOUTUBE
            Box(
                modifier = if (showVideo) {
                    Modifier
                        .align(Alignment.TopEnd)
                        .statusBarsPadding()
                        .padding(top = 64.dp, end = 16.dp)
                        .fillMaxWidth(0.76f)
                        .aspectRatio(16f / 9f)
                        .clip(RoundedCornerShape(18.dp))
                        .border(1.5.dp, Color.White.copy(alpha = 0.25f), RoundedCornerShape(18.dp))
                } else {
                    Modifier
                        .align(Alignment.BottomEnd)
                        .size(width = 180.dp, height = 102.dp)
                        .alpha(0.004f)
                }
            ) {
                PersistentYouTubeHost(controller = vm.youtubeController)
                if (showVideo) {
                    IconButton(
                        onClick = vm::toggleYouTubeVideo,
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .padding(6.dp)
                            .size(30.dp)
                            .clip(CircleShape)
                            .background(Color.Black.copy(alpha = 0.65f))
                    ) {
                        Icon(Icons.Rounded.Close, "Close video", tint = Color.White, modifier = Modifier.size(16.dp))
                    }
                }
            }

            // Subtle toast banner
            AnimatedVisibility(
                visible = state.toastMessage != null,
                enter = fadeIn(),
                exit = fadeOut(),
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .statusBarsPadding()
                    .padding(top = 74.dp)
            ) {
                state.toastMessage?.let { msg ->
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(Color(0xE61E1B4B))
                            .border(1.dp, NebulaIndigoSoft.copy(alpha = 0.5f), RoundedCornerShape(50))
                            .padding(horizontal = 18.dp, vertical = 9.dp)
                    ) {
                        Text(msg, color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }

            // Splash Screen
            AnimatedVisibility(
                visible = state.showSplash,
                exit = fadeOut()
            ) {
                SplashScreen()
            }
        }
    }
}

@Composable
private fun TopNavTab(
    label: String,
    icon: ImageVector,
    selected: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    val colors = LocalNebulaColors.current
    Row(
        modifier = modifier
            .height(38.dp)
            .clip(RoundedCornerShape(50))
            .background(if (selected) NebulaIndigo else Color.Transparent)
            .clickable(onClick = onClick),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Center
    ) {
        Icon(
            imageVector = icon,
            contentDescription = label,
            tint = if (selected) Color.White else colors.textSecondary,
            modifier = Modifier.size(16.dp)
        )
        Spacer(Modifier.width(5.dp))
        Text(
            text = label,
            color = if (selected) Color.White else colors.textSecondary,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold
        )
    }
}

@Composable
private fun MiniPlayerBar(
    track: Track,
    isPlaying: Boolean,
    onOpen: () -> Unit,
    onTogglePlayPause: () -> Unit,
    onNext: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalNebulaColors.current
    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(66.dp)
            .clip(RoundedCornerShape(50))
            .background(
                if (colors.isLight) Color(0xEBFFFFFF) else Color(0xEB150B18)
            )
            .border(1.dp, colors.surfaceBorder, RoundedCornerShape(50))
            .clickable(onClick = onOpen)
            .padding(start = 10.dp, end = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .size(46.dp)
                .clip(CircleShape)
                .background(Color(0x286366F1)),
            contentAlignment = Alignment.Center
        ) {
            AudioVisualizer(
                isPlaying = isPlaying,
                style = VisualizerStyle.CIRCLE,
                modifier = Modifier.fillMaxSize().padding(2.dp)
            )
        }
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = track.title,
                color = colors.textPrimary,
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = track.artist,
                color = colors.textSecondary,
                fontSize = 11.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        IconButton(onClick = onTogglePlayPause) {
            Icon(
                imageVector = if (isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                contentDescription = "Play/Pause",
                tint = colors.textPrimary,
                modifier = Modifier.size(26.dp)
            )
        }
        IconButton(onClick = onNext) {
            Icon(
                imageVector = Icons.Rounded.SkipNext,
                contentDescription = "Next",
                tint = colors.textSecondary,
                modifier = Modifier.size(24.dp)
            )
        }
    }
}
