package com.pokr.android.core.model

import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable

@Serializable
data class ContestEntrant(
    val userId: String,
    val name: String,
    val isBot: Boolean? = null,
    val registeredAt: Long = 0,
)

@Serializable
data class ContestPendingInvite(
    val userId: String,
    val name: String,
    val invitedAt: Long = 0,
)

@Serializable
data class ContestPlacement(
    val userId: String,
    val name: String,
    val place: Int,
    val prizeWhuffies: Int? = null,
    val prizeChips: Int? = null,
)

@Serializable
data class ContestBlindInfo(
    val levelIndex: Int,
    val smallBlind: Int,
    val bigBlind: Int,
    val handsAtLevel: Int,
    val handsUntilNext: Int,
)

@Serializable
data class ContestPlayerAssignment(
    val userId: String,
    val tableId: String? = null,
    val matchId: String? = null,
    val eliminated: Boolean = false,
    val place: Int? = null,
)

@Serializable
data class ContestView(
    val id: String,
    val inviteCode: String,
    val name: String,
    val mode: String,
    val status: String,
    val hostUserId: String,
    val fieldSize: Int,
    val startingStack: Int,
    val smallBlind: Int,
    val bigBlind: Int,
    val turnTimeMs: Int,
    /** Wallet chips each entrant pays. 0 when the server omits a buy-in. */
    val entryFee: Int = 0,
    val isPrivate: Boolean = true,
    val entrants: List<ContestEntrant> = emptyList(),
    val pendingInvites: List<ContestPendingInvite> = emptyList(),
    val placements: List<ContestPlacement> = emptyList(),
    val tableId: String? = null,
    val blinds: ContestBlindInfo? = null,
    val handsPlayed: Int = 0,
    val handLimit: Int? = null,
    val assignments: List<ContestPlayerAssignment> = emptyList(),
    val createdAt: Long = 0,
    val startedAt: Long? = null,
    val completedAt: Long? = null,
)

@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class CreateContestRequest(
    val userId: String,
    val name: String = "Contest",
    val mode: String,
    val fieldSize: Int,
    val startingStack: Int = 1000,
    val smallBlind: Int = 5,
    val bigBlind: Int = 10,
    val turnTimeMs: Int = 20_000,
    val botCount: Int = 0,
    val isPrivate: Boolean = true,
    val inviteCode: String? = null,
    val autoStart: Boolean = false,
    val handLimit: Int? = null,
    val inviteFriendIds: List<String> = emptyList(),
    /** Omitted unless a rematch has a real buy-in. Must equal startingStack. */
    @EncodeDefault(EncodeDefault.Mode.NEVER)
    val entryFee: Int? = null,
)

@Serializable
data class ContestResponse(
    val contest: ContestView,
    val inviteCount: Int = 0,
)

@Serializable
data class ContestListResponse(
    val contests: List<ContestView> = emptyList(),
)
