package com.pokr.android.feature.table

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pokr.android.core.designsystem.PlayerAvatar
import com.pokr.android.core.designsystem.PokrChoiceChip
import com.pokr.android.core.designsystem.PokrChrome
import com.pokr.android.core.designsystem.PokrColors
import com.pokr.android.core.designsystem.PokrFonts
import com.pokr.android.core.designsystem.PokrGhostButton
import com.pokr.android.core.designsystem.PokrPrimaryButton
import com.pokr.android.core.designsystem.PokrRadius
import com.pokr.android.core.designsystem.PokrTableSurface
import com.pokr.android.core.designsystem.formatChips
import com.pokr.android.core.designsystem.seatAngleForHero
import com.pokr.android.core.model.PublicBotGroup
import com.pokr.android.core.model.PublicPlayer
import com.pokr.android.core.model.PublicTable
import kotlin.math.cos
import kotlin.math.sin
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * Pre-hand waiting room. Seat count stays on the table config because
 * [com.pokr.android.feature.table.TableViewModel] has no seat-limit call.
 * The 3-2-1 countdown is local. Cancel aborts before [onStart] is sent.
 */
@Composable
fun HoldemWaitingRoom(
    table: PublicTable,
    userId: String?,
    spectating: Boolean,
    inviteCode: String?,
    tableId: String,
    webBaseUrl: String,
    tableColorId: Int,
    botGroups: List<PublicBotGroup>,
    botGroupId: String?,
    landscape: Boolean,
    onSit: (Int) -> Unit,
    onStart: () -> Unit,
    onAddBots: (Int) -> Unit,
    onSelectBotGroup: (String) -> Unit,
    onRemoveBots: () -> Unit,
    onSitToPlay: () -> Unit,
    onOpenChat: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var detailsOpen by remember { mutableStateOf(false) }
    var shareOpen by remember { mutableStateOf(false) }
    var codeCopied by remember { mutableStateOf(false) }
    var tick by remember { mutableIntStateOf(0) }
    var countdownJob by remember { mutableStateOf<Job?>(null) }
    var countdownAborted by remember { mutableStateOf(false) }

    val myPlayer = table.players.find { it.userId == userId }
    val isHost = userId != null && table.hostUserId == userId
    val emptySeats = table.players.count { it.status == "empty" }
    val seated = table.players.count { it.userId != null && it.status != "empty" }
    val botSeats = table.players.count { it.userId?.startsWith("bot:") == true }
    val isTournament = table.tournament != null
    val canAddBot = !spectating && !isTournament && emptySeats > 0
    val addCount = minOf(3, emptySeats.coerceAtLeast(1))
    val blockReason = startBlockReason(table, userId, spectating)
    val heroSeat = myPlayer?.seat
    val code = inviteCode?.takeIf { it.isNotBlank() }

    fun copyText(text: String) {
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        clipboard.setPrimaryClip(ClipData.newPlainText("Pokr room code", text))
    }

    fun cancelCountdown() {
        countdownAborted = true
        countdownJob?.cancel()
        countdownJob = null
        tick = 0
    }

    fun beginCountdown() {
        if (blockReason != null || countdownJob?.isActive == true) return
        countdownAborted = false
        countdownJob = scope.launch {
            for (n in 3 downTo 1) {
                if (countdownAborted || !isActive) return@launch
                tick = n
                delay(1000)
            }
            tick = 0
            countdownJob = null
            if (!countdownAborted && isActive) onStart()
        }
    }

    Box(modifier = modifier.fillMaxSize()) {
        Column(modifier = Modifier.fillMaxSize()) {
            Column(
                modifier = Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (code != null) {
                    RoomCodeBar(
                        code = code,
                        copied = codeCopied,
                        onCopy = {
                            copyText(code)
                            codeCopied = true
                            scope.launch {
                                delay(2000)
                                codeCopied = false
                            }
                        },
                        onShare = { shareOpen = true },
                    )
                }

                WaitingFelt(
                    table = table,
                    userId = userId,
                    heroSeat = heroSeat,
                    seated = seated,
                    tick = tick,
                    canSit = !spectating,
                    landscape = landscape,
                    tableColorId = tableColorId,
                    onSit = onSit,
                )

                RoomDetailsCard(
                    table = table,
                    seated = seated,
                    expanded = detailsOpen,
                    onToggle = { detailsOpen = !detailsOpen },
                )

                if (canAddBot || botSeats > 0) {
                    BotControls(
                        botGroups = botGroups,
                        botGroupId = botGroupId,
                        canAddBot = canAddBot,
                        addCount = addCount,
                        emptySeats = emptySeats,
                        botSeats = botSeats,
                        onSelectBotGroup = onSelectBotGroup,
                        onAddBots = onAddBots,
                        onRemoveBots = onRemoveBots,
                    )
                }

                PokrGhostButton(
                    text = "Chat",
                    onClick = onOpenChat,
                    chrome = PokrChrome.Play,
                    modifier = Modifier.fillMaxWidth(),
                )
            }

            WaitingFooter(
                isHost = isHost,
                spectating = spectating,
                ready = myPlayer?.ready == true,
                blockReason = blockReason,
                counting = tick > 0,
                tick = tick,
                onStart = { beginCountdown() },
                onCancelStart = { cancelCountdown() },
                onToggleReady = onStart,
                onSitToPlay = onSitToPlay,
            )
        }

        if (shareOpen && code != null && tableId.isNotBlank()) {
            ShareTableSheet(
                code = code,
                link = buildTableJoinLink(webBaseUrl, tableId, code),
                shareText = buildTableJoinShareText(webBaseUrl, tableId, code),
                onDismiss = { shareOpen = false },
            )
        }
    }
}

