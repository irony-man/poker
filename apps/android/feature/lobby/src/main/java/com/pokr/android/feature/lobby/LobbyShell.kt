package com.pokr.android.feature.lobby

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.pokr.android.core.designsystem.LockPortraitOrientation
import com.pokr.android.core.designsystem.PokrColors
import com.pokr.android.core.designsystem.PokrRadius
import com.pokr.android.core.designsystem.ToastOnMessage
import com.pokr.android.core.designsystem.pokrPageGround

@Composable
fun LobbyShell(
    onHosted: (tableId: String, invite: String) -> Unit,
    onJoined: (tableId: String, invite: String, spectate: Boolean) -> Unit,
    onOffline: (seats: Int, bots: Int, name: String) -> Unit,
    onContest: (contestId: String) -> Unit,
    onLudo: (ludoId: String, invite: String, spectate: Boolean) -> Unit,
    onSnakes: (snakesId: String, invite: String, spectate: Boolean) -> Unit,
    onMemory: (memoryId: String, invite: String, spectate: Boolean) -> Unit,
    onCourtpiece: (courtpieceId: String, invite: String, spectate: Boolean) -> Unit,
    onGadha: (gadhaId: String, invite: String, spectate: Boolean) -> Unit = { _, _, _ -> },
    onTeenpatti: (teenpattiId: String, invite: String, spectate: Boolean) -> Unit = { _, _, _ -> },
    onProfile: () -> Unit,
    onPublicProfile: (username: String) -> Unit = {},
    onAnalysis: () -> Unit = {},
    onLearn: () -> Unit = {},
    modifier: Modifier = Modifier,
    viewModel: LobbyViewModel = hiltViewModel(),
) {
    LockPortraitOrientation()

    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val friendsBadge by viewModel.pendingInviteCount.collectAsStateWithLifecycle()
    var tab by remember { mutableStateOf(LobbyTab.Home) }

    LaunchedEffect(viewModel) {
        viewModel.openFriends.collect { tab = LobbyTab.Friends }
    }
    var playMode by remember { mutableStateOf("host") }
    var moreOpen by remember { mutableStateOf(false) }
    var arcadeGame by remember { mutableStateOf<String?>(null) }

    fun goHome() {
        moreOpen = false
        tab = LobbyTab.Home
    }

    Box(
        modifier = modifier
            .fillMaxSize()
            .pokrPageGround(),
    ) {
        Column(modifier = Modifier.fillMaxSize()) {
            LobbyTopBar(
                avatarId = state.avatarId,
                avatarUrl = state.avatarUrl,
                onAvatarClick = {
                    moreOpen = false
                    onProfile()
                },
                onMoreClick = { moreOpen = true },
            )
            state.announcement?.let { text ->
                SiteAnnouncementBanner(text = text)
            }
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
            ) {
                when (tab) {
                    LobbyTab.Home -> HomeTab(
                        state = state,
                        viewModel = viewModel,
                        onOffline = onOffline,
                        onLearn = onLearn,
                    )
                    LobbyTab.Play -> if (!state.signedIn) {
                        LobbyScrollColumn { SignInGate(onGoHome = ::goHome) }
                    } else if (playMode == "join") {
                        JoinTab(
                            state = state,
                            viewModel = viewModel,
                            playMode = playMode,
                            onPlayMode = { playMode = it },
                            onJoined = onJoined,
                            onContest = onContest,
                            onLudo = onLudo,
                            onSnakes = onSnakes,
                            onMemory = onMemory,
                            onCourtpiece = onCourtpiece,
                            onGadha = onGadha,
                            onTeenpatti = onTeenpatti,
                        )
                    } else {
                        HostTab(
                            state = state,
                            viewModel = viewModel,
                            playMode = playMode,
                            onPlayMode = { playMode = it },
                            onHosted = onHosted,
                        )
                    }
                    LobbyTab.Public -> if (!state.signedIn) {
                        LobbyScrollColumn { SignInGate(onGoHome = ::goHome) }
                    } else {
                        PublicTab(onJoined = onJoined)
                    }
                    LobbyTab.Contests -> if (!state.signedIn) {
                        LobbyScrollColumn { SignInGate(onGoHome = ::goHome) }
                    } else {
                        ContestsTab(
                            state = state,
                            viewModel = viewModel,
                            onContest = onContest,
                            onProfile = onProfile,
                        )
                    }
                    LobbyTab.Friends -> if (!state.signedIn) {
                        LobbyScrollColumn { SignInGate(onGoHome = ::goHome) }
                    } else {
                        FriendsTab(
                            onOpenTable = { tableId, invite -> onJoined(tableId, invite, false) },
                            onOpenContest = onContest,
                            onOpenLudo = { ludoId, invite -> onLudo(ludoId, invite, false) },
                            onOpenSnakes = { snakesId, invite -> onSnakes(snakesId, invite, false) },
                            onOpenMemory = { memoryId, invite -> onMemory(memoryId, invite, false) },
                            onOpenCourtpiece = { id, invite -> onCourtpiece(id, invite, false) },
                            onOpenProfile = onPublicProfile,
                        )
                    }
                    LobbyTab.Games -> if (!state.signedIn) {
                        LobbyScrollColumn { SignInGate(onGoHome = ::goHome) }
                    } else {
                        ArcadeTab(
                            state = state,
                            viewModel = viewModel,
                            selectedGame = arcadeGame,
                            onSelectGame = { arcadeGame = it },
                            onLudo = { id, invite -> onLudo(id, invite, false) },
                            onSnakes = { id, invite -> onSnakes(id, invite, false) },
                            onMemory = { id, invite -> onMemory(id, invite, false) },
                            onCourtpiece = { id, invite -> onCourtpiece(id, invite, false) },
                            onGadha = { id, invite -> onGadha(id, invite, false) },
                            onTeenpatti = { id, invite -> onTeenpatti(id, invite, false) },
                        )
                    }
                    LobbyTab.Offline -> OfflineTab(
                        state = state,
                        viewModel = viewModel,
                        onOffline = onOffline,
                    )
                }
            }
            // Forgot-password dialog renders its own inline error above the toast layer.
            ToastOnMessage(state.error.takeUnless { state.forgotOpen }) {
                viewModel.clearError()
            }
            LobbyBottomNav(
                selected = tab,
                friendsBadge = friendsBadge,
                avatarId = state.avatarId,
                avatarUrl = state.avatarUrl,
                signedIn = state.signedIn,
                onSelect = { next ->
                    moreOpen = false
                    if (next != LobbyTab.Games) arcadeGame = null
                    tab = next
                },
                onProfile = {
                    moreOpen = false
                    onProfile()
                },
            )
        }

        if (moreOpen) {
            LobbyMoreSheet(
                signedIn = state.signedIn,
                onClose = { moreOpen = false },
                onHost = {
                    playMode = "host"
                    tab = LobbyTab.Play
                    moreOpen = false
                },
                onJoin = {
                    playMode = "join"
                    tab = LobbyTab.Play
                    moreOpen = false
                },
                onPublic = {
                    tab = LobbyTab.Public
                    moreOpen = false
                },
                onOffline = {
                    tab = LobbyTab.Offline
                    moreOpen = false
                },
                onAnalysis = {
                    moreOpen = false
                    onAnalysis()
                },
                onLearn = {
                    moreOpen = false
                    onLearn()
                },
                onSignOut = {
                    moreOpen = false
                    viewModel.signOut()
                    goHome()
                },
            )
        }
    }
}

@Composable
private fun SiteAnnouncementBanner(text: String) {
    Text(
        text = text,
        color = PokrColors.InkStrong,
        fontSize = 13.sp,
        textAlign = TextAlign.Center,
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 6.dp)
            .background(PokrColors.Brass.copy(alpha = 0.12f), RoundedCornerShape(PokrRadius.Md))
            .border(1.dp, PokrColors.Brass.copy(alpha = 0.28f), RoundedCornerShape(PokrRadius.Md))
            .padding(horizontal = 12.dp, vertical = 8.dp),
    )
}
