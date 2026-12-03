package com.pokr.android.feature.teenpatti

import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import com.pokr.android.core.designsystem.LockPortraitOrientation
import com.pokr.android.core.designsystem.PlayingCard
import com.pokr.android.core.designsystem.PokrChrome
import com.pokr.android.core.designsystem.PokrColors
import com.pokr.android.core.designsystem.PokrFonts
import com.pokr.android.core.designsystem.PokrGhostButton
import com.pokr.android.core.designsystem.PokrPrimaryButton
import com.pokr.android.core.network.PokerWebSocketClient
import com.pokr.android.core.network.SocialRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

@Serializable
data class TeenSeatDto(
    val seat: Int = 0,
    val name: String? = null,
    val isBot: Boolean = false,
    val ready: Boolean = false,
    val seen: Boolean = false,
    val packed: Boolean = false,
    val inHand: Boolean = false,
    val stack: Int = 0,
    val lastAction: String? = null,
)

@Serializable
data class TeenLegalDto(
    val look: Boolean = false,
    val blind: Boolean = false,
    val chaal: Boolean = false,
    val pack: Boolean = false,
    val sideshow: Boolean = false,
    val show: Boolean = false,
    val answerSideshow: Boolean = false,
    val blindCost: Int = 0,
    val chaalCost: Int = 0,
    val showCost: Int = 0,
)

@Serializable
data class TeenHandDto(
    val name: String = "",
    val cards: List<String> = emptyList(),
    val label: String = "",
    val winner: Boolean = false,
)

@Serializable
data class TeenResultDto(
    val winnerName: String = "",
    val pot: Int = 0,
    val kind: String = "",
    val tie: Boolean = false,
    val hands: List<TeenHandDto> = emptyList(),
)

@Serializable
data class TeenTableDto(
    val inviteCode: String = "",
    val name: String = "",
    val phase: String = "lobby",
    val boot: Int = 10,
    val pot: Int = 0,
    val stake: Int = 0,
    val seats: List<TeenSeatDto> = emptyList(),
    val toAct: Int? = null,
    val seq: Int = 0,
    val result: TeenResultDto? = null,
)

@Serializable
data class TeenYouDto(
    val seat: Int? = null,
    val seen: Boolean = false,
    val hand: List<String>? = null,
    val stack: Int? = null,
    val legal: TeenLegalDto = TeenLegalDto(),
)

@Serializable
data class TeenSyncDto(val teenpatti: TeenTableDto = TeenTableDto(), val you: TeenYouDto = TeenYouDto())

data class TeenUi(
    val loading: Boolean = true,
    val error: String? = null,
    val table: TeenTableDto = TeenTableDto(),
    val you: TeenYouDto = TeenYouDto(),
    val invite: String? = null,
)

@HiltViewModel
class TeenpattiBoardViewModel @Inject constructor(
    private val ws: PokerWebSocketClient,
    private val social: SocialRepository,
    savedStateHandle: SavedStateHandle,
) : ViewModel() {
    private val route = savedStateHandle.toRoute<TeenpattiBoardRoute>()
    private val id = route.id
    private val json = Json { ignoreUnknownKeys = true }
    private val _ui = MutableStateFlow(TeenUi(invite = route.invite))
    val ui = _ui.asStateFlow()

    init {
        viewModelScope.launch {
            ws.rawMessages.collect { text ->
                val type = runCatching { json.parseToJsonElement(text).jsonObject["type"]?.jsonPrimitive?.contentOrNull }.getOrNull()
                when (type) {
                    "teenpatti_state_sync" -> {
                        val sync = json.decodeFromString<TeenSyncDto>(text)
                        _ui.update { it.copy(loading = false, error = null, table = sync.teenpatti, you = sync.you) }
                    }
                    "error" -> {
                        val message = runCatching {
                            json.parseToJsonElement(text).jsonObject["message"]?.jsonPrimitive?.contentOrNull
                        }.getOrNull()
                        if (message != null) _ui.update { it.copy(loading = false, error = message) }
                    }
                }
            }
        }
        viewModelScope.launch {
            social.awaitAuthenticated()
            send("join_teenpatti", if (route.spectate) mapOf("spectate" to true) else emptyMap())
        }
    }

    fun send(type: String, extra: Map<String, Any> = emptyMap()) {
        val payload = buildJsonObject {
            put("type", type)
            put("teenpattiId", id)
            extra.forEach { (key, value) ->
                when (value) {
                    is String -> put(key, value)
                    is Int -> put(key, value)
                    is Boolean -> put(key, value)
                }
            }
        }
        ws.send(payload.toString())
    }

    private fun act(type: String) = send(type, mapOf("seq" to _ui.value.table.seq))
    fun ready() = send("teenpatti_set_ready", mapOf("ready" to true))
    fun look() = act("teenpatti_look")
    fun blind() = act("teenpatti_blind")
    fun chaal() = act("teenpatti_chaal")
    fun pack() = act("teenpatti_pack")
    fun sideshow() = act("teenpatti_sideshow")
    fun show() = act("teenpatti_show")
    fun answer(accept: Boolean) = send("teenpatti_sideshow_answer", mapOf("accept" to accept, "seq" to _ui.value.table.seq))
    override fun onCleared() {
        send("leave_teenpatti")
        super.onCleared()
    }
}

