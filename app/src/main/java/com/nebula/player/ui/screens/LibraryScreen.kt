package com.nebula.player.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Album
import androidx.compose.material.icons.rounded.FolderOpen
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nebula.player.model.LibraryTab
import com.nebula.player.model.Track
import com.nebula.player.ui.theme.LocalNebulaColors
import com.nebula.player.ui.theme.NebulaIndigo
import com.nebula.player.ui.theme.NebulaIndigoSoft
import com.nebula.player.ui.theme.NebulaPink

@Composable
fun LibraryScreen(
    activeTab: LibraryTab,
    localTracks: List<Track>,
    likedTracks: List<Track>,
    currentTrackId: String?,
    onSelectTab: (LibraryTab) -> Unit,
    onScanDevice: () -> Unit,
    onImportAudio: () -> Unit,
    onPlayTrack: (Track, List<Track>) -> Unit,
    onToggleLike: (Track) -> Unit
) {
    val colors = LocalNebulaColors.current
    val allSongs = (localTracks + likedTracks).distinctBy { it.id }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp)
    ) {
        Spacer(Modifier.height(8.dp))
        // Action buttons row
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier
                    .weight(1f)
                    .height(44.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(NebulaIndigo.copy(alpha = 0.22f))
                    .border(1.dp, NebulaIndigoSoft.copy(alpha = 0.5f), RoundedCornerShape(14.dp))
                    .clickable(onClick = onScanDevice),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center
            ) {
                Icon(Icons.Rounded.FolderOpen, null, tint = NebulaIndigoSoft, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Scan Phone", color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            }
            Row(
                modifier = Modifier
                    .weight(1f)
                    .height(44.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(NebulaPink.copy(alpha = 0.2f))
                    .border(1.dp, NebulaPink.copy(alpha = 0.5f), RoundedCornerShape(14.dp))
                    .clickable(onClick = onImportAudio),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center
            ) {
                Icon(Icons.Rounded.Add, null, tint = NebulaPink, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Import Audio", color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            }
        }

        Spacer(Modifier.height(12.dp))

        // Rounded pill tabs
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(50))
                .background(if (colors.isLight) Color(0xFFE2E8F0) else Color(0x12FFFFFF))
                .padding(4.dp)
        ) {
            LibraryTab.entries.forEach { tab ->
                val selected = tab == activeTab
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .height(36.dp)
                        .clip(RoundedCornerShape(50))
                        .background(if (selected) NebulaIndigo else Color.Transparent)
                        .clickable { onSelectTab(tab) },
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = tab.label,
                        color = if (selected) Color.White else colors.textSecondary,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }

        Spacer(Modifier.height(14.dp))

        when (activeTab) {
            LibraryTab.SONGS -> {
                if (allSongs.isEmpty()) {
                    EmptyLibraryHint("No songs yet. Tap Scan Phone or Import Audio.")
                } else {
                    LazyColumn(
                        contentPadding = PaddingValues(bottom = 148.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        items(allSongs, key = { it.id }) { track ->
                            TrackRow(
                                track = track,
                                isCurrent = track.id == currentTrackId,
                                onClick = { onPlayTrack(track, allSongs) },
                                onToggleLike = { onToggleLike(track) }
                            )
                        }
                    }
                }
            }
            LibraryTab.LIKED -> {
                if (likedTracks.isEmpty()) {
                    EmptyLibraryHint("Tap the heart icon on any track to save it here.")
                } else {
                    LazyColumn(
                        contentPadding = PaddingValues(bottom = 148.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        items(likedTracks, key = { it.id }) { track ->
                            TrackRow(
                                track = track,
                                isCurrent = track.id == currentTrackId,
                                onClick = { onPlayTrack(track, likedTracks) },
                                onToggleLike = { onToggleLike(track) }
                            )
                        }
                    }
                }
            }
            LibraryTab.ALBUMS -> {
                val grouped = allSongs.groupBy { it.album.ifBlank { "Single" } }.entries.toList()
                if (grouped.isEmpty()) {
                    EmptyLibraryHint("Albums will appear after adding tracks.")
                } else {
                    LazyColumn(
                        contentPadding = PaddingValues(bottom = 148.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        items(grouped, key = { it.key }) { (album, list) ->
                            GroupRow(album, "${list.size} tracks", isAlbum = true) {
                                onPlayTrack(list.first(), list)
                            }
                        }
                    }
                }
            }
            LibraryTab.ARTISTS -> {
                val grouped = allSongs.groupBy { it.artist.ifBlank { "Unknown Artist" } }.entries.toList()
                if (grouped.isEmpty()) {
                    EmptyLibraryHint("Artists will appear after adding tracks.")
                } else {
                    LazyColumn(
                        contentPadding = PaddingValues(bottom = 148.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        items(grouped, key = { it.key }) { (artist, list) ->
                            GroupRow(artist, "${list.size} tracks", isAlbum = false) {
                                onPlayTrack(list.first(), list)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun GroupRow(title: String, subtitle: String, isAlbum: Boolean, onClick: () -> Unit) {
    val colors = LocalNebulaColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(colors.surface)
            .border(1.dp, colors.surfaceBorder, RoundedCornerShape(18.dp))
            .clickable(onClick = onClick)
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .size(44.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(if (isAlbum) NebulaIndigo.copy(alpha = 0.25f) else NebulaPink.copy(alpha = 0.22f)),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = if (isAlbum) Icons.Rounded.Album else Icons.Rounded.Person,
                contentDescription = null,
                tint = if (isAlbum) NebulaIndigoSoft else NebulaPink,
                modifier = Modifier.size(22.dp)
            )
        }
        Spacer(Modifier.width(12.dp))
        Column {
            Text(title, color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            Text(subtitle, color = colors.textSecondary, fontSize = 12.sp)
        }
    }
}

@Composable
private fun EmptyLibraryHint(text: String) {
    val colors = LocalNebulaColors.current
    Box(
        modifier = Modifier
            .fillMaxSize()
            .padding(bottom = 120.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(text, color = colors.textSecondary, fontSize = 13.sp)
    }
}