@Composable
private fun RoomCodeBar(
    code: String,
    copied: Boolean,
    onCopy: () -> Unit,
    onShare: () -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                "Room code",
                color = PokrColors.CreamMuted,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
            )
            Text(
                code,
                color = PokrColors.Cream,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.Bold,
                fontSize = 22.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        PokrGhostButton(
            text = if (copied) "Copied" else "Copy",
            onClick = onCopy,
            chrome = PokrChrome.Play,
        )
        PokrGhostButton(
            text = "Share",
            onClick = onShare,
            chrome = PokrChrome.Play,
        )
    }
}

@Composable
private fun WaitingFelt(
    table: PublicTable,
    userId: String?,
    heroSeat: Int?,
    seated: Int,
    tick: Int,
    canSit: Boolean,
    landscape: Boolean,
    tableColorId: Int,
    onSit: (Int) -> Unit,
) {
    val maxSeats = table.config.maxSeats.coerceAtLeast(1)
    BoxWithConstraints(
        modifier = Modifier
            .fillMaxWidth()
            .height(if (landscape) 220.dp else 300.dp),
    ) {
        PokrTableSurface(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 36.dp, vertical = 46.dp),
            tableColorId = tableColorId,
        ) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    if (tick > 0) {
                        Text(
                            "$tick",
                            color = PokrColors.Cream,
                            fontFamily = PokrFonts.Display,
                            fontWeight = FontWeight.Bold,
                            fontSize = 48.sp,
                        )
                        Text(
                            "Starting",
                            color = PokrColors.Cream.copy(alpha = 0.85f),
                            fontSize = 13.sp,
                        )
                    } else {
                        Text(
                            "$seated / $maxSeats seated",
                            color = PokrColors.Cream,
                            fontFamily = PokrFonts.Display,
                            fontWeight = FontWeight.Bold,
                            fontSize = 18.sp,
                        )
                        Text(
                            "Blinds ${formatChips(table.config.smallBlind)}/${formatChips(table.config.bigBlind)}",
                            color = PokrColors.Cream.copy(alpha = 0.8f),
                            fontSize = 12.sp,
                        )
                    }
                }
            }
        }

        table.players.forEach { player ->
            val angle = seatAngleForHero(player.seat, maxSeats, heroSeat)
            val rad = Math.toRadians(angle)
            val x = maxWidth * (0.5f + cos(rad).toFloat() * 0.42f)
            val y = maxHeight * (0.5f + sin(rad).toFloat() * 0.40f)
            WaitingSeat(
                player = player,
                isSelf = player.userId != null && player.userId == userId,
                isHost = player.userId != null && player.userId == table.hostUserId,
                canSit = canSit && player.status == "empty",
                onSit = { onSit(player.seat) },
                modifier = Modifier
                    .offset(x = x - 36.dp, y = y - 28.dp)
                    .width(72.dp),
            )
        }
    }
}

