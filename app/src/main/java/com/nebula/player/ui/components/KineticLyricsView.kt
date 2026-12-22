package com.nebula.player.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nebula.player.model.LyricLine
import com.nebula.player.model.LyricsMeta
import com.nebula.player.ui.theme.LocalNebulaColors
import com.nebula.player.ui.theme.NebulaIndigoSoft

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun KineticLyricsView(
    lines: List<LyricLine>,
    meta: LyricsMeta?,
    currentTimeSec: Double,
    isLoading: Boolean,
    onSeek: (Double) -> Unit,
    onReload: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalNebulaColors.current
    val listState = rememberLazyListState()

    val activeIndex = lines.indexOfLast { currentTimeSec >= it.time - 0.12 }.coerceAtLeast(0)

    LaunchedEffect(activeIndex, lines.size) {
        if (lines.isNotEmpty() && activeIndex in lines.indices) {
            listState.animateScrollToItem(index = (activeIndex - 1).coerceAtLeast(0))
        }
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(horizontal = 20.dp)
    ) {
        // Source metadata header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            val badge = buildString {
                append(meta?.source?.label ?: "LRCLIB")
                if (meta?.cached == true) append(" · Cached")
            }
            Text(
                text = badge,
                color = colors.textMuted,
                fontSize = 11.sp,
                fontWeight = FontWeight.Medium,
                maxLines = 1
            )
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .clickable(onClick = onReload)
                    .padding(horizontal = 8.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = Icons.Rounded.Refresh,
                    contentDescription = "Reload lyrics",
                    tint = colors.textSecondary,
                    modifier = Modifier.size(14.dp)
                )
                Spacer(Modifier.width(4.dp))
                Text(
                    text = "Reload",
                    color = colors.textSecondary,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold
                )
            }
        }

        when {
            isLoading -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        CircularProgressIndicator(
                            color = NebulaIndigoSoft,
                            strokeWidth = 2.5.dp,
                            modifier = Modifier.size(28.dp)
                        )
                        Spacer(Modifier.height(10.dp))
                        Text("Syncing lyrics…", color = colors.textSecondary, fontSize = 13.sp)
                    }
                }
            }
            lines.isEmpty() -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text(
                        text = "No synced lyrics found for this track.",
                        color = colors.textSecondary,
                        fontSize = 14.sp,
                        textAlign = TextAlign.Center
                    )
                }
            }
            else -> {
                LazyColumn(
                    state = listState,
                    modifier = Modifier.fillMaxSize(),
                    verticalArrangement = Arrangement.spacedBy(18.dp)
                ) {
                    item { Spacer(Modifier.height(28.dp)) }
                    itemsIndexed(lines) { idx, line ->
                        val isActive = idx == activeIndex
                        val isPast = idx < activeIndex
                        val alignment = if (line.lane == 1) Alignment.End else Alignment.Start

                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .clickable { onSeek(line.time) }
                                .padding(vertical = 4.dp, horizontal = 4.dp),
                            horizontalAlignment = alignment
                        ) {
                            if (line.words.isNotEmpty() && isActive) {
                                FlowRow(
                                    horizontalArrangement = if (line.lane == 1) Arrangement.End else Arrangement.Start,
                                    verticalArrangement = Arrangement.spacedBy(2.dp)
                                ) {
                                    line.words.forEach { w ->
                                        val wordActive = currentTimeSec >= w.start && currentTimeSec < w.end + 0.08
                                        val wordDone = currentTimeSec >= w.end
                                        Text(
                                            text = "${w.text} ",
                                            color = when {
                                                wordActive -> Color.White
                                                wordDone -> colors.textPrimary.copy(alpha = 0.92f)
                                                else -> colors.textMuted.copy(alpha = 0.5f)
                                            },
                                            fontSize = if (wordActive) 27.sp else 24.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            lineHeight = 32.sp,
                                            modifier = Modifier.clickable { onSeek(w.start) }
                                        )
                                    }
                                }
                            } else {
                                Text(
                                    text = line.text,
                                    color = when {
                                        isActive -> colors.textPrimary
                                        isPast -> colors.textSecondary.copy(alpha = 0.55f)
                                        else -> colors.textMuted.copy(alpha = 0.5f)
                                    },
                                    fontSize = if (isActive) 25.sp else 20.sp,
                                    fontWeight = if (isActive) FontWeight.ExtraBold else FontWeight.Bold,
                                    lineHeight = 29.sp,
                                    textAlign = if (line.lane == 1) TextAlign.End else TextAlign.Start
                                )
                            }
                        }
                    }
                    item { Spacer(Modifier.height(100.dp)) }
                }
            }
        }
    }
}
