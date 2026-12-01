package com.pokr.android.feature.lobby

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pokr.android.core.designsystem.AvatarPicker
import com.pokr.android.core.designsystem.ChipsStackIcon
import com.pokr.android.core.designsystem.PokrChrome
import com.pokr.android.core.designsystem.PokrColors
import com.pokr.android.core.designsystem.PokrFonts
import com.pokr.android.core.designsystem.PokrGhostButton
import com.pokr.android.core.designsystem.PokrLabel
import com.pokr.android.core.designsystem.PokrPrimaryButton
import com.pokr.android.core.designsystem.StatusChip
import com.pokr.android.core.designsystem.HudPanel
import com.pokr.android.core.designsystem.LocalPokrUiTheme
import com.pokr.android.core.designsystem.PokrUiTheme
import com.pokr.android.core.designsystem.formatChips
import com.pokr.android.core.designsystem.pokrChoiceForeground
import com.pokr.android.core.model.STAKE_PRESETS
import com.pokr.android.core.model.stakeById

@Composable
fun HomeTab(
    state: LobbyUiState,
    viewModel: LobbyViewModel,
    onOffline: (seats: Int, bots: Int, name: String) -> Unit,
    onLearn: () -> Unit = {},
) {
    LobbyScrollColumn {
        if (!state.signedIn && state.googlePendingToken != null) {
            GoogleUsernamePanel(state = state, viewModel = viewModel)
        } else if (!state.signedIn) {
            if (state.forgotOpen) ForgotPasswordDialog(state = state, viewModel = viewModel)
            LobbyPageHeader(
                title = if (state.authMode == "signup") "Create account" else "Sign in",
                subtitle = if (state.authMode == "signup") {
                    "Create a username and password"
                } else {
                    "Sign in with your username"
                },
            )
            HudPanel(modifier = Modifier.fillMaxWidth(), chrome = PokrChrome.Lobby) {
                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    if (state.googleClientId != null) {
                        GoogleSignInRow(
                            clientId = state.googleClientId,
                            enabled = !state.busy,
                            onIdToken = viewModel::onGoogleIdToken,
                            onError = viewModel::onGoogleError,
                        )
                        OrDividerRow()
                    }
                    SegmentedChoice(
                        selected = state.authMode,
                        options = listOf("login", "signup"),
                        onSelect = viewModel::onAuthModeChange,
                        style = ChoiceStyle.Segmented,
                    ) { if (it == "signup") "Sign up" else "Sign in" }
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        PokrLabel("Username")
                        LobbyTextField(
                            value = state.username,
                            onValueChange = viewModel::onUsernameChange,
                            placeholder = "letters, numbers, _",
                        )
                    }
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        PokrLabel("Password")
                        LobbyTextField(
                            value = state.password,
                            onValueChange = viewModel::onPasswordChange,
                            placeholder = "min 6 characters",
                            password = true,
                        )
                    }
                    if (state.authMode == "signup") {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            PokrLabel("Email (optional)")
                            LobbyTextField(
                                value = state.signupEmail,
                                onValueChange = viewModel::onSignupEmailChange,
                                placeholder = "for password resets",
                                email = true,
                            )
                        }
                        AvatarPicker(value = state.avatarId, onChange = viewModel::onAvatarChange)
                    }
                    PokrPrimaryButton(
                        text = if (state.authMode == "signup") "Create account" else "Sign in",
                        onClick = viewModel::submitAuth,
                        enabled = !state.busy,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    if (state.authMode == "login") {
                        Text(
                            "Forgot password?",
                            color = PokrColors.Sidebar,
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 14.sp,
                            modifier = Modifier
                                .align(Alignment.End)
                                .clickable(onClick = viewModel::openForgotPassword)
                                .padding(vertical = 4.dp),
                        )
                    }
                }
            }
            LobbyPageHeader(
                title = "Offline Arena",
                subtitle = "Train against bots on this device — no account needed.",
            )
            OfflineSetupCard(state = state, viewModel = viewModel, onOffline = onOffline)
        } else {
            LobbyPageHeader(
                title = "Ready to play?",
                subtitle = "Host a private table, sit at public stakes, or train offline.",
            )
            LearnEntryCard(onLearn = onLearn)
            LobbySplitCard(
                imageRes = LobbyIllustrations.host,
                imageAlt = "Host a private table",
            ) {
                Text(
                    "Private tables and public rings use the same Hold'em rules.",
                    color = PokrColors.InkStrongMuted,
                    fontSize = 14.sp,
                    lineHeight = 20.sp,
                )
            }
        }
    }
}