@Composable
private fun WaitingSeat(
    player: PublicPlayer,
    isSelf: Boolean,
    isHost: Boolean,
    canSit: Boolean,
    onSit: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val occupied = player.userId != null && player.status != "empty"
    val bot = player.userId?.startsWith("bot:") == true
    Column(
        modifier = modifier,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        if (occupied) {
            PlayerAvatar(
                avatarId = player.avatarId,
                avatarUrl = player.avatarUrl,
                userId = player.userId,
                size = 44.dp,
                selected = isSelf || isHost,
            )
            Text(
                player.name ?: "Seat ${player.seat + 1}",
                color = PokrColors.Cream,
                fontSize = 10.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                textAlign = TextAlign.Center,
            )
            val tag = when {
                isHost -> "Host"
                isSelf -> "You"
                bot -> "Bot"
                else -> null
            }
            if (tag != null) {
                Text(
                    tag,
                    color = PokrColors.BrassLight,
                    fontSize = 9.sp,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        } else {
            Box(
                modifier = Modifier
                    .size(44.dp)
                    .clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.14f))
                    .border(1.dp, Color.White.copy(alpha = 0.45f), CircleShape)
                    .then(if (canSit) Modifier.clickable(onClick = onSit) else Modifier),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    "+",
                    color = PokrColors.Cream,
                    fontFamily = PokrFonts.Display,
                    fontWeight = FontWeight.Bold,
                    fontSize = 20.sp,
                )
            }
            Text(
                if (canSit) "Sit" else "Open",
                color = PokrColors.Cream.copy(alpha = 0.85f),
                fontSize = 10.sp,
                fontWeight = FontWeight.SemiBold,
            )
        }
    }
}

@Composable
private fun RoomDetailsCard(
    table: PublicTable,
    seated: Int,
    expanded: Boolean,
    onToggle: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(PokrRadius.Lg))
            .background(PokrColors.InkPanel.copy(alpha = 0.92f))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable(onClick = onToggle),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                "Room details",
                color = PokrColors.Cream,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.SemiBold,
                fontSize = 16.sp,
            )
            Text(
                if (expanded) "Hide" else "Show",
                color = PokrColors.Brass,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.SemiBold,
                fontSize = 13.sp,
            )
        }
        if (expanded) {
            DetailLine("Stakes", "${formatChips(table.config.smallBlind)}/${formatChips(table.config.bigBlind)}")
            DetailLine("Buy-in", formatChips(table.config.buyIn))
            DetailLine("Seats", "$seated of ${table.config.maxSeats}")
        } else {
            Text(
                "Blinds ${formatChips(table.config.smallBlind)}/${formatChips(table.config.bigBlind)} · ${table.config.maxSeats} seats",
                color = PokrColors.CreamMuted,
                fontSize = 13.sp,
            )
        }
    }
}

@Composable
private fun DetailLine(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(label, color = PokrColors.CreamMuted, fontSize = 14.sp)
        Text(
            value,
            color = PokrColors.Cream,
            fontFamily = PokrFonts.Display,
            fontWeight = FontWeight.SemiBold,
            fontSize = 14.sp,
        )
    }
}

