package com.pokr.android.feature.analysis

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.pokr.android.core.datastore.SessionPreferences
import com.pokr.android.core.model.AnalysisTableDto
import com.pokr.android.core.model.CoachRequest
import com.pokr.android.core.model.CourtpieceMatchDetailDto
import com.pokr.android.core.model.CourtpieceMatchListDto
import com.pokr.android.core.model.MyHandRow
import com.pokr.android.core.network.PokrApi
import com.pokr.android.core.network.SessionTokenHolder
import com.pokr.android.core.network.apiErrorMessage
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class AnalysisUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val signedIn: Boolean = false,
    val userId: String = "",
    val tables: List<AnalysisTableDto> = emptyList(),
    val tablesBefore: Long? = null,
    val section: String = "holdem",
    val tableId: String? = null,
    val hands: List<MyHandRow> = emptyList(),
    val handsBefore: Long? = null,
    val handsLoading: Boolean = false,
    val handsError: String? = null,
    val handId: String? = null,
    val coachSummary: String = "",
    val coachReviews: Map<String, String> = emptyMap(),
    val coachRemaining: Int? = null,
    val coachLimit: Int? = null,
    val coachBusy: Boolean = false,
    val coachError: String? = null,
    val matches: List<CourtpieceMatchListDto> = emptyList(),
    val matchesLoading: Boolean = false,
    val matchesError: String? = null,
    val match: CourtpieceMatchDetailDto? = null,
    val matchOpen: Boolean = false,
    val matchLoading: Boolean = false,
    val matchError: String? = null,
)

@HiltViewModel
class AnalysisViewModel @Inject constructor(
    private val api: PokrApi,
    private val sessionPreferences: SessionPreferences,
    private val tokenHolder: SessionTokenHolder,
) : ViewModel() {

    private val _uiState = MutableStateFlow(AnalysisUiState())
    val uiState: StateFlow<AnalysisUiState> = _uiState.asStateFlow()

    private var seeded = false

    fun seed(tableId: String?, handId: String?) {
        if (seeded) return
        seeded = true
        refresh(openTableId = tableId, openHandId = handId)
    }

    fun refresh(openTableId: String? = null, openHandId: String? = null) {
        viewModelScope.launch {
            _uiState.update { it.copy(loading = true, error = null) }
            val session = sessionPreferences.getSession()
            if (session == null || session.sessionToken.isBlank()) {
                _uiState.update { AnalysisUiState(loading = false, signedIn = false, error = "Sign in to see analysed tables.") }
                return@launch
            }
            tokenHolder.set(session.sessionToken)
            _uiState.update { it.copy(signedIn = true, userId = session.userId) }
            runCatching { api.getAnalysisTables() }
                .onSuccess { page ->
                    _uiState.update {
                        it.copy(loading = false, tables = page.tables, tablesBefore = page.nextBefore, error = null)
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(loading = false, error = err.apiErrorMessage("Couldn't load analysed tables"))
                    }
                }
            val tableId = openTableId?.takeIf { it.isNotBlank() }
            if (tableId != null) openTable(tableId, openHandId)
        }
    }

    fun loadMoreTables() {
        val before = _uiState.value.tablesBefore ?: return
        viewModelScope.launch {
            runCatching { api.getAnalysisTables(before = before) }
                .onSuccess { page ->
                    _uiState.update { state ->
                        val known = state.tables.map { it.tableId }.toSet()
                        state.copy(
                            tables = state.tables + page.tables.filter { it.tableId !in known },
                            tablesBefore = page.nextBefore,
                        )
                    }
                }
        }
    }

    fun showSection(section: String) {
        _uiState.update {
            it.copy(
                section = section,
                tableId = null,
                handId = null,
                match = null,
                matchOpen = false,
                matchError = null,
            )
        }
        if (section == "court" && _uiState.value.matches.isEmpty() && !_uiState.value.matchesLoading) {
            loadMatches()
        }
    }

    fun openTable(tableId: String, handId: String? = null) {
        _uiState.update {
            it.copy(
                section = "holdem",
                tableId = tableId,
                handId = null,
                hands = emptyList(),
                handsBefore = null,
                handsLoading = true,
                handsError = null,
                coachError = null,
            )
        }
        viewModelScope.launch {
            runCatching { api.getAnalysisHands(tableId = tableId) }
                .onSuccess { page ->
                    val open = handId?.takeIf { id -> page.hands.any { it.id == id || it.handId == id } }
                    _uiState.update {
                        it.copy(
                            hands = page.hands,
                            handsBefore = page.nextBefore,
                            handsLoading = false,
                            handId = open,
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(handsLoading = false, handsError = err.apiErrorMessage("Couldn't load hands"))
                    }
                }
            runCatching { api.getCoachQuota(tableId) }
                .onSuccess { quota ->
                    _uiState.update {
                        it.copy(
                            coachSummary = quota.summary,
                            coachReviews = quota.reviews,
                            coachRemaining = quota.remaining,
                            coachLimit = quota.limit,
                        )
                    }
                }
        }
    }

    fun loadMoreHands() {
        val state = _uiState.value
        val tableId = state.tableId ?: return
        val before = state.handsBefore ?: return
        viewModelScope.launch {
            runCatching { api.getAnalysisHands(tableId = tableId, before = before) }
                .onSuccess { page ->
                    _uiState.update { current ->
                        val known = current.hands.map { it.id }.toSet()
                        current.copy(
                            hands = current.hands + page.hands.filter { it.id !in known },
                            handsBefore = page.nextBefore,
                        )
                    }
                }
        }
    }

    fun openHand(id: String) {
        _uiState.update { it.copy(handId = id) }
    }

    fun closeHand() {
        _uiState.update { it.copy(handId = null) }
    }

    fun closeTable() {
        _uiState.update { it.copy(tableId = null, handId = null, hands = emptyList(), handsError = null) }
    }

    fun askCoach() {
        val tableId = _uiState.value.tableId ?: return
        if (_uiState.value.coachBusy) return
        viewModelScope.launch {
            _uiState.update { it.copy(coachBusy = true, coachError = null) }
            runCatching { api.requestCoach(CoachRequest(tableId)) }
                .onSuccess { note ->
                    val summary = note.summary.ifBlank { note.review }
                    _uiState.update {
                        it.copy(
                            coachBusy = false,
                            coachSummary = summary,
                            coachReviews = note.reviews.ifEmpty { it.coachReviews },
                            coachRemaining = note.remaining,
                            coachLimit = note.limit,
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(coachBusy = false, coachError = err.apiErrorMessage("Coaching is unavailable right now."))
                    }
                }
        }
    }

    fun loadMatches() {
        viewModelScope.launch {
            _uiState.update { it.copy(matchesLoading = true, matchesError = null) }
            runCatching { api.getCourtpieceHistory() }
                .onSuccess { page ->
                    _uiState.update { it.copy(matchesLoading = false, matches = page.matches) }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(matchesLoading = false, matchesError = err.apiErrorMessage("Couldn't load Court Piece matches"))
                    }
                }
        }
    }

    fun openMatch(id: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(matchOpen = true, matchLoading = true, matchError = null, match = null) }
            runCatching { api.getCourtpieceMatch(id).match }
                .onSuccess { match ->
                    _uiState.update { it.copy(matchLoading = false, match = match) }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(matchLoading = false, matchError = err.apiErrorMessage("Couldn't load that match"))
                    }
                }
        }
    }

    fun closeMatch() {
        _uiState.update { it.copy(matchOpen = false, match = null, matchError = null) }
    }
}
