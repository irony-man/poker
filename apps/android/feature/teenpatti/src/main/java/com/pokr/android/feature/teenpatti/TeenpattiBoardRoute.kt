package com.pokr.android.feature.teenpatti

import kotlinx.serialization.Serializable

@Serializable
data class TeenpattiBoardRoute(
    val id: String,
    val invite: String? = null,
    val spectate: Boolean = false,
)
