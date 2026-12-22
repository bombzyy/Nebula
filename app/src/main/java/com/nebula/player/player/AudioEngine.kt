package com.nebula.player.player

import android.content.Context
import android.media.audiofx.Equalizer
import android.media.audiofx.Virtualizer
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import com.nebula.player.model.EqualizerSettings
import com.nebula.player.model.Track
import com.nebula.player.model.TrackSource
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

data class PlaybackSnapshot(
    val isPlaying: Boolean = false,
    val isBuffering: Boolean = false,
    val currentTimeSec: Double = 0.0,
    val durationSec: Double = 0.0,
    val error: String? = null,
    val endedTick: Int = 0
)

/**
 * Native Media3 ExoPlayer engine for Audius streams and local device audio,
 * paired with hardware 3-band Equalizer and 3D Virtualizer effects.
 */
@OptIn(UnstableApi::class)
class NativeAudioEngine(context: Context) {
    private val audioAttributes = AudioAttributes.Builder()
        .setUsage(C.USAGE_MEDIA)
        .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
        .build()

    private val exoPlayer: ExoPlayer = ExoPlayer.Builder(context.applicationContext)
        .setAudioAttributes(audioAttributes, true)
        .setHandleAudioBecomingNoisy(true)
        .setWakeMode(C.WAKE_MODE_NETWORK)
        .build()

    private var equalizer: Equalizer? = null
    private var virtualizer: Virtualizer? = null
    private var attachedSessionId: Int = 0
    private var latestEqSettings: EqualizerSettings = EqualizerSettings()

    private val _state = MutableStateFlow(PlaybackSnapshot())
    val state: StateFlow<PlaybackSnapshot> = _state.asStateFlow()

    init {
        exoPlayer.addListener(object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                _state.value = _state.value.copy(isPlaying = isPlaying)
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                when (playbackState) {
                    Player.STATE_BUFFERING -> {
                        _state.value = _state.value.copy(isBuffering = true, error = null)
                    }
                    Player.STATE_READY -> {
                        attachAudioEffectsIfNeeded()
                        val dur = exoPlayer.duration.takeIf { it > 0 && it != C.TIME_UNSET }?.let { it / 1000.0 } ?: _state.value.durationSec
                        _state.value = _state.value.copy(
                            isBuffering = false,
                            durationSec = dur,
                            error = null
                        )
                    }
                    Player.STATE_ENDED -> {
                        _state.value = _state.value.copy(
                            isPlaying = false,
                            isBuffering = false,
                            endedTick = _state.value.endedTick + 1
                        )
                    }
                    Player.STATE_IDLE -> {
                        _state.value = _state.value.copy(isBuffering = false)
                    }
                }
            }

            override fun onPlayerError(error: PlaybackException) {
                _state.value = _state.value.copy(
                    isPlaying = false,
                    isBuffering = false,
                    error = "Stream unavailable. Try another track."
                )
            }
        })
    }

    private fun attachAudioEffectsIfNeeded() {
        val sessionId = try {
            exoPlayer.audioSessionId
        } catch (_: Exception) {
            return
        }
        if (sessionId <= 0 || sessionId == attachedSessionId) return
        releaseEffects()
        attachedSessionId = sessionId
        try {
            equalizer = Equalizer(0, sessionId).apply { enabled = true }
        } catch (_: Exception) {
            equalizer = null
        }
        try {
            virtualizer = Virtualizer(0, sessionId).apply { enabled = latestEqSettings.is3DMode }
        } catch (_: Exception) {
            virtualizer = null
        }
        applyEqualizer(latestEqSettings)
    }

    fun applyEqualizer(settings: EqualizerSettings) {
        latestEqSettings = settings
        val eq = equalizer
        if (eq != null) {
            try {
                val range = eq.bandLevelRange
                val minLevel = range[0].toInt()
                val maxLevel = range[1].toInt()
                val bandCount = eq.numberOfBands.toInt()
                for (b in 0 until bandCount) {
                    val ratio = if (bandCount <= 1) 0.5f else b.toFloat() / (bandCount - 1)
                    val uiVal = when {
                        ratio < 0.34f -> settings.bass
                        ratio < 0.67f -> settings.mid
                        else -> settings.treble
                    }
                    val level = if (uiVal >= 0) {
                        ((uiVal / 10f) * maxLevel).toInt()
                    } else {
                        ((uiVal / -10f) * minLevel).toInt()
                    }.coerceIn(minLevel, maxLevel).toShort()
                    eq.setBandLevel(b.toShort(), level)
                }
            } catch (_: Exception) {
                // Device may reject EQ adjustment in background
            }
        }
        try {
            virtualizer?.let { virt ->
                virt.enabled = settings.is3DMode
                if (settings.is3DMode && virt.strengthSupported) {
                    virt.setStrength(800.toShort())
                }
            }
        } catch (_: Exception) {
            // Virtualizer optional
        }
    }

    fun loadAndPlay(track: Track, volume: Float) {
        val uri = when (track.source) {
            TrackSource.LOCAL -> Uri.parse(track.url)
            TrackSource.AUDIUS -> {
                if (!track.url.startsWith("https://")) {
                    _state.value = _state.value.copy(error = "Blocked insecure stream URL")
                    return
                }
                Uri.parse(track.url)
            }
            TrackSource.YOUTUBE -> return
        }
        _state.value = PlaybackSnapshot(
            isPlaying = false,
            isBuffering = true,
            currentTimeSec = 0.0,
            durationSec = track.duration,
            error = null,
            endedTick = _state.value.endedTick
        )
        exoPlayer.volume = volume.coerceIn(0f, 1f)
        exoPlayer.setMediaItem(MediaItem.fromUri(uri))
        exoPlayer.prepare()
        exoPlayer.playWhenReady = true
    }

    fun play() {
        exoPlayer.playWhenReady = true
    }

    fun pause() {
        exoPlayer.playWhenReady = false
    }

    fun stop() {
        exoPlayer.stop()
        exoPlayer.clearMediaItems()
        _state.value = _state.value.copy(isPlaying = false, isBuffering = false, currentTimeSec = 0.0, error = null)
    }

    fun seekTo(seconds: Double) {
        val ms = (seconds * 1000.0).toLong().coerceAtLeast(0L)
        exoPlayer.seekTo(ms)
        _state.value = _state.value.copy(currentTimeSec = seconds.coerceAtLeast(0.0))
    }

    fun setVolume(volume: Float) {
        exoPlayer.volume = volume.coerceIn(0f, 1f)
    }

    fun pollPosition() {
        if (exoPlayer.playbackState == Player.STATE_READY || exoPlayer.playbackState == Player.STATE_BUFFERING) {
            val pos = (exoPlayer.currentPosition / 1000.0).coerceAtLeast(0.0)
            val dur = exoPlayer.duration.takeIf { it > 0 && it != C.TIME_UNSET }?.let { it / 1000.0 } ?: _state.value.durationSec
            if (pos != _state.value.currentTimeSec || dur != _state.value.durationSec) {
                _state.value = _state.value.copy(currentTimeSec = pos, durationSec = dur)
            }
        }
    }

    private fun releaseEffects() {
        try { equalizer?.release() } catch (_: Exception) {}
        try { virtualizer?.release() } catch (_: Exception) {}
        equalizer = null
        virtualizer = null
        attachedSessionId = 0
    }

    fun release() {
        releaseEffects()
        exoPlayer.release()
    }
}
