package com.pokr.android.feature.lobby

import android.content.Intent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import com.pokr.android.core.designsystem.PokrChrome
import com.pokr.android.core.designsystem.PokrColors
import com.pokr.android.core.designsystem.PokrGhostButton
import com.pokr.android.core.designsystem.PokrPrimaryButton
import com.pokr.android.core.designsystem.HudPanel
import com.pokr.android.core.designsystem.LockPortraitOrientation
import com.pokr.android.core.designsystem.StatusChip
import com.pokr.android.core.model.ContestHandSummaryDto
import com.pokr.android.core.model.formatHandWhen
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject

@Composable
fun ContestScreen(
    onBack: () -> Unit,
    onOpenTable: (tableId: String) -> Unit,
    modifier: Modifier = Modifier,
    viewModel: ContestViewModel = hiltViewModel(),
) {
    LockPortraitOrientation()
    val state by viewModel.uiState.collectAsState()
    val contest = state.contest
    val userId = state.userId
    val context = LocalContext.current
    var confirmRematch by remember { mutableStateOf(false) }

    LaunchedEffect(contest, userId) {
        val tableId = viewModel.assignedTableId()
        if (tableId != null && contest?.status == "running") {
            onOpenTable(tableId)
        }
    }
    LaunchedEffect(contest?.id, contest?.status) {
        if (contest?.status == "completed") viewModel.loadHands()
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(PokrColors.Mushroom)
            .statusBarsPadding()
            .navigationBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        PokrGhostButton(text = "← Lobby", onClick = onBack)

        if (contest == null) {
            Text(
                text = state.error ?: "Loading contest…",
                color = if (state.error != null) PokrColors.Danger else PokrColors.InkStrongMuted,
            )
            return@Column
        }

        StatusChip(
            text = "${if (contest.mode == "rounds") "Rounds" else "Knockout"} · ${contest.status}",
            chrome = PokrChrome.Lobby,
        )
        Text(
            text = contest.name,
            color = PokrColors.Sidebar,
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.Bold,
        )
        Text(
            text = buildString {
                append("Code ${contest.inviteCode} · ${contest.entrants.size}/${contest.fieldSize} · stack ${contest.startingStack}")
                if (contest.mode == "rounds") {
                    val handLimit = contest.handLimit
                    if (handLimit != null) {
                        append(" · hand ${minOf(contest.handsPlayed, handLimit)}/$handLimit")
                    }
                }
            },
            color = PokrColors.InkStrongMuted,
            fontSize = 13.sp,
        )
        Text(
            text = if (contest.mode == "rounds") {
                "Fixed hands with top-ups. Chip leader wins when the session ends."
            } else {
                "Equal stacks, no top-ups. Last player standing wins."
            },
            color = PokrColors.InkStrongMuted.copy(alpha = 0.85f),
            fontSize = 12.sp,
        )

        val isHost = contest.hostUserId == userId
        val registered = contest.entrants.any { it.userId == userId }

        if (contest.status == "registering") {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (!registered) {
                    PokrPrimaryButton(
                        text = "Register",
                        onClick = viewModel::register,
                        enabled = !state.busy && userId != null,
                    )
                } else if (!isHost) {
                    PokrGhostButton(
                        text = "Unregister",
                        onClick = viewModel::unregister,
                        enabled = !state.busy,
                    )
                }
                if (isHost) {
                    PokrPrimaryButton(
                        text = "Start now",
                        onClick = viewModel::start,
                        enabled = !state.busy,
                    )
                }
            }
            if (isHost) {
                val exclude = (contest.entrants.map { it.userId } + contest.pendingInvites.map { it.userId }).toSet()
                FriendInvitePicker(
                    friends = state.friends,
                    groups = state.groups,
                    selectedIds = state.inviteFriendIds,
                    onChange = viewModel::onInviteFriendsChange,
                    excludeUserIds = exclude,
                    disabled = state.busy,
                    title = "Invite more friends",
                )
                if (state.inviteFriendIds.isNotEmpty()) {
                    PokrPrimaryButton(
                        text = "Send ${state.inviteFriendIds.size} invite${if (state.inviteFriendIds.size == 1) "" else "s"}",
                        onClick = viewModel::sendInvites,
                        enabled = !state.busy,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }

        val assigned = contest.assignments.find { it.userId == userId }?.tableId
        if (assigned != null && contest.status == "running") {
            PokrPrimaryButton(
                text = "Go to table",
                onClick = { onOpenTable(assigned) },
                modifier = Modifier.fillMaxWidth(),
            )
        }

        val roundsHandLimit = contest.handLimit
        if (contest.status == "running" && contest.mode == "rounds" && roundsHandLimit != null) {
            HudPanel(modifier = Modifier.fillMaxWidth(), chrome = PokrChrome.Lobby) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("PROGRESS", color = PokrColors.InkStrongMuted, fontWeight = FontWeight.Bold)
                    Text(
                        "Hand ${minOf(contest.handsPlayed, roundsHandLimit)} of $roundsHandLimit",
                        color = PokrColors.InkStrong,
                        fontSize = 14.sp,
                    )
                }
            }
        }

        HudPanel(modifier = Modifier.fillMaxWidth(), chrome = PokrChrome.Lobby) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("ENTRANTS", color = PokrColors.InkStrongMuted, fontWeight = FontWeight.Bold)
                contest.entrants.forEach { e ->
                    val place = contest.placements.find { it.userId == e.userId }?.place
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = buildString {
                                append(e.name)
                                if (e.isBot == true) append(" · bot")
                                if (e.userId == contest.hostUserId) append(" · host")
                            },
                            color = PokrColors.InkStrong,
                            fontSize = 14.sp,
                        )
                        if (place != null) {
                            Text("#$place", color = PokrColors.Sidebar, fontSize = 13.sp)
                        }
                    }
                }
                contest.pendingInvites.forEach { inv ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = inv.name,
                            color = PokrColors.InkStrongMuted,
                            fontSize = 14.sp,
                        )
                        Text(
                            text = "Invited",
                            color = PokrColors.InkStrongMuted,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
            }
        }

        if (contest.placements.isNotEmpty()) {
            HudPanel(modifier = Modifier.fillMaxWidth(), chrome = PokrChrome.Lobby) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("STANDINGS", color = PokrColors.InkStrongMuted, fontWeight = FontWeight.Bold)
                    contest.placements.sortedBy { it.place }.forEach { p ->
                        val prize = p.prizeWhuffies ?: 0
                        val chips = p.prizeChips ?: 0
                        val prizeLabel = buildString {
                            if (chips > 0) append("  +$chips chips")
                            when {
                                prize == 1 -> append("  +1 Whuffie")
                                prize > 1 -> append("  +$prize Whuffies")
                            }
                        }
                        Text(
                            "#${p.place}  ${p.name}$prizeLabel",
                            color = PokrColors.InkStrong,
                            fontSize = 14.sp,
                        )
                    }
                }
            }
        }

        if (contest.status == "completed") {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                PokrGhostButton(
                    text = "Share",
                    onClick = {
                        val send = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_SUBJECT, contest.name)
                            putExtra(
                                Intent.EXTRA_TEXT,
                                "${contest.name}\nCode ${contest.inviteCode}",
                            )
                        }
                        context.startActivity(Intent.createChooser(send, "Share contest"))
                    },
                )
                if (state.canRematch()) {
                    PokrPrimaryButton(
                        text = "Rematch",
                        onClick = { confirmRematch = true },
                        enabled = !state.busy,
                    )
                }
            }
            state.rematchNote?.let {
                Text(it, color = PokrColors.Positive, fontSize = 14.sp)
            }
            val series = remember(state.hands) { chipSeries(state.hands) }
            if (series.size >= 2) {
                HudPanel(modifier = Modifier.fillMaxWidth(), chrome = PokrChrome.Lobby) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Chip line", color = PokrColors.InkStrong, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        ChipLine(series)
                    }
                }
            }
            HudPanel(modifier = Modifier.fillMaxWidth(), chrome = PokrChrome.Lobby) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Hands", color = PokrColors.InkStrongMuted, fontWeight = FontWeight.Bold)
                    when {
                        state.handsLoading && state.hands.isEmpty() -> Text(
                            "Loading hands…",
                            color = PokrColors.InkStrongMuted,
                            fontSize = 14.sp,
                        )
                        state.handsError != null && state.hands.isEmpty() -> Text(
                            state.handsError ?: "",
                            color = PokrColors.Danger,
                            fontSize = 14.sp,
                        )
                        state.hands.isEmpty() -> Text(
                            "No hands saved for this contest.",
                            color = PokrColors.InkStrongMuted,
                            fontSize = 14.sp,
                        )
                        else -> state.hands.sortedBy { it.handNumber }.forEach { hand ->
                            val winner = hand.winners.firstOrNull()
                            val whenText = formatHandWhen(hand.startedAt ?: hand.endedAt ?: 0L)
                            Text(
                                text = buildString {
                                    append("Hand ${hand.handNumber}")
                                    if (winner != null) {
                                        append(" · ${winner.name}")
                                        winner.handName?.let { append(" · $it") }
                                        if (winner.amount > 0) append(" · ${winner.amount}")
                                    }
                                    if (whenText.isNotBlank()) append(" · $whenText")
                                },
                                color = PokrColors.InkStrong,
                                fontSize = 14.sp,
                            )
                        }
                    }
                }
            }
        }

        if (confirmRematch) {
            AlertDialog(
                onDismissRequest = { confirmRematch = false },
                title = { Text("Rematch") },
                text = { Text("Start a new contest with the same buy-in and format?") },
                confirmButton = {
                    TextButton(
                        onClick = {
                            confirmRematch = false
                            viewModel.rematch()
                        },
                    ) { Text("Start rematch") }
                },
                dismissButton = {
                    TextButton(onClick = { confirmRematch = false }) { Text("Cancel") }
                },
            )
        }

        state.error?.let { StatusChip(text = it, accent = PokrColors.Danger) }
    }
}

