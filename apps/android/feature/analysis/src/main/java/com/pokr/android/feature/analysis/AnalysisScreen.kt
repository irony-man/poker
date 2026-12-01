package com.pokr.android.feature.analysis

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.pokr.android.core.designsystem.LockPortraitOrientation
import com.pokr.android.core.designsystem.PlayingCard
import com.pokr.android.core.designsystem.PokrColors
import com.pokr.android.core.designsystem.PokrFonts
import com.pokr.android.core.designsystem.PokrGhostButton
import com.pokr.android.core.designsystem.PokrPrimaryButton
import com.pokr.android.core.designsystem.PokrRadius
import com.pokr.android.core.designsystem.PokerChipShuffle
import com.pokr.android.core.designsystem.pokrPageGround
import com.pokr.android.core.model.AnalysisTableDto
import com.pokr.android.core.model.CourtpieceDealDto
import com.pokr.android.core.model.CourtpieceMatchDetailDto
import com.pokr.android.core.model.CourtpieceMatchListDto
import com.pokr.android.core.model.MyHandRow
import com.pokr.android.core.model.formatHandWhen
import com.pokr.android.core.model.parsePlayedHand

@Composable
fun AnalysisScreen(
    onBack: () -> Unit,
    initialTableId: String? = null,
    initialHandId: String? = null,
    modifier: Modifier = Modifier,
    viewModel: AnalysisViewModel = hiltViewModel(),
) {
    LockPortraitOrientation()
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    LaunchedEffect(initialTableId, initialHandId) {
        viewModel.seed(initialTableId, initialHandId)
    }

    val hand = state.hands.firstOrNull { it.id == state.handId || it.handId == state.handId }
    Column(
        modifier = modifier
            .fillMaxSize()
            .pokrPageGround()
            .statusBarsPadding()
            .navigationBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        when {
            state.matchOpen -> MatchDetail(
                match = state.match,
                loading = state.matchLoading,
                error = state.matchError,
                onBack = viewModel::closeMatch,
            )
            hand != null -> HandDetailPage(
                hand = hand,
                userId = state.userId,
                note = state.coachReviews[hand.id] ?: state.coachReviews[hand.handId],
                onBack = viewModel::closeHand,
            )
            state.tableId != null -> TablePage(
                state = state,
                onBack = viewModel::closeTable,
                onOpenHand = viewModel::openHand,
                onCoach = viewModel::askCoach,
                onMore = viewModel::loadMoreHands,
            )
            else -> ListPage(
                state = state,
                onBack = onBack,
                onRetry = { viewModel.refresh() },
                onSection = viewModel::showSection,
                onOpenTable = { viewModel.openTable(it) },
                onMore = viewModel::loadMoreTables,
                onOpenMatch = viewModel::openMatch,
                onRetryMatches = viewModel::loadMatches,
            )
        }
    }
}

@Composable
private fun ListPage(
    state: AnalysisUiState,
    onBack: () -> Unit,
    onRetry: () -> Unit,
    onSection: (String) -> Unit,
    onOpenTable: (String) -> Unit,
    onMore: () -> Unit,
    onOpenMatch: (String) -> Unit,
    onRetryMatches: () -> Unit,
) {
    PokrGhostButton(text = "Back", onClick = onBack)
    Text(
        text = "Analysis",
        color = PokrColors.TextPrimary,
        fontFamily = PokrFonts.Display,
        fontWeight = FontWeight.Bold,
        fontSize = 28.sp,
    )
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionChip("Hold'em", state.section == "holdem") { onSection("holdem") }
        SectionChip("Court Piece", state.section == "court") { onSection("court") }
    }
    if (state.section == "court") {
        CourtList(state, onOpenMatch, onRetryMatches)
        return
    }
    when {
        state.loading -> PokerChipShuffle(size = 48.dp)
        state.error != null && state.tables.isEmpty() -> {
            Text(state.error, color = PokrColors.Danger, fontFamily = PokrFonts.Body, fontSize = 14.sp)
            PokrGhostButton(text = "Try again", onClick = onRetry)
        }
        state.tables.isEmpty() -> Text(
            "No analysed tables yet.",
            color = PokrColors.TextMuted,
            fontFamily = PokrFonts.Body,
            fontSize = 14.sp,
        )
        else -> {
            state.tables.forEach { table ->
                TableRow(table, onClick = { onOpenTable(table.tableId) })
            }
            if (state.tablesBefore != null) {
                PokrGhostButton(text = "More tables", onClick = onMore)
            }
        }
    }
}

