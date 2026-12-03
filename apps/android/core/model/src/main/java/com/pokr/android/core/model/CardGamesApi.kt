package com.pokr.android.core.model

import kotlinx.serialization.Serializable

@Serializable
data class CreateGadhaRequest(
    val name: String? = null,
    val botCount: Int = 3,
    val botLevel: String = "mixed",
    val inviteCode: String? = null,
)

@Serializable
data class CreateGadhaResponse(
    val gadhaId: String = "",
    val id: String = "",
    val inviteCode: String = "",
    val name: String = "",
) {
    fun resolvedId(): String = gadhaId.ifBlank { id }
    fun resolvedInvite(): String = inviteCode
}

@Serializable
data class GadhaInviteResponse(
    val gadhaId: String = "",
    val id: String = "",
    val inviteCode: String = "",
    val name: String = "",
) {
    fun resolvedId(): String = gadhaId.ifBlank { id }
    fun resolvedInvite(): String = inviteCode
}

@Serializable
data class CreateTeenpattiRequest(
    val name: String? = null,
    val boot: Int = 10,
    val botCount: Int = 2,
    val botDifficulty: String = "medium",
    val inviteCode: String? = null,
)

@Serializable
data class CreateTeenpattiResponse(
    val teenpattiId: String = "",
    val id: String = "",
    val inviteCode: String = "",
    val name: String = "",
    val boot: Int = 10,
) {
    fun resolvedId(): String = teenpattiId.ifBlank { id }
    fun resolvedInvite(): String = inviteCode
}

@Serializable
data class TeenpattiInviteResponse(
    val teenpattiId: String = "",
    val id: String = "",
    val inviteCode: String = "",
    val name: String = "",
    val boot: Int = 10,
) {
    fun resolvedId(): String = teenpattiId.ifBlank { id }
    fun resolvedInvite(): String = inviteCode
}
