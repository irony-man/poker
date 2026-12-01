package com.pokr.android.feature.gadha

import kotlinx.serialization.Serializable

@Serializable
data class GadhaBoardRoute(
    val id: String,
    val invite: String? = null,
    val spectate: Boolean = false,
)
