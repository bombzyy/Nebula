package com.nebula.player.ui.components

import android.annotation.SuppressLint
import android.os.Handler
import android.os.Looper
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import com.nebula.player.model.Track
import com.nebula.player.player.PlaybackSnapshot
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Controller bridging Kotlin/Compose cleanly to the official YouTube IFrame Player API.
 * Keeps audio reliably playing on any Android phone without bot-blocking or API keys.
 */
class YouTubePlayerController {
    private val mainHandler = Handler(Looper.getMainLooper())
    private var webView: WebView? = null
    private var isPlayerReady = false
    private var pendingVideoId: String? = null
    private var pendingVolume: Int = 85

    private val _state = MutableStateFlow(PlaybackSnapshot())
    val state: StateFlow<PlaybackSnapshot> = _state.asStateFlow()

    @Volatile
    private var lastSyncedTime = 0.0
    @Volatile
    private var lastSyncedAtMs = 0L

    fun attach(view: WebView) {
        webView = view
    }

    fun detach() {
        webView = null
        isPlayerReady = false
    }

    fun loadAndPlay(videoId: String, durationHint: Double = 0.0, volume: Float = 0.85f) {
        if (!Track.YOUTUBE_ID_REGEX.matches(videoId)) {
            _state.value = _state.value.copy(error = "Invalid YouTube track ID")
            return
        }
        pendingVolume = (volume.coerceIn(0f, 1f) * 100).toInt()
        lastSyncedTime = 0.0
        lastSyncedAtMs = System.currentTimeMillis()
        _state.value = PlaybackSnapshot(
            isPlaying = false,
            isBuffering = true,
            currentTimeSec = 0.0,
            durationSec = durationHint,
            error = null,
            endedTick = _state.value.endedTick
        )
        pendingVideoId = videoId
        if (isPlayerReady) {
            eval("window.nebulaLoad && window.nebulaLoad('$videoId', $pendingVolume);")
            pendingVideoId = null
        }
    }

    fun play() {
        eval("window.nebulaPlay && window.nebulaPlay();")
    }

    fun pause() {
        eval("window.nebulaPause && window.nebulaPause();")
        _state.value = _state.value.copy(isPlaying = false)
    }

    fun stop() {
        pendingVideoId = null
        eval("window.nebulaStop && window.nebulaStop();")
        lastSyncedTime = 0.0
        _state.value = _state.value.copy(isPlaying = false, isBuffering = false, currentTimeSec = 0.0, error = null)
    }

    fun seekTo(seconds: Double) {
        val safe = seconds.coerceAtLeast(0.0)
        lastSyncedTime = safe
        lastSyncedAtMs = System.currentTimeMillis()
        _state.value = _state.value.copy(currentTimeSec = safe)
        eval("window.nebulaSeek && window.nebulaSeek($safe);")
    }

    fun setVolume(volume: Float) {
        val v = (volume.coerceIn(0f, 1f) * 100).toInt()
        pendingVolume = v
        eval("window.nebulaVolume && window.nebulaVolume($v);")
    }

    fun interpolateClock() {
        val s = _state.value
        if (s.isPlaying && lastSyncedAtMs > 0L) {
            val delta = (System.currentTimeMillis() - lastSyncedAtMs) / 1000.0
            val estimated = (lastSyncedTime + delta).coerceIn(0.0, if (s.durationSec > 0) s.durationSec else 9999.0)
            _state.value = s.copy(currentTimeSec = estimated)
        }
    }

    private fun eval(js: String) {
        mainHandler.post {
            webView?.evaluateJavascript(js, null)
        }
    }