private data class StackPoint(val userId: String, val name: String, val stack: Int)

private data class HandStacks(val handNumber: Int, val players: List<StackPoint>)

private fun chipSeries(hands: List<ContestHandSummaryDto>): List<HandStacks> {
    val series = mutableListOf<HandStacks>()
    for (hand in hands.sortedBy { it.handNumber }) {
        val root = hand.resultJson.asObject() ?: continue
        val players = root["players"] as? JsonArray ?: continue
        val points = players.mapNotNull { el ->
            try {
                val rec = el as? JsonObject ?: return@mapNotNull null
                val id = (rec["userId"] as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null
                val stackEl = rec["stack"] as? JsonPrimitive ?: return@mapNotNull null
                if (stackEl.isString) return@mapNotNull null
                val stack = stackEl.intOrNull
                    ?: stackEl.content.toDoubleOrNull()?.takeIf { it % 1.0 == 0.0 }?.toInt()
                    ?: return@mapNotNull null
                val name = (rec["name"] as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() } ?: "Player"
                StackPoint(id, name, stack)
            } catch (_: Exception) {
                null
            }
        }
        if (points.isNotEmpty()) series += HandStacks(hand.handNumber, points)
    }
    return series
}

private fun kotlinx.serialization.json.JsonElement?.asObject(): JsonObject? {
    return when (this) {
        is JsonObject -> this
        is JsonPrimitive -> {
            val text = contentOrNull ?: return null
            runCatching { com.pokr.android.core.network.PokrJson.parseToJsonElement(text).jsonObject }.getOrNull()
        }
        else -> null
    }
}

@Composable
private fun ChipLine(series: List<HandStacks>) {
    val palette = listOf(
        PokrColors.Sidebar,
        PokrColors.Positive,
        PokrColors.Danger,
        PokrColors.Brass,
        PokrColors.Patina,
    )
    val ids = series.flatMap { row -> row.players.map { it.userId to it.name } }.distinctBy { it.first }
    Canvas(
        modifier = Modifier
            .fillMaxWidth()
            .height(140.dp),
    ) {
        val values = series.flatMap { row -> row.players.map { it.stack } }
        val min = values.minOrNull() ?: 0
        val max = values.maxOrNull() ?: 1
        val span = (max - min).coerceAtLeast(1).toFloat()
        val pad = 12.dp.toPx()
        fun x(index: Int): Float {
            if (series.size <= 1) return size.width / 2f
            return pad + index * (size.width - pad * 2f) / (series.size - 1)
        }
        fun y(stack: Int): Float = pad + (max - stack) / span * (size.height - pad * 2f)
        ids.forEachIndexed { colorIndex, (id, _) ->
            val color = palette[colorIndex % palette.size]
            val points = series.mapIndexedNotNull { index, row ->
                row.players.find { it.userId == id }?.let { Offset(x(index), y(it.stack)) }
            }
            for (i in 0 until points.lastIndex) {
                drawLine(color, points[i], points[i + 1], strokeWidth = 4f, cap = StrokeCap.Round)
            }
        }
    }
    ids.forEachIndexed { index, (_, name) ->
        Text(
            name,
            color = palette[index % palette.size],
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
        )
    }
}