@Composable
private fun BotControls(
    botGroups: List<PublicBotGroup>,
    botGroupId: String?,
    canAddBot: Boolean,
    addCount: Int,
    emptySeats: Int,
    botSeats: Int,
    onSelectBotGroup: (String) -> Unit,
    onAddBots: (Int) -> Unit,
    onRemoveBots: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(PokrRadius.Lg))
            .background(PokrColors.InkPanel.copy(alpha = 0.92f))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(
            "Bots",
            color = PokrColors.Cream,
            fontFamily = PokrFonts.Display,
            fontWeight = FontWeight.SemiBold,
            fontSize = 16.sp,
        )
        if (canAddBot && botGroups.size > 1) {
            val selected = botGroupId ?: botGroups.first().id
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                botGroups.forEach { group ->
                    PokrChoiceChip(
                        text = group.name.ifBlank { group.id },
                        selected = group.id == selected,
                        onClick = { onSelectBotGroup(group.id) },
                        chrome = PokrChrome.Play,
                    )
                }
            }
        }
        if (canAddBot) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                PokrGhostButton(
                    text = if (addCount == 1) "Add a bot" else "Add $addCount bots",
                    onClick = { onAddBots(addCount) },
                    chrome = PokrChrome.Play,
                    modifier = Modifier.weight(1f),
                )
                if (emptySeats > addCount) {
                    PokrGhostButton(
                        text = "Fill seats",
                        onClick = { onAddBots(emptySeats) },
                        chrome = PokrChrome.Play,
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }
        if (botSeats > 0) {
            PokrGhostButton(
                text = "Remove bots",
                onClick = onRemoveBots,
                chrome = PokrChrome.Play,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

@Composable
private fun WaitingFooter(
    isHost: Boolean,
    spectating: Boolean,
    ready: Boolean,
    blockReason: String?,
    counting: Boolean,
    tick: Int,
    onStart: () -> Unit,
    onCancelStart: () -> Unit,
    onToggleReady: () -> Unit,
    onSitToPlay: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        if (counting) {
            Text(
                "Starting in $tick",
                color = PokrColors.Cream,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.Bold,
                fontSize = 16.sp,
            )
            if (isHost) {
                PokrGhostButton(
                    text = "Cancel start",
                    onClick = onCancelStart,
                    chrome = PokrChrome.Play,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            return
        }
        if (spectating) {
            Text(
                "Spectating. Take a seat to play.",
                color = PokrColors.CreamMuted,
                fontSize = 13.sp,
                textAlign = TextAlign.Center,
            )
            PokrPrimaryButton(
                text = "Sit down",
                onClick = onSitToPlay,
                modifier = Modifier.fillMaxWidth(),
            )
            return
        }
        if (isHost) {
            if (ready) {
                PokrGhostButton(
                    text = "Not ready",
                    onClick = onToggleReady,
                    chrome = PokrChrome.Play,
                    modifier = Modifier.fillMaxWidth(),
                )
            } else {
                PokrPrimaryButton(
                    text = "Start",
                    onClick = onStart,
                    enabled = blockReason == null,
                    modifier = Modifier.fillMaxWidth(),
                )
                if (blockReason != null) {
                    Text(
                        blockReason,
                        color = PokrColors.CreamMuted,
                        fontSize = 13.sp,
                        textAlign = TextAlign.Center,
                    )
                }
            }
            return
        }
        Text(
            "Waiting for the host to start",
            color = PokrColors.CreamMuted,
            fontSize = 13.sp,
            textAlign = TextAlign.Center,
        )
        if (ready) {
            PokrGhostButton(
                text = "Not ready",
                onClick = onToggleReady,
                chrome = PokrChrome.Play,
                modifier = Modifier.fillMaxWidth(),
            )
        } else {
            PokrPrimaryButton(
                text = "Ready",
                onClick = onToggleReady,
                enabled = blockReason == null,
                modifier = Modifier.fillMaxWidth(),
            )
            if (blockReason != null) {
                Text(
                    blockReason,
                    color = PokrColors.CreamMuted,
                    fontSize = 13.sp,
                    textAlign = TextAlign.Center,
                )
            }
        }
    }
}

@Composable
private fun ShareTableSheet(
    code: String,
    link: String,
    shareText: String,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    var copied by remember { mutableStateOf<String?>(null) }

    fun copy(label: String, text: String) {
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        clipboard.setPrimaryClip(ClipData.newPlainText(label, text))
        copied = label
    }

    Box(modifier = Modifier.fillMaxSize()) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(PokrColors.Ink.copy(alpha = 0.55f))
                .clickable(onClick = onDismiss),
        )
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .clip(RoundedCornerShape(topStart = PokrRadius.Xl, topEnd = PokrRadius.Xl))
                .background(PokrColors.BgChrome)
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                "Share this table",
                color = PokrColors.OnChrome,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.Bold,
                fontSize = 20.sp,
            )
            Text(
                code,
                color = PokrColors.BrassLight,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.Bold,
                fontSize = 32.sp,
            )
            PokrPrimaryButton(
                text = if (copied == "code") "Code copied" else "Copy code",
                onClick = { copy("code", code) },
                modifier = Modifier.fillMaxWidth(),
            )
            PokrGhostButton(
                text = if (copied == "link") "Link copied" else "Copy link",
                onClick = { copy("link", link) },
                chrome = PokrChrome.Play,
                modifier = Modifier.fillMaxWidth(),
            )
            PokrGhostButton(
                text = "Share",
                onClick = {
                    val intent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_SUBJECT, "Join my poker table")
                        putExtra(Intent.EXTRA_TEXT, shareText)
                    }
                    context.startActivity(Intent.createChooser(intent, "Share table"))
                },
                chrome = PokrChrome.Play,
                modifier = Modifier.fillMaxWidth(),
            )
            PokrGhostButton(
                text = "Close",
                onClick = onDismiss,
                chrome = PokrChrome.Play,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

private fun startBlockReason(table: PublicTable, userId: String?, spectating: Boolean): String? {
    if (spectating) return "Take a seat before you start"
    if (table.tournament?.frozen == true) return "This contest is finished"
    val me = table.players.find { it.userId == userId }
    if (me == null || me.status == "empty") return "Sit down to start"
    if (me.status == "sittingOut") return "Sit back in to start"
    if (me.stack <= 0) return "You need chips to start"
    val playersInHand = table.players.count {
        it.userId != null && it.stack > 0 && it.status != "sittingOut" && it.status != "empty"
    }
    if (playersInHand < 2) return "Need at least 2 players"
    return null
}
