package com.pokr.android.feature.gadha

import android.content.Intent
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
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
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
data class GadhaSeatDto(
    val seat: Int = 0,
    val name: String? = null,
    val isBot: Boolean = false,
    val ready: Boolean = false,
    val safe: Boolean = false,
    val cardCount: Int = 0,
    val connected: Boolean = true,
)

@Serializable
data class GadhaPlayDto(val seat: Int = 0, val card: String = "", val thulla: Boolean = false)

@Serializable
data class GadhaLogDto(val tone: String = "info", val text: String = "")

@Serializable
data class GadhaTableDto(
    val inviteCode: String = "",
    val name: String = "",
    val phase: String = "lobby",
    val status: String = "waiting",
    val paused: Boolean = false,
    val seats: List<GadhaSeatDto> = emptyList(),
    val toAct: Int? = null,
    val pile: List<GadhaPlayDto> = emptyList(),
    val log: List<GadhaLogDto> = emptyList(),
    val gadhaSeat: Int? = null,
    val noGadha: Boolean = false,
    val mustLeadAce: Boolean = false,
    val seq: Int = 0,
    val hostUserId: String = "",
)

@Serializable
data class GadhaYouDto(
    val seat: Int? = null,
    val hand: List<String> = emptyList(),
    val legal: List<String> = emptyList(),
    val safe: Boolean = false,
)

@Serializable
data class GadhaSyncDto(val gadha: GadhaTableDto = GadhaTableDto(), val you: GadhaYouDto = GadhaYouDto())

data class GadhaUi(
    val loading: Boolean = true,
    val error: String? = null,
    val table: GadhaTableDto = GadhaTableDto(),
    val you: GadhaYouDto = GadhaYouDto(),
    val invite: String? = null,
)

