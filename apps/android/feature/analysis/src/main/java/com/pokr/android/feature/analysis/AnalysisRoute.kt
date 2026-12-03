package com.pokr.android.feature.analysis

import kotlinx.serialization.Serializable

@Serializable
data class AnalysisRoute(
    val tableId: String? = null,
    val handId: String? = null,
)