@Composable
fun HostTab(
    state: LobbyUiState,
    viewModel: LobbyViewModel,
    playMode: String,
    onPlayMode: (String) -> Unit,
    onHosted: (tableId: String, invite: String) -> Unit,
) {
    val maxBots = (state.maxSeats - 1).coerceAtLeast(0)
    val stake = stakeById(state.hostStakeId)
    LobbyScrollColumn {
        PlayModeSelect(playMode = playMode, onPlayMode = onPlayMode)
        LobbyPageHeader(
            title = "Create a table",
            subtitle = "Set stakes and seats, choose starting bots, and open a private Hold'em room with a code you pick or we generate.",
        )
        LobbySplitCard(imageRes = LobbyIllustrations.host, imageAlt = "Host a private table") {
            SegmentedChoice(
                label = "Stakes",
                selected = state.hostStakeId,
                options = STAKE_PRESETS.map { it.id },
                onSelect = viewModel::onHostStakeChange,
                content = { id, selected ->
                    val s = stakeById(id)
                    val arcade = LocalPokrUiTheme.current == PokrUiTheme.Arcade
                    Column(
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                        horizontalAlignment = Alignment.Start,
                    ) {
                        Text(
                            s.label,
                            color = pokrChoiceForeground(selected = selected, arcade = arcade),
                            fontFamily = PokrFonts.Display,
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.SemiBold,
                            fontSize = 13.sp,
                        )
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            ChipsStackIcon(height = 14.dp)
                            Text(
                                "${formatChips(s.buyIn)}  ${s.smallBlind}/${s.bigBlind}",
                                color = pokrChoiceForeground(selected = selected, arcade = arcade, muted = true),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium,
                            )
                        }
                    }
                },
            )
            FieldHelp("Buy-in ${stake.buyIn} · blinds ${stake.smallBlind}/${stake.bigBlind}")
            ChoiceRow(
                label = "Seats",
                selected = state.maxSeats,
                options = (2..9).toList(),
                onSelect = viewModel::onMaxSeatsChange,
            )
            ChoiceRow(
                label = "Starting bots",
                selected = state.botCount.coerceAtMost(maxBots),
                options = (0..maxBots).toList(),
                onSelect = viewModel::onBotCountChange,
            ) { if (it == 0) "None" else "$it" }
            if (state.botGroups.isNotEmpty() && state.botCount > 0) {
                ChoiceRowString(
                    label = "Bot group",
                    selected = state.hostBotGroupId ?: state.botGroups.first().id,
                    options = state.botGroups.map { it.id },
                    onSelect = viewModel::onHostBotGroupChange,
                ) { id -> state.botGroups.find { it.id == id }?.name ?: id }
            }
            if (state.signedIn) {
                FriendInvitePicker(
                    friends = state.friends,
                    groups = state.groups,
                    selectedIds = state.inviteFriendIds,
                    onChange = viewModel::onInviteFriendsChange,
                    disabled = state.busy,
                )
            }
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                PokrLabel("Room code (optional)")
                LobbyTextField(
                    value = state.customRoomCode,
                    onValueChange = viewModel::onCustomRoomCodeChange,
                    placeholder = "Auto · or 4–8 digits",
                    numeric = true,
                )
            }
            PokrPrimaryButton(
                text = "Create private table",
                onClick = { viewModel.host(onHosted) },
                enabled = !state.busy,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

@Composable
fun JoinTab(
    state: LobbyUiState,
    viewModel: LobbyViewModel,
    playMode: String,
    onPlayMode: (String) -> Unit,
    onJoined: (tableId: String, invite: String, spectate: Boolean) -> Unit,
    onContest: (contestId: String) -> Unit,
    onLudo: (ludoId: String, invite: String, spectate: Boolean) -> Unit,
    onSnakes: (snakesId: String, invite: String, spectate: Boolean) -> Unit,
    onMemory: (memoryId: String, invite: String, spectate: Boolean) -> Unit,
    onCourtpiece: (courtpieceId: String, invite: String, spectate: Boolean) -> Unit,
    onGadha: (gadhaId: String, invite: String, spectate: Boolean) -> Unit = { _, _, _ -> },
    onTeenpatti: (teenpattiId: String, invite: String, spectate: Boolean) -> Unit = { _, _, _ -> },
) {
    LobbyScrollColumn {
        PlayModeSelect(playMode = playMode, onPlayMode = onPlayMode)
        LobbyPageHeader(
            title = "Join a Table",
            subtitle = "Enter the invite code you were sent to take a seat or watch — a private table, a contest, or a Games board.",
        )
        LobbySplitCard(imageRes = LobbyIllustrations.join, imageAlt = "Enter a table with an invite code") {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                PokrLabel("Invite code")
                LobbyTextField(
                    value = state.inviteCode,
                    onValueChange = viewModel::onInviteChange,
                    placeholder = "Room code",
                    numeric = true,
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                PokrPrimaryButton(
                    text = "Enter",
                    onClick = {
                        viewModel.join(
                            onTable = { id, invite -> onJoined(id, invite, false) },
                            onContest = onContest,
                            onLudo = { id, invite -> onLudo(id, invite, false) },
                            onSnakes = { id, invite -> onSnakes(id, invite, false) },
                            onMemory = { id, invite -> onMemory(id, invite, false) },
                            onCourtpiece = { id, invite -> onCourtpiece(id, invite, false) },
                            onGadha = { id, invite -> onGadha(id, invite, false) },
                            onTeenpatti = { id, invite -> onTeenpatti(id, invite, false) },
                        )
                    },
                    enabled = !state.busy && state.inviteCode.isNotBlank(),
                    modifier = Modifier.weight(1f),
                )
                PokrGhostButton(
                    text = "Spectate",
                    onClick = {
                        viewModel.join(
                            onTable = { id, invite -> onJoined(id, invite, true) },
                            onLudo = { id, invite -> onLudo(id, invite, true) },
                            onSnakes = { id, invite -> onSnakes(id, invite, true) },
                            onMemory = { id, invite -> onMemory(id, invite, true) },
                            onCourtpiece = { id, invite -> onCourtpiece(id, invite, true) },
                            onGadha = { id, invite -> onGadha(id, invite, true) },
                            onTeenpatti = { id, invite -> onTeenpatti(id, invite, true) },
                        )
                    },
                    enabled = !state.busy && state.inviteCode.isNotBlank(),
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}

@Composable
fun ArcadeTab(
    state: LobbyUiState,
    viewModel: LobbyViewModel,
    selectedGame: String?,
    onSelectGame: (String?) -> Unit,
    onLudo: (ludoId: String, invite: String) -> Unit,
    onSnakes: (snakesId: String, invite: String) -> Unit,
    onMemory: (memoryId: String, invite: String) -> Unit,
    onCourtpiece: (courtpieceId: String, invite: String) -> Unit,
    onGadha: (gadhaId: String, invite: String) -> Unit = { _, _ -> },
    onTeenpatti: (teenpattiId: String, invite: String) -> Unit = { _, _ -> },
) {
    when (selectedGame) {
        "ludo" -> LudoHostForm(
            state = state,
            viewModel = viewModel,
            onBack = { onSelectGame(null) },
            onLudo = onLudo,
        )
        "snakes" -> SnakesHostForm(
            state = state,
            viewModel = viewModel,
            onBack = { onSelectGame(null) },
            onSnakes = onSnakes,
        )
        "memory" -> MemoryHostForm(
            state = state,
            viewModel = viewModel,
            onBack = { onSelectGame(null) },
            onMemory = onMemory,
        )
        "courtpiece" -> CourtpieceHostForm(
            state = state,
            viewModel = viewModel,
            onBack = { onSelectGame(null) },
            onCourtpiece = onCourtpiece,
        )
        "gadha" -> GadhaHostForm(
            state = state,
            viewModel = viewModel,
            onBack = { onSelectGame(null) },
            onGadha = onGadha,
        )
        "teenpatti" -> TeenpattiHostForm(
            state = state,
            viewModel = viewModel,
            onBack = { onSelectGame(null) },
            onTeenpatti = onTeenpatti,
        )
        else -> GamesLanding(
            onLudo = { onSelectGame("ludo") },
            onSnakes = { onSelectGame("snakes") },
            onMemory = { onSelectGame("memory") },
            onCourtpiece = { onSelectGame("courtpiece") },
            onGadha = { onSelectGame("gadha") },
            onTeenpatti = { onSelectGame("teenpatti") },
        )
    }
}

private data class GameLandingEntry(
    val title: String,
    val badge: String,
    val group: String,
    val description: String,
    val meta: List<String>,
    val onPlay: () -> Unit,
)

@Composable
private fun GamesLanding(
    onLudo: () -> Unit,
    onSnakes: () -> Unit,
    onMemory: () -> Unit,
    onCourtpiece: () -> Unit,
    onGadha: () -> Unit,
    onTeenpatti: () -> Unit,
) {
    var filter by remember { mutableStateOf("all") }
    val games = listOf(
        GameLandingEntry(
            title = "Ludo",
            badge = "Board",
            group = "board",
            description = "Roll sixes, race all four tokens home, and knock rivals back to base.",
            meta = listOf("2–4 players", "vs Bots & Friends"),
            onPlay = onLudo,
        ),
        GameLandingEntry(
            title = "Snakes & Ladders",
            badge = "Board",
            group = "board",
            description = "Climb ladders, dodge snakes, and sprint to square 100 in fast rounds.",
            meta = listOf("2–4 players", "Quick Board"),
            onPlay = onSnakes,
        ),
        GameLandingEntry(
            title = "Memory Match",
            badge = "Memory",
            group = "cards",
            description = "Flip cards to spot matching pairs in the fewest turns and beat your streak.",
            meta = listOf("1–2 players", "Solo & Pass & Play"),
            onPlay = onMemory,
        ),
        GameLandingEntry(
            title = "Court Piece",
            badge = "Cards",
            group = "cards",
            description = "Partner up opposite your teammate, call trump, and win 7 of 13 tricks.",
            meta = listOf("4 players · 2v2", "Classic & Hokm"),
            onPlay = onCourtpiece,
        ),
        GameLandingEntry(
            title = "Gadha Ladan",
            badge = "Cards",
            group = "cards",
            description = "Bhabhi / Thulla. Four players, the ace of spades leads, and the last player holding cards is the Gadha.",
            meta = listOf("4 players", "Free play"),
            onPlay = onGadha,
        ),
        GameLandingEntry(
            title = "Teen Patti",
            badge = "Cards",
            group = "cards",
            description = "3 cards, 3–6 players, play blind or seen. Play money only.",
            meta = listOf("3–6 players", "Play money"),
            onPlay = onTeenpatti,
        ),
    )
    val visible = if (filter == "all") games else games.filter { it.group == filter }
    LobbyScrollColumn {
        LobbyPageHeader(
            title = "Games",
            subtitle = "Board games, card classics, and quick challenges. Play solo, vs bots, or with friends.",
        )
        SegmentedChoice(
            selected = filter,
            options = listOf("all", "board", "cards"),
            onSelect = { filter = it },
            style = ChoiceStyle.Chip,
        ) {
            when (it) {
                "board" -> "Board"
                "cards" -> "Cards"
                else -> "All"
            }
        }
        visible.forEach { game ->
            GameLandingCard(game = game)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun GameLandingCard(game: GameLandingEntry) {
    HudPanel(modifier = Modifier.fillMaxWidth(), chrome = PokrChrome.Lobby) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    game.title,
                    color = PokrColors.Sidebar,
                    fontFamily = PokrFonts.Display,
                    fontWeight = FontWeight.Bold,
                    fontSize = 20.sp,
                    modifier = Modifier.weight(1f),
                )
                StatusChip(text = game.badge)
            }
            Text(
                game.description,
                color = PokrColors.InkStrongMuted,
                fontSize = 14.sp,
                lineHeight = 20.sp,
            )
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                game.meta.forEach { label ->
                    StatusChip(text = label)
                }
            }
            PokrPrimaryButton(
                text = "Play",
                onClick = game.onPlay,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

@Composable
private fun LearnEntryCard(onLearn: () -> Unit) {
    HudPanel(modifier = Modifier.fillMaxWidth(), chrome = PokrChrome.Lobby) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(
                "New to poker?",
                color = PokrColors.Sidebar,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.Bold,
                fontSize = 20.sp,
            )
            Text(
                "Learn in about 10 min",
                color = PokrColors.InkStrongMuted,
                fontSize = 14.sp,
                lineHeight = 20.sp,
            )
            PokrPrimaryButton(
                text = "Start learning",
                onClick = onLearn,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

@Composable
private fun LudoHostForm(
    state: LobbyUiState,
    viewModel: LobbyViewModel,
    onBack: () -> Unit,
    onLudo: (ludoId: String, invite: String) -> Unit,
) {
    val maxBots = (state.ludoMaxSeats - 1).coerceAtLeast(0)
    LobbyScrollColumn {
        PokrGhostButton(text = "← Games", onClick = onBack)
        LobbyPageHeader(
            title = "Ludo",
            subtitle = "Host a 2–4 player board, add bots, and share a 4–8 digit code.",
        )
        LobbySplitCard(imageRes = LobbyIllustrations.contests, imageAlt = "Host a Ludo board") {
            ChoiceRow(
                label = "Seats",
                selected = state.ludoMaxSeats,
                options = (2..4).toList(),
                onSelect = viewModel::onLudoMaxSeatsChange,
            )
            ChoiceRow(
                label = "Starting bots",
                selected = state.ludoBotCount.coerceAtMost(maxBots),
                options = (0..maxBots).toList(),
                onSelect = viewModel::onLudoBotCountChange,
            ) { if (it == 0) "None" else "$it" }
            if (state.signedIn) {
                FriendInvitePicker(
                    friends = state.friends,
                    groups = state.groups,
                    selectedIds = state.inviteFriendIds,
                    onChange = viewModel::onInviteFriendsChange,
                    disabled = state.busy,
                )
            }
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                PokrLabel("Room code (optional)")
                LobbyTextField(
                    value = state.ludoRoomCode,
                    onValueChange = viewModel::onLudoRoomCodeChange,
                    placeholder = "Auto · or 4–8 digits",
                    numeric = true,
                )
            }
            PokrPrimaryButton(
                text = "Create Ludo board",
                onClick = { viewModel.hostLudo(onLudo) },
                enabled = !state.busy,
                modifier = Modifier.fillMaxWidth(),
            )
            FieldHelp("No wallet, no buy-in — just the race home.")
        }
    }
}

@Composable
private fun SnakesHostForm(
    state: LobbyUiState,
    viewModel: LobbyViewModel,
    onBack: () -> Unit,
    onSnakes: (snakesId: String, invite: String) -> Unit,
) {
    val maxBots = (state.snakesMaxSeats - 1).coerceAtLeast(0)
    LobbyScrollColumn {
        PokrGhostButton(text = "← Games", onClick = onBack)
        LobbyPageHeader(
            title = "Snakes & Ladders",
            subtitle = "Climb ladders, slide down snakes. First to square 100 wins.",
        )
        LobbySplitCard(imageRes = LobbyIllustrations.contests, imageAlt = "Host Snakes & Ladders") {
            ChoiceRow(
                label = "Seats",
                selected = state.snakesMaxSeats,
                options = (2..4).toList(),
                onSelect = viewModel::onSnakesMaxSeatsChange,
            )
            ChoiceRow(
                label = "Starting bots",
                selected = state.snakesBotCount.coerceAtMost(maxBots),
                options = (0..maxBots).toList(),
                onSelect = viewModel::onSnakesBotCountChange,
            ) { if (it == 0) "None" else "$it" }
            if (state.signedIn) {
                FriendInvitePicker(
                    friends = state.friends,
                    groups = state.groups,
                    selectedIds = state.inviteFriendIds,
                    onChange = viewModel::onInviteFriendsChange,
                    disabled = state.busy,
                )
            }
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                PokrLabel("Room code (optional)")
                LobbyTextField(
                    value = state.snakesRoomCode,
                    onValueChange = viewModel::onSnakesRoomCodeChange,
                    placeholder = "Auto · or 4–8 digits",
                    numeric = true,
                )
            }
            PokrPrimaryButton(
                text = "Create Snakes board",
                onClick = { viewModel.hostSnakes(onSnakes) },
                enabled = !state.busy,
                modifier = Modifier.fillMaxWidth(),
            )
            FieldHelp("No wallet, no buy-in — just the climb.")
        }
    }
}

@Composable
private fun MemoryHostForm(
    state: LobbyUiState,
    viewModel: LobbyViewModel,
    onBack: () -> Unit,
    onMemory: (memoryId: String, invite: String) -> Unit,
) {
    val maxBots = (state.memoryMaxSeats - 1).coerceAtLeast(0)
    LobbyScrollColumn {
        PokrGhostButton(text = "← Games", onClick = onBack)
        LobbyPageHeader(
            title = "Memory Match",
            subtitle = "Flip cards, find pairs. Most matches when the grid clears wins.",
        )
        LobbySplitCard(imageRes = LobbyIllustrations.contests, imageAlt = "Host Memory Match") {
            ChoiceRow(
                label = "Seats",
                selected = state.memoryMaxSeats,
                options = (2..4).toList(),
                onSelect = viewModel::onMemoryMaxSeatsChange,
            )
            ChoiceRow(
                label = "Grid",
                selected = state.memoryGridSize,
                options = listOf(16, 36),
                onSelect = viewModel::onMemoryGridSizeChange,
            ) { if (it == 16) "4×4 · 16" else "6×6 · 36" }
            ChoiceRow(
                label = "Starting bots",
                selected = state.memoryBotCount.coerceAtMost(maxBots),
                options = (0..maxBots).toList(),
                onSelect = viewModel::onMemoryBotCountChange,
            ) { if (it == 0) "None" else "$it" }
            if (state.signedIn) {
                FriendInvitePicker(
                    friends = state.friends,
                    groups = state.groups,
                    selectedIds = state.inviteFriendIds,
                    onChange = viewModel::onInviteFriendsChange,
                    disabled = state.busy,
                )
            }
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                PokrLabel("Room code (optional)")
                LobbyTextField(
                    value = state.memoryRoomCode,
                    onValueChange = viewModel::onMemoryRoomCodeChange,
                    placeholder = "Auto · or 4–8 digits",
                    numeric = true,
                )
            }
            PokrPrimaryButton(
                text = "Create Memory board",
                onClick = { viewModel.hostMemory(onMemory) },
                enabled = !state.busy,
                modifier = Modifier.fillMaxWidth(),
            )
            FieldHelp("No wallet, no buy-in — just the matches.")
        }
    }
}

@Composable
private fun CourtpieceHostForm(
    state: LobbyUiState,
    viewModel: LobbyViewModel,
    onBack: () -> Unit,
    onCourtpiece: (courtpieceId: String, invite: String) -> Unit,
) {
    LobbyScrollColumn {
        PokrGhostButton(text = "← Games", onClick = onBack)
        LobbyPageHeader(
            title = "Court Piece",
            subtitle = "Four seats, partners opposite. Pick a rules variant, add bots, and deal.",
        )
        LobbySplitCard(imageRes = LobbyIllustrations.contests, imageAlt = "Host Court Piece") {
            ChoiceRowString(
                label = "Rules",
                selected = state.courtpieceRules,
                options = courtpieceRuleOptions(state.courtpieceRules),
                onSelect = viewModel::onCourtpieceRulesChange,
            ) { courtpieceRuleLabel(it) }
            ChoiceRow(
                label = "Starting bots",
                selected = state.courtpieceBotCount.coerceIn(0, 3),
                options = (0..3).toList(),
                onSelect = viewModel::onCourtpieceBotCountChange,
            ) { if (it == 0) "None" else "$it" }
            if (state.signedIn) {
                FriendInvitePicker(
                    friends = state.friends,
                    groups = state.groups,
                    selectedIds = state.inviteFriendIds,
                    onChange = viewModel::onInviteFriendsChange,
                    disabled = state.busy,
                )
            }
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                PokrLabel("Room code (optional)")
                LobbyTextField(
                    value = state.courtpieceRoomCode,
                    onValueChange = viewModel::onCourtpieceRoomCodeChange,
                    placeholder = "Auto · or 4–8 digits",
                    numeric = true,
                )
            }
            PokrPrimaryButton(
                text = "Create Court Piece table",
                onClick = { viewModel.hostCourtpiece(onCourtpiece) },
                enabled = !state.busy,
                modifier = Modifier.fillMaxWidth(),
            )
            FieldHelp("Always 4 seats. Partners are 0↔2 and 1↔3.")
        }
    }
}

private fun courtpieceRuleOptions(current: String): List<String> {
    val base = listOf("single_sir", "double_sir", "classic")
    return if (current in base) base else base + current
}

private fun courtpieceRuleLabel(value: String): String = when (value) {
    "single_sir" -> "Single Sir"
    "double_sir" -> "Double Sir"
    "classic" -> "Classic"
    "classic_full" -> "Classic Full"
    "hokm" -> "Hokm"
    else -> value
}

@Composable
fun ContestsTab(
    state: LobbyUiState,
    viewModel: LobbyViewModel,
    onContest: (contestId: String) -> Unit,
    onProfile: () -> Unit,
) {
    LaunchedEffect(Unit) { viewModel.refreshPublicContests() }
    LobbyScrollColumn {
        LobbyPageHeader(
            title = "Host Contests",
            subtitle = "Host a room for friends in a Knockout freezeout or a fixed run of hands, set the max table size, invite people, and start when the seats look right.",
        )
        LobbySplitCard(imageRes = LobbyIllustrations.contests, imageAlt = "Host a knockout contest") {
            ChoiceRowString(
                label = "Contest format",
                selected = state.contestMode,
                options = listOf("chips", "rounds"),
                onSelect = viewModel::onContestModeChange,
                style = ChoiceStyle.Segmented,
            ) { if (it == "rounds") "Rounds" else "Knockout" }
            ChoiceRow(
                label = "Max table size",
                selected = state.contestFieldSize,
                options = (2..9).toList(),
                onSelect = viewModel::onContestFieldSizeChange,
            )
            if (state.contestMode == "rounds") {
                ChoiceRow(
                    label = "Hands",
                    selected = state.contestHandLimit,
                    options = listOf(10, 15, 20, 30, 50),
                    onSelect = viewModel::onContestHandLimitChange,
                )
            }
            if (state.signedIn) {
                FriendInvitePicker(
                    friends = state.friends,
                    groups = state.groups,
                    selectedIds = state.inviteFriendIds,
                    onChange = viewModel::onInviteFriendsChange,
                    disabled = state.busy,
                )
            }
            PokrPrimaryButton(
                text = "Create contest",
                onClick = { viewModel.createContest(onContest) },
                enabled = !state.busy,
                modifier = Modifier.fillMaxWidth(),
            )
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                PokrLabel("Contest code")
                LobbyTextField(
                    value = state.contestInvite,
                    onValueChange = viewModel::onContestInviteChange,
                    placeholder = "4–8 digit code",
                    numeric = true,
                )
            }
            PokrGhostButton(
                text = "Join contest",
                onClick = { viewModel.joinContest(onContest) },
                enabled = !state.busy && state.contestInvite.isNotBlank(),
                modifier = Modifier.fillMaxWidth(),
            )
            if (state.publicContests.isNotEmpty()) {
                PokrLabel("Open now")
                state.publicContests.take(8).forEach { contest ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(contest.name, color = PokrColors.Sidebar, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                            Text(
                                "${if (contest.mode == "rounds") "Rounds" else "Knockout"} · ${contest.entrants.size}/${contest.fieldSize} · ${contest.status}",
                                color = PokrColors.InkStrongMuted,
                                fontSize = 12.sp,
                            )
                        }
                        PokrGhostButton(text = "Open", onClick = { onContest(contest.id) })
                    }
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Your contests", color = PokrColors.InkStrongMuted, fontSize = 14.sp)
                PokrGhostButton(text = "Profile →", onClick = onProfile)
            }
        }
    }
}

@Composable
private fun PlayModeSelect(
    playMode: String,
    onPlayMode: (String) -> Unit,
) {
    SegmentedChoice(
        selected = playMode,
        options = listOf("host", "join"),
        onSelect = onPlayMode,
        style = ChoiceStyle.Segmented,
    ) { if (it == "join") "Join" else "Host" }
}

@Composable
fun OfflineTab(
    state: LobbyUiState,
    viewModel: LobbyViewModel,
    onOffline: (seats: Int, bots: Int, name: String) -> Unit,
) {
    LobbyScrollColumn {
        LobbyPageHeader(
            title = "Offline Arena",
            subtitle = "Train against bots on this device with the same Hold'em rules as live tables, no connection or lobby, and a seat count you choose before the first deal.",
        )
        OfflineSetupCard(state = state, viewModel = viewModel, onOffline = onOffline)
    }
}

@Composable
private fun OfflineSetupCard(
    state: LobbyUiState,
    viewModel: LobbyViewModel,
    onOffline: (seats: Int, bots: Int, name: String) -> Unit,
) {
    val bots = (state.offlineSeats - 1).coerceAtLeast(1)
    LobbySplitCard(imageRes = LobbyIllustrations.offline, imageAlt = "You versus a bot") {
        if (!state.signedIn) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                PokrLabel("Display name")
                LobbyTextField(value = state.name, onValueChange = viewModel::onNameChange)
            }
        }
        ChoiceRow(
            label = "Table size",
            selected = state.offlineSeats,
            options = (2..9).toList(),
            onSelect = viewModel::onOfflineSeatsChange,
        )
        FieldHelp(
            if (state.offlineSeats == 2) {
                "Heads-up — you vs 1 bot"
            } else {
                "${state.offlineSeats}-handed · you + $bots bots"
            },
        )
        PokrPrimaryButton(
            text = if (state.offlineSeats == 2) "Start heads-up" else "Start ${state.offlineSeats}-handed",
            onClick = { viewModel.offline(onOffline) },
            modifier = Modifier.fillMaxWidth(),
        )
        FieldHelp("Opens instantly · progress stays on this device")
    }
}

@Composable
private fun GadhaHostForm(
    state: LobbyUiState,
    viewModel: LobbyViewModel,
    onBack: () -> Unit,
    onGadha: (gadhaId: String, invite: String) -> Unit,
) {
    LobbyScrollColumn {
        PokrGhostButton(text = "← Games", onClick = onBack)
        LobbyPageHeader(
            title = "Gadha Ladan",
            subtitle = "Four players. The ace of spades leads. Last player holding cards is the Gadha. Free play.",
        )
        ChoiceRow(
            label = "Starting bots",
            selected = state.gadhaBotCount.coerceIn(0, 3),
            options = (0..3).toList(),
            onSelect = viewModel::onGadhaBotCountChange,
        ) { if (it == 0) "None" else "$it" }
        FieldHelp("Follow suit. A card off suit is a thulla and ends the round. Safe players earn +1 Whuffie.")
        PokrPrimaryButton(
            text = "Create Gadha Ladan table",
            onClick = { viewModel.hostGadha(onGadha) },
            enabled = !state.busy,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

@Composable
private fun TeenpattiHostForm(
    state: LobbyUiState,
    viewModel: LobbyViewModel,
    onBack: () -> Unit,
    onTeenpatti: (teenpattiId: String, invite: String) -> Unit,
) {
    LobbyScrollColumn {
        PokrGhostButton(text = "← Games", onClick = onBack)
        LobbyPageHeader(
            title = "Teen Patti",
            subtitle = "Three cards. Play blind or seen. Play money, no rake.",
        )
        ChoiceRow(
            label = "Boot",
            selected = state.teenpattiBoot,
            options = listOf(10, 20, 50, 100),
            onSelect = viewModel::onTeenpattiBootChange,
        ) { "$it" }
        ChoiceRow(
            label = "Starting bots",
            selected = state.teenpattiBotCount.coerceIn(0, 5),
            options = (0..5).toList(),
            onSelect = viewModel::onTeenpattiBotCountChange,
        ) { if (it == 0) "None" else "$it" }
        FieldHelp("A seen player bets twice a blind player. Show when two remain.")
        PokrPrimaryButton(
            text = "Create Teen Patti table",
            onClick = { viewModel.hostTeenpatti(onTeenpatti) },
            enabled = !state.busy,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}