@Composable
fun TeenpattiBoardScreen(
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: TeenpattiBoardViewModel = hiltViewModel(),
) {
    LockPortraitOrientation()
    val state by viewModel.ui.collectAsState()
    val context = LocalContext.current
    var rules by remember { mutableStateOf(false) }
    val table = state.table
    val you = state.you
    val legal = you.legal
    Column(
        modifier = modifier
            .fillMaxSize()
            .background(PokrColors.FeltGreen)
            .statusBarsPadding()
            .navigationBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            PokrGhostButton(text = "Leave", onClick = onBack, chrome = PokrChrome.Play)
            Text(table.name.ifBlank { "Teen Patti" }, color = Color.White, fontFamily = PokrFonts.Display, fontWeight = FontWeight.Bold, fontSize = 18.sp)
            PokrGhostButton(text = "Rules", onClick = { rules = !rules }, chrome = PokrChrome.Play)
        }
        Text("Pot ${table.pot} · stake ${table.stake} · boot ${table.boot}", color = PokrColors.Brass, fontSize = 14.sp)
        Text("Code ${table.inviteCode.ifBlank { state.invite.orEmpty() }}", color = Color.White, fontSize = 14.sp)
        state.error?.let { Text(it, color = PokrColors.Danger, fontSize = 14.sp) }
        if (state.loading) Text("Joining the table…", color = Color.White, fontSize = 15.sp)
        table.seats.forEach { seat ->
            val mark = when {
                seat.packed -> "Packed"
                table.toAct == seat.seat -> "To act"
                seat.seen -> "Seen"
                seat.inHand -> "Blind"
                else -> if (seat.ready) "Ready" else "Waiting"
            }
            Text(
                "${seat.name ?: "Open"} · $mark · ${seat.stack}",
                color = if (seat.seat == you.seat) PokrColors.Brass else Color.White,
                fontSize = 15.sp,
            )
        }
        val cards = you.hand.orEmpty()
        if (cards.isNotEmpty()) {
            Text(if (you.seen) "Seen" else "Your cards stay hidden until you look", color = Color.White, fontSize = 14.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                cards.forEach { card ->
                    PlayingCard(code = card, width = 52.dp, height = 74.dp, animateDeal = false, faceDown = !you.seen)
                }
            }
        } else if (you.seat != null && table.phase != "lobby") {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                repeat(3) {
                    PlayingCard(code = null, faceDown = true, width = 52.dp, height = 74.dp, animateDeal = false)
                }
            }
        }
        if (table.phase == "lobby" || table.phase == "result") {
            PokrPrimaryButton(text = if (table.phase == "result") "Deal again" else "Ready", onClick = viewModel::ready, modifier = Modifier.fillMaxWidth())
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (legal.look) PokrGhostButton(text = "Look", onClick = viewModel::look, chrome = PokrChrome.Play)
            if (legal.blind) PokrPrimaryButton(text = "Blind ${legal.blindCost}", onClick = viewModel::blind)
            if (legal.chaal) PokrPrimaryButton(text = "Chaal ${legal.chaalCost}", onClick = viewModel::chaal)
            if (legal.pack) PokrGhostButton(text = "Pack", onClick = viewModel::pack, chrome = PokrChrome.Play)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (legal.sideshow) PokrGhostButton(text = "Sideshow", onClick = viewModel::sideshow, chrome = PokrChrome.Play)
            if (legal.show) PokrPrimaryButton(text = "Show ${legal.showCost}", onClick = viewModel::show)
            if (legal.answerSideshow) {
                PokrPrimaryButton(text = "Accept", onClick = { viewModel.answer(true) })
                PokrGhostButton(text = "Decline", onClick = { viewModel.answer(false) }, chrome = PokrChrome.Play)
            }
        }
        table.result?.let { result ->
            Text(
                if (result.tie) "Show is a tie. Pot ${result.pot} is split." else "${result.winnerName} wins ${result.pot}",
                color = PokrColors.BrassLight,
                fontWeight = FontWeight.Bold,
                fontSize = 16.sp,
            )
            result.hands.forEach { hand ->
                Text("${hand.name} · ${hand.label}", color = Color.White, fontSize = 14.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    hand.cards.forEach { card ->
                        PlayingCard(code = card, width = 40.dp, height = 58.dp, animateDeal = false, highlight = hand.winner)
                    }
                }
            }
        }
        PokrGhostButton(
            text = "Share",
            onClick = {
                val code = table.inviteCode.ifBlank { state.invite.orEmpty() }
                val send = Intent(Intent.ACTION_SEND).apply {
                    this.type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, "Join my Teen Patti table. Code $code")
                }
                context.startActivity(Intent.createChooser(send, "Share table"))
            },
            chrome = PokrChrome.Play,
        )
        if (rules) {
            listOf(
                "Three cards each. Boot is posted by everyone. No rake.",
                "Ranks, high to low: trail, pure sequence, sequence, color, pair, high card.",
                "A-K-Q is the top sequence. A-2-3 is the next.",
                "A blind player bets the stake. A seen player bets twice that.",
                "Sideshow is between two seen players. Show happens when two remain.",
            ).forEach { step ->
                Text(step, color = Color.White, fontSize = 14.sp)
            }
        }
    }
}