    internal inner class JsBridge {
        @JavascriptInterface
        fun onReady() {
            mainHandler.post {
                isPlayerReady = true
                val pending = pendingVideoId
                if (pending != null && Track.YOUTUBE_ID_REGEX.matches(pending)) {
                    pendingVideoId = null
                    eval("window.nebulaLoad && window.nebulaLoad('$pending', $pendingVolume);")
                }
            }
        }

        @JavascriptInterface
        fun onStateChange(code: Int, currentTime: Double, duration: Double) {
            mainHandler.post {
                lastSyncedTime = currentTime.coerceAtLeast(0.0)
                lastSyncedAtMs = System.currentTimeMillis()
                val dur = if (duration > 0.0) duration else _state.value.durationSec
                when (code) {
                    1 -> _state.value = _state.value.copy(
                        isPlaying = true,
                        isBuffering = false,
                        currentTimeSec = lastSyncedTime,
                        durationSec = dur,
                        error = null
                    )
                    2 -> _state.value = _state.value.copy(
                        isPlaying = false,
                        isBuffering = false,
                        currentTimeSec = lastSyncedTime,
                        durationSec = dur
                    )
                    3 -> _state.value = _state.value.copy(
                        isBuffering = true,
                        currentTimeSec = lastSyncedTime,
                        durationSec = dur
                    )
                    0 -> _state.value = _state.value.copy(
                        isPlaying = false,
                        isBuffering = false,
                        currentTimeSec = dur,
                        durationSec = dur,
                        endedTick = _state.value.endedTick + 1
                    )
                }
            }
        }

        @JavascriptInterface
        fun onTime(currentTime: Double, duration: Double) {
            mainHandler.post {
                lastSyncedTime = currentTime.coerceAtLeast(0.0)
                lastSyncedAtMs = System.currentTimeMillis()
                val dur = if (duration > 0.0) duration else _state.value.durationSec
                _state.value = _state.value.copy(currentTimeSec = lastSyncedTime, durationSec = dur)
            }
        }

        @JavascriptInterface
        fun onError(code: Int) {
            mainHandler.post {
                val msg = when (code) {
                    101, 150 -> "This video blocks embedding. Try another version."
                    100 -> "Track was removed from YouTube."
                    else -> "YouTube playback error. Try another track."
                }
                _state.value = _state.value.copy(isPlaying = false, isBuffering = false, error = msg)
            }
        }
    }
}

private const val YOUTUBE_PLAYER_HTML = """<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>
  html, body, #player { margin:0; padding:0; width:100%; height:100%; background:#000; overflow:hidden; }
</style>
</head>
<body>
<div id="player"></div>
<script src="https://www.youtube.com/iframe_api"></script>
<script>
  var player = null;
  var timer = null;
  function onYouTubeIframeAPIReady() {
    player = new YT.Player('player', {
      width: '100%',
      height: '100%',
      playerVars: {
        playsinline: 1,
        controls: 1,
        rel: 0,
        modestbranding: 1,
        origin: 'https://www.youtube-nocookie.com'
      },
      events: {
        onReady: function() {
          if (window.NebulaBridge) window.NebulaBridge.onReady();
          if (timer) clearInterval(timer);
          timer = setInterval(function() {
            if (!player || !player.getCurrentTime) return;
            var t = player.getCurrentTime() || 0;
            var d = player.getDuration() || 0;
            if (window.NebulaBridge) window.NebulaBridge.onTime(t, d);
          }, 250);
        },
        onStateChange: function(e) {
          var t = (player && player.getCurrentTime) ? (player.getCurrentTime() || 0) : 0;
          var d = (player && player.getDuration) ? (player.getDuration() || 0) : 0;
          if (window.NebulaBridge) window.NebulaBridge.onStateChange(e.data, t, d);
        },
        onError: function(e) {
          if (window.NebulaBridge) window.NebulaBridge.onError(e.data || 0);
        }
      }
    });
  }
  window.nebulaLoad = function(videoId, vol) {
    if (!player || !player.loadVideoById) return;
    player.setVolume(vol);
    player.loadVideoById(videoId);
  };
  window.nebulaPlay = function() { if (player && player.playVideo) player.playVideo(); };
  window.nebulaPause = function() { if (player && player.pauseVideo) player.pauseVideo(); };
  window.nebulaStop = function() { if (player && player.stopVideo) player.stopVideo(); };
  window.nebulaSeek = function(s) { if (player && player.seekTo) player.seekTo(s, true); };
  window.nebulaVolume = function(v) { if (player && player.setVolume) player.setVolume(v); };
</script>
</body>
</html>"""

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun PersistentYouTubeHost(
    controller: YouTubePlayerController,
    modifier: Modifier = Modifier
) {
    val bridge = remember(controller) { controller.JsBridge() }

    AndroidView(
        modifier = modifier.fillMaxSize(),
        factory = { ctx ->
            WebView(ctx).apply {
                layoutParams = ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
                setBackgroundColor(android.graphics.Color.BLACK)
                settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    allowFileAccess = false
                    allowContentAccess = false
                    mediaPlaybackRequiresUserGesture = false
                    mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                    cacheMode = WebSettings.LOAD_DEFAULT
                }
                webViewClient = WebViewClient()
                webChromeClient = WebChromeClient()
                addJavascriptInterface(bridge, "NebulaBridge")
                loadDataWithBaseURL(
                    "https://www.youtube-nocookie.com",
                    YOUTUBE_PLAYER_HTML,
                    "text/html",
                    "UTF-8",
                    null
                )
                controller.attach(this)
            }
        }
    )

    DisposableEffect(controller) {
        onDispose { controller.detach() }
    }
}