@HiltViewModel
class GadhaBoardViewModel @Inject constructor(
    private val ws: PokerWebSocketClient,
    private val social: SocialRepository,
    savedStateHandle: SavedStateHandle,
) : ViewModel() {
    private val route = savedStateHandle.toRoute<GadhaBoardRoute>()
    private val id = route.id
    private val json = Json { ignoreUnknownKeys = true }
    private val _ui = MutableStateFlow(GadhaUi(invite = route.invite))
    val ui = _ui.asStateFlow()

    init {
        viewModelScope.launch {
            ws.rawMessages.collect { text ->
                val type = runCatching { json.parseToJsonElement(text).jsonObject["type"]?.jsonPrimitive?.contentOrNull }.getOrNull()
                when (type) {
                    "gadha_state_sync" -> {
                        val sync = json.decodeFromString<GadhaSyncDto>(text)
                        _ui.update { it.copy(loading = false, error = null, table = sync.gadha, you = sync.you) }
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
            send("join_gadha", if (route.spectate) mapOf("spectate" to true) else emptyMap())
        }
    }

    fun send(type: String, extra: Map<String, Any> = emptyMap()) {
        val payload = buildJsonObject {
            put("type", type)
            put("gadhaId", id)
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

    fun play(card: String) = send("gadha_play", mapOf("card" to card, "seq" to _ui.value.table.seq))
    fun ready() = send("gadha_set_ready", mapOf("ready" to true))
    fun addBot() = send("gadha_add_bot")
    fun pause() = send("gadha_pause", mapOf("paused" to !_ui.value.table.paused))
    override fun onCleared() {
        send("leave_gadha")
        super.onCleared()
    }
}

@Composable
fun GadhaBoardScreen(
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: GadhaBoardViewModel = hiltViewModel(),
) {
    LockPortraitOrientation()
    val state by viewModel.ui.collectAsState()
    val context = LocalContext.current
    var rules by remember { mutableStateOf(false) }
    var logOpen by remember { mutableStateOf(false) }
    val table = state.table
    val you = state.you
    val myTurn = you.seat != null && table.toAct == you.seat && table.phase == "playing"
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
            PokrGhostButton(text = "Leave", onClick = onBack, chrome = com.pokr.android.core.designsystem.PokrChrome.Play)
            Text(table.name.ifBlank { "Gadha Ladan" }, color = Color.White, fontFamily = PokrFonts.Display, fontWeight = FontWeight.Bold, fontSize = 18.sp)
            PokrGhostButton(text = "Rules", onClick = { rules = !rules }, chrome = com.pokr.android.core.designsystem.PokrChrome.Play)
        }
        Text(
            text = "Code ${table.inviteCode.ifBlank { state.invite.orEmpty() }}",
            color = PokrColors.Brass,
            fontSize = 14.sp,
        )
        state.error?.let { Text(it, color = PokrColors.Danger, fontSize = 14.sp) }
        if (state.loading) Text("Joining the table…", color = Color.White, fontSize = 15.sp)
        table.seats.forEach { seat ->
            val mark = when {
                table.gadhaSeat == seat.seat -> "Gadha"
                seat.safe -> "Safe"
                table.toAct == seat.seat -> "To act"
                else -> "${seat.cardCount} cards"
            }
            Text(
                text = "${seat.name ?: "Open"} · $mark",
                color = if (seat.seat == you.seat) PokrColors.Brass else Color.White,
                fontSize = 15.sp,
            )
        }
        if (table.pile.isNotEmpty()) {
            Text("Pile", color = Color.White, fontWeight = FontWeight.SemiBold)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                table.pile.forEach { play ->
                    PlayingCard(code = play.card, width = 40.dp, height = 58.dp, animateDeal = false, highlight = play.thulla)
                }
            }
        }
        if (table.phase == "lobby") {
            PokrPrimaryButton(text = "Ready", onClick = viewModel::ready, modifier = Modifier.fillMaxWidth())
            PokrGhostButton(text = "Add a bot", onClick = viewModel::addBot, chrome = com.pokr.android.core.designsystem.PokrChrome.Play)
        }
        if (you.hand.isNotEmpty()) {
            Text(if (myTurn) "Your turn" else "Your cards", color = Color.White, fontWeight = FontWeight.SemiBold)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                you.hand.forEach { card ->
                    val legal = card in you.legal
                    PlayingCard(
                        code = card,
                        width = 44.dp,
                        height = 64.dp,
                        animateDeal = false,
                        highlight = legal && myTurn,
                        dimmed = myTurn && !legal,
                        modifier = Modifier.clickable(enabled = myTurn && legal) { viewModel.play(card) },
                    )
                }
            }
        }
        if (table.phase == "finished") {
            val line = when {
                table.noGadha -> "Everyone emptied together. There is no Gadha."
                table.gadhaSeat != null -> "${table.seats.getOrNull(table.gadhaSeat)?.name ?: "A player"} is the Gadha."
                else -> "Hand finished."
            }
            Text(line, color = PokrColors.BrassLight, fontSize = 16.sp, fontWeight = FontWeight.Bold)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PokrGhostButton(text = "Log", onClick = { logOpen = !logOpen }, chrome = com.pokr.android.core.designsystem.PokrChrome.Play)
            PokrGhostButton(text = if (table.paused) "Resume" else "Pause", onClick = viewModel::pause, chrome = com.pokr.android.core.designsystem.PokrChrome.Play)
            PokrGhostButton(
                text = "Share",
                onClick = {
                    val code = table.inviteCode.ifBlank { state.invite.orEmpty() }
                    val send = Intent(Intent.ACTION_SEND).apply {
                        this.type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, "Join my Gadha Ladan table. Code $code")
                    }
                    context.startActivity(Intent.createChooser(send, "Share table"))
                },
                chrome = com.pokr.android.core.designsystem.PokrChrome.Play,
            )
        }
        if (rules) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf(
                    "52 cards, 13 each. Whoever holds the ace of spades leads it.",
                    "Follow suit. A card off suit is a thulla and the round ends.",
                    "If everyone follows, the pile is discarded and the highest card leads.",
                    "An empty hand is safe. The last player still holding cards is the Gadha.",
                ).forEach { step ->
                    Text(step, color = Color.White, fontSize = 14.sp)
                }
            }
        }
        if (logOpen) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(Color.Black.copy(alpha = 0.35f))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                table.log.takeLast(12).forEach { line ->
                    Text(line.text, color = Color.White, fontSize = 13.sp)
                }
            }
        }
    }
}