@Composable
private fun SectionChip(label: String, selected: Boolean, onClick: () -> Unit) {
    Text(
        text = label,
        color = if (selected) PokrColors.Cream else PokrColors.TextPrimary,
        fontFamily = PokrFonts.Body,
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
        modifier = Modifier
            .clip(RoundedCornerShape(PokrRadius.Xl))
            .background(if (selected) PokrColors.BgChrome else PokrColors.BgPanel)
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 8.dp),
    )
}

@Composable
private fun TableRow(table: AnalysisTableDto, onClick: () -> Unit) {
    val title = when {
        table.source == "offline" -> "Offline vs bots"
        table.opponents == "bots" -> "Table vs bots"
        else -> "Table with players"
    }
    val names = table.players.map { it.name }.filter { it.isNotBlank() }.take(4)
    Panel(onClick) {
        Text(title, color = PokrColors.TextPrimary, fontFamily = PokrFonts.Display, fontWeight = FontWeight.Bold, fontSize = 16.sp)
        if (names.isNotEmpty()) {
            Text(names.joinToString(", "), color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 14.sp)
        }
        Text(
            "${table.handsWon} won · ${table.hands} hands",
            color = PokrColors.TextMuted,
            fontFamily = PokrFonts.Body,
            fontSize = 13.sp,
        )
        val whenText = formatHandWhen(table.lastAt).ifBlank { formatHandWhen(table.firstAt) }
        if (whenText.isNotBlank()) {
            Text(whenText, color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 12.sp)
        }
        if (table.coached) {
            Text("Coached", color = PokrColors.Positive, fontFamily = PokrFonts.Body, fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
        }
    }
}

@Composable
private fun TablePage(
    state: AnalysisUiState,
    onBack: () -> Unit,
    onOpenHand: (String) -> Unit,
    onCoach: () -> Unit,
    onMore: () -> Unit,
) {
    PokrGhostButton(text = "Back", onClick = onBack)
    Text(
        "Table",
        color = PokrColors.TextPrimary,
        fontFamily = PokrFonts.Display,
        fontWeight = FontWeight.Bold,
        fontSize = 28.sp,
    )
    Panel {
        val quota = state.coachRemaining
        val limit = state.coachLimit
        if (quota != null && limit != null) {
            Text(
                "$quota of $limit coach notes left today",
                color = PokrColors.TextMuted,
                fontFamily = PokrFonts.Body,
                fontSize = 13.sp,
            )
        }
        PokrPrimaryButton(
            text = if (state.coachBusy) "Asking…" else "Ask the coach",
            onClick = onCoach,
            enabled = !state.coachBusy,
        )
        if (state.coachSummary.isNotBlank()) {
            Text(state.coachSummary, color = PokrColors.TextPrimary, fontFamily = PokrFonts.Body, fontSize = 14.sp)
        }
        state.coachError?.let {
            Text(it, color = PokrColors.Danger, fontFamily = PokrFonts.Body, fontSize = 14.sp)
        }
    }
    when {
        state.handsLoading && state.hands.isEmpty() -> PokerChipShuffle(size = 48.dp)
        state.handsError != null && state.hands.isEmpty() -> Text(
            state.handsError,
            color = PokrColors.Danger,
            fontFamily = PokrFonts.Body,
            fontSize = 14.sp,
        )
        state.hands.isEmpty() -> Text(
            "No hands saved for this table.",
            color = PokrColors.TextMuted,
            fontFamily = PokrFonts.Body,
            fontSize = 14.sp,
        )
        else -> {
            state.hands.forEachIndexed { index, hand ->
                HandRow(hand, state.userId, index + 1) { onOpenHand(hand.id) }
            }
            if (state.handsBefore != null) {
                PokrGhostButton(text = "More hands", onClick = onMore)
            }
        }
    }
}

@Composable
private fun HandRow(hand: MyHandRow, userId: String, number: Int, onClick: () -> Unit) {
    val played = remember(hand.id, userId) { parsePlayedHand(hand, userId) }
    Panel(onClick) {
        Text(
            "Hand $number · ${if (played.won) "You won" else played.winnerName?.let { "$it won" } ?: "Hand complete"}",
            color = PokrColors.TextPrimary,
            fontFamily = PokrFonts.Display,
            fontWeight = FontWeight.Bold,
            fontSize = 16.sp,
        )
        val whenText = formatHandWhen(played.startedAt)
        if (whenText.isNotBlank()) {
            Text(whenText, color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 12.sp)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            played.holeCards?.let { (a, b) ->
                PlayingCard(code = a, width = 32.dp, height = 46.dp, animateDeal = false)
                PlayingCard(code = b, width = 32.dp, height = 46.dp, animateDeal = false)
            }
            played.community.take(5).forEach { code ->
                PlayingCard(code = code, width = 28.dp, height = 40.dp, animateDeal = false)
            }
        }
        played.handName?.let {
            Text(it, color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 13.sp)
        }
    }
}

@Composable
private fun HandDetailPage(
    hand: MyHandRow,
    userId: String,
    note: String?,
    onBack: () -> Unit,
) {
    val detail = remember(hand.id, hand.resultJson, userId) { parseHandDetail(hand.resultJson, userId) }
    PokrGhostButton(text = "Back", onClick = onBack)
    Text(
        "Hand",
        color = PokrColors.TextPrimary,
        fontFamily = PokrFonts.Display,
        fontWeight = FontWeight.Bold,
        fontSize = 28.sp,
    )
    if (detail.hole.isNotEmpty()) {
        Text("Hole cards", color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 12.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            detail.hole.forEach { PlayingCard(code = it, width = 40.dp, height = 58.dp, animateDeal = false) }
        }
    }
    val board = if (detail.board.isNotEmpty()) detail.board else detail.streets.lastOrNull()?.cards.orEmpty()
    if (board.isNotEmpty()) {
        Text("Board", color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 12.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            board.forEach { PlayingCard(code = it, width = 36.dp, height = 52.dp, animateDeal = false) }
        }
    }
    if (detail.streets.isEmpty()) {
        Text(
            "No street log in this hand.",
            color = PokrColors.TextMuted,
            fontFamily = PokrFonts.Body,
            fontSize = 14.sp,
        )
    } else {
        detail.streets.forEach { street ->
            Panel {
                Text(street.name, color = PokrColors.TextPrimary, fontFamily = PokrFonts.Display, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                if (street.cards.isNotEmpty()) {
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        street.cards.forEach { PlayingCard(code = it, width = 28.dp, height = 40.dp, animateDeal = false) }
                    }
                }
                if (street.lines.isEmpty()) {
                    Text("No actions recorded.", color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 14.sp)
                } else {
                    street.lines.forEach { line ->
                        Text(line, color = PokrColors.TextPrimary, fontFamily = PokrFonts.Body, fontSize = 14.sp)
                    }
                }
            }
        }
    }
    detail.result?.let {
        Panel {
            Text("Result", color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 12.sp)
            Text(it, color = PokrColors.TextPrimary, fontFamily = PokrFonts.Body, fontSize = 14.sp)
        }
    }
    if (!note.isNullOrBlank()) {
        Panel {
            Text("Coach note", color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 12.sp)
            Text(note, color = PokrColors.TextPrimary, fontFamily = PokrFonts.Body, fontSize = 14.sp)
        }
    }
}

@Composable
private fun CourtList(
    state: AnalysisUiState,
    onOpen: (String) -> Unit,
    onRetry: () -> Unit,
) {
    when {
        state.matchesLoading && state.matches.isEmpty() -> PokerChipShuffle(size = 48.dp)
        state.matchesError != null && state.matches.isEmpty() -> {
            Text(state.matchesError, color = PokrColors.Danger, fontFamily = PokrFonts.Body, fontSize = 14.sp)
            PokrGhostButton(text = "Try again", onClick = onRetry)
        }
        state.matches.isEmpty() -> Text(
            "No Court Piece matches yet.",
            color = PokrColors.TextMuted,
            fontFamily = PokrFonts.Body,
            fontSize = 14.sp,
        )
        else -> state.matches.forEach { match ->
            MatchRow(match) { onOpen(match.id) }
        }
    }
}

@Composable
private fun MatchRow(match: CourtpieceMatchListDto, onClick: () -> Unit) {
    val you = match.youSeat
    val team = if (you == null) null else you % 2
    val outcome = when {
        team == null -> "Match"
        team == match.winnerTeam -> "Your team won"
        else -> "Your team lost"
    }
    val score = match.teamHands.take(2).joinToString("–").ifBlank { "—" }
    Panel(onClick) {
        Text(
            match.name.ifBlank { "Court Piece" },
            color = PokrColors.TextPrimary,
            fontFamily = PokrFonts.Display,
            fontWeight = FontWeight.Bold,
            fontSize = 16.sp,
        )
        Text("$outcome · $score", color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 14.sp)
        val whenText = formatHandWhen(match.finishedAt)
        if (whenText.isNotBlank()) {
            Text(whenText, color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 12.sp)
        }
        if (match.dealCount > 0) {
            Text("${match.dealCount} deals", color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 12.sp)
        }
    }
}

@Composable
private fun MatchDetail(
    match: CourtpieceMatchDetailDto?,
    loading: Boolean,
    error: String?,
    onBack: () -> Unit,
) {
    PokrGhostButton(text = "Back", onClick = onBack)
    when {
        loading && match == null -> PokerChipShuffle(size = 48.dp)
        error != null && match == null -> Text(error, color = PokrColors.Danger, fontFamily = PokrFonts.Body, fontSize = 14.sp)
        match == null -> Text("Match not found.", color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 14.sp)
        else -> {
            Text(
                match.name.ifBlank { "Court Piece" },
                color = PokrColors.TextPrimary,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.Bold,
                fontSize = 28.sp,
            )
            val score = match.teamHands.take(2).joinToString("–")
            Text(
                "Winning team ${match.winnerTeam + 1}${if (score.isBlank()) "" else " · $score"}",
                color = PokrColors.TextMuted,
                fontFamily = PokrFonts.Body,
                fontSize = 14.sp,
            )
            if (match.deals.isEmpty()) {
                Text(
                    "This match has no deals to replay.",
                    color = PokrColors.TextMuted,
                    fontFamily = PokrFonts.Body,
                    fontSize = 14.sp,
                )
            } else {
                TrickReplay(match)
            }
        }
    }
}

@Composable
private fun TrickReplay(match: CourtpieceMatchDetailDto) {
    var dealIndex by remember(match.id) { mutableIntStateOf(0) }
    val deal = match.deals.getOrElse(dealIndex) { match.deals.first() }
    var trickIndex by remember(match.id, dealIndex) { mutableIntStateOf(0) }
    if (match.deals.size > 1) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PokrGhostButton(
                text = "Previous deal",
                onClick = { if (dealIndex > 0) dealIndex -= 1 },
                enabled = dealIndex > 0,
            )
            PokrGhostButton(
                text = "Next deal",
                onClick = { if (dealIndex < match.deals.lastIndex) dealIndex += 1 },
                enabled = dealIndex < match.deals.lastIndex,
            )
        }
    }
    DealHeading(deal, match)
    val log = deal.trickLog
    if (log.isEmpty()) {
        Text(
            "This deal has no trick log.",
            color = PokrColors.TextMuted,
            fontFamily = PokrFonts.Body,
            fontSize = 14.sp,
        )
        return
    }
    val trick = log.getOrElse(trickIndex.coerceIn(0, log.lastIndex)) { log.first() }
    Panel {
        Text(
            "Trick ${trick.trick}",
            color = PokrColors.TextPrimary,
            fontFamily = PokrFonts.Display,
            fontWeight = FontWeight.Bold,
            fontSize = 16.sp,
        )
        trick.plays.forEach { play ->
            val name = match.players.find { it.seat == play.seat }?.name?.takeIf { it.isNotBlank() }
                ?: "Seat ${play.seat + 1}"
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(name, color = PokrColors.TextPrimary, fontFamily = PokrFonts.Body, fontSize = 14.sp)
                if (play.card.length >= 2) {
                    PlayingCard(code = play.card, width = 32.dp, height = 46.dp, animateDeal = false)
                }
            }
        }
        val winner = match.players.find { it.seat == trick.winner }?.name?.takeIf { it.isNotBlank() }
            ?: "Seat ${trick.winner + 1}"
        Text("$winner wins the trick", color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 14.sp)
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        PokrGhostButton(
            text = "Previous trick",
            onClick = { if (trickIndex > 0) trickIndex -= 1 },
            enabled = trickIndex > 0,
        )
        PokrGhostButton(
            text = "Next trick",
            onClick = { if (trickIndex < log.lastIndex) trickIndex += 1 },
            enabled = trickIndex < log.lastIndex,
        )
    }
}

@Composable
private fun DealHeading(deal: CourtpieceDealDto, match: CourtpieceMatchDetailDto) {
    val trump = deal.trump?.let { suitName(it) } ?: "hidden"
    val tricks = deal.tricks.take(2).joinToString("–")
    Text(
        "Deal ${deal.handNumber} · trump $trump${if (tricks.isBlank()) "" else " · tricks $tricks"}",
        color = PokrColors.TextPrimary,
        fontFamily = PokrFonts.Body,
        fontSize = 14.sp,
    )
    if (deal.court) {
        Text("Court", color = PokrColors.BrassDim, fontFamily = PokrFonts.Body, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
    }
    val dealer = match.players.find { it.seat == deal.dealer }?.name
    if (!dealer.isNullOrBlank()) {
        Text("Dealer $dealer", color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 13.sp)
    }
}

private fun suitName(code: String): String = when (code.lowercase()) {
    "c" -> "clubs"
    "d" -> "diamonds"
    "h" -> "hearts"
    "s" -> "spades"
    else -> code
}

@Composable
private fun Panel(onClick: (() -> Unit)? = null, content: @Composable () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(PokrRadius.Md))
            .background(PokrColors.BgPanel)
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        content()
    }
}
