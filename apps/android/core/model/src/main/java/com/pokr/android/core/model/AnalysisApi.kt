package com.pokr.android.core.model

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

@Serializable
data class AnalysisPlayerDto(
    val userId: String = "",
    val name: String = "",
    val isBot: Boolean = false,
)

@Serializable
data class AnalysisTableDto(
    val tableId: String,
    val source: String = "online",
    val opponents: String = "players",
    val firstAt: Long = 0,
    val lastAt: Long = 0,
    val hands: Int = 0,
    val handsWon: Int = 0,
    val players: List<AnalysisPlayerDto> = emptyList(),
    val coached: Boolean = false,
)

@Serializable
data class AnalysisTablesResponse(
    val tables: List<AnalysisTableDto> = emptyList(),
    val nextBefore: Long? = null,
)

@Serializable
data class AnalysisHandsResponse(
    val hands: List<MyHandRow> = emptyList(),
    val nextBefore: Long? = null,
)

@Serializable
data class CoachRequest(
    val tableId: String,
)

/** Quota payload from GET api/me/analysis/coach/quota. */
@Serializable
data class CoachQuotaResponse(
    val limit: Int = 0,
    val used: Int = 0,
    val remaining: Int = 0,
    val reviews: Map<String, String> = emptyMap(),
    val summary: String = "",
)

/** Success payload from POST api/me/analysis/coach. Failures arrive as HTTP errors. */
@Serializable
data class CoachNoteResponse(
    val ok: Boolean = true,
    val review: String = "",
    val reviews: Map<String, String> = emptyMap(),
    val summary: String = "",
    val cached: Boolean = false,
    val limit: Int = 0,
    val used: Int = 0,
    val remaining: Int = 0,
)

@Serializable
data class ContestHandWinnerDto(
    val name: String = "",
    val amount: Int = 0,
    val handName: String? = null,
)

@Serializable
data class ContestHandSummaryDto(
    val id: String,
    val handNumber: Int = 0,
    val startedAt: Long? = null,
    val endedAt: Long? = null,
    val winners: List<ContestHandWinnerDto> = emptyList(),
    val resultJson: JsonElement? = null,
)

@Serializable
data class ContestHandsResponse(
    val hands: List<ContestHandSummaryDto> = emptyList(),
)

@Serializable
data class CourtpieceHistoryPlayerDto(
    val seat: Int = 0,
    val userId: String? = null,
    val name: String? = null,
    val isBot: Boolean = false,
    val team: Int = 0,
)

@Serializable
data class CourtpieceMatchListDto(
    val id: String,
    val name: String = "",
    val finishedAt: Long = 0,
    val rulesVariant: String = "",
    val winnerTeam: Int = 0,
    val teamHands: List<Int> = emptyList(),
    val courts: List<Int> = emptyList(),
    val youSeat: Int? = null,
    val dealCount: Int = 0,
    val players: List<CourtpieceHistoryPlayerDto> = emptyList(),
)

@Serializable
data class CourtpieceHistoryResponse(
    val matches: List<CourtpieceMatchListDto> = emptyList(),
)

@Serializable
data class CourtpieceTrickPlayDto(
    val seat: Int = 0,
    val card: String = "",
)

@Serializable
data class CourtpieceTrickDto(
    val trick: Int = 0,
    val plays: List<CourtpieceTrickPlayDto> = emptyList(),
    val winner: Int = 0,
    val collected: Int = 0,
)

@Serializable
data class CourtpieceDealDto(
    val handNumber: Int = 0,
    val dealer: Int = 0,
    val trump: String? = null,
    val tricks: List<Int> = emptyList(),
    val winningTeam: Int = 0,
    val court: Boolean = false,
    val handsAwarded: Int = 0,
    val trickLog: List<CourtpieceTrickDto> = emptyList(),
)

@Serializable
data class CourtpieceMatchDetailDto(
    val id: String,
    val name: String = "",
    val finishedAt: Long = 0,
    val rulesVariant: String = "",
    val winnerTeam: Int = 0,
    val teamHands: List<Int> = emptyList(),
    val courts: List<Int> = emptyList(),
    val players: List<CourtpieceHistoryPlayerDto> = emptyList(),
    val deals: List<CourtpieceDealDto> = emptyList(),
)

@Serializable
data class CourtpieceMatchResponse(
    val match: CourtpieceMatchDetailDto,
)

@Serializable
data class TableSessionDto(
    val tableId: String = "",
    val name: String = "",
    val startedAt: Long = 0,
    val endedAt: Long = 0,
    val sharedHands: Int = 0,
    val viewerNet: Int? = null,
)

@Serializable
data class TablesTogetherResponse(
    val tables: List<TableSessionDto> = emptyList(),
    val nextBefore: Long? = null,
)
