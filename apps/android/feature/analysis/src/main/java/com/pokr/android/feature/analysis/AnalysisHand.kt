package com.pokr.android.feature.analysis

import com.pokr.android.core.model.cardCodes
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull

private val Lenient = Json {
    ignoreUnknownKeys = true
    isLenient = true
}

data class HandStreetView(
    val name: String,
    val cards: List<String>,
    val lines: List<String>,
)

data class HandDetailView(
    val hole: List<String>,
    val board: List<String>,
    val streets: List<HandStreetView>,
    val result: String?,
)

fun parseHandDetail(resultJson: String, userId: String): HandDetailView {
    val root = parseObject(resultJson) ?: return HandDetailView(emptyList(), emptyList(), emptyList(), null)
    return detailFrom(root, userId)
}

private fun parseObject(raw: String): JsonObject? {
    var text = raw.trim()
    if (text.isEmpty()) return null
    repeat(2) {
        val element = try {
            Lenient.parseToJsonElement(text)
        } catch (_: Exception) {
            return null
        }
        when (element) {
            is JsonObject -> return element
            is JsonPrimitive -> {
                val inner = element.contentOrNull?.trim().orEmpty()
                if (inner.isEmpty() || inner == text) return null
                text = inner
            }
            else -> return null
        }
    }
    return null
}

private fun detailFrom(root: JsonObject, userId: String): HandDetailView {
    val players = root["players"] as? JsonArray
    val names = mutableMapOf<Int, String>()
    var hole = emptyList<String>()
    players?.forEach { el ->
        val rec = el as? JsonObject ?: return@forEach
        val seat = rec.int("seat")
        val name = rec.string("name")?.takeIf { it.isNotBlank() }
        if (seat != null && name != null) names[seat] = name
        val cards = cardCodes(rec["holeCards"])
        val uid = rec.string("userId")
        if (uid != null && uid == userId && cards.size >= 2) hole = cards.take(2)
        if (hole.isEmpty() && rec.bool("revealed") && cards.size >= 2) hole = cards.take(2)
    }
    val board = cardCodes(root["community"])
    val streets = streetsFrom(root["actions"] as? JsonArray, names)
    val result = winnersLine(root["winners"] as? JsonArray, names)
        ?: root.string("handName")?.takeIf { it.isNotBlank() }
    return HandDetailView(hole = hole, board = board, streets = streets, result = result)
}

private fun streetsFrom(actions: JsonArray?, names: Map<Int, String>): List<HandStreetView> {
    if (actions == null) return emptyList()
    val built = mutableListOf<StreetBuilder>()
    fun current(): StreetBuilder {
        if (built.isEmpty()) built += StreetBuilder("Preflop")
        return built.last()
    }
    for (el in actions) {
        val rec = el as? JsonObject ?: continue
        when (rec.string("type")) {
            "blinds_posted" -> {
                val street = current()
                val sbSeat = rec.int("sbSeat")
                val bbSeat = rec.int("bbSeat")
                val sb = rec.int("sb")
                val bb = rec.int("bb")
                if (sbSeat != null && sb != null) {
                    street.lines += "${names[sbSeat] ?: "Seat ${sbSeat + 1}"} posts small blind $sb"
                }
                if (bbSeat != null && bb != null) {
                    street.lines += "${names[bbSeat] ?: "Seat ${bbSeat + 1}"} posts big blind $bb"
                }
            }
            "street" -> {
                val name = streetLabel(rec.string("street"))
                val cards = cardCodes(rec["cards"])
                built += StreetBuilder(name, cards)
            }
            "action" -> {
                val seat = rec.int("seat") ?: continue
                val kind = rec.string("action") ?: continue
                val amount = rec.int("amount") ?: 0
                val who = names[seat] ?: "Seat ${seat + 1}"
                val line = actionLine(who, kind, amount) ?: continue
                current().lines += line
            }
        }
    }
    return built.map { HandStreetView(it.name, it.cards, it.lines.toList()) }
}

private class StreetBuilder(
    val name: String,
    val cards: List<String> = emptyList(),
    val lines: MutableList<String> = mutableListOf(),
)

private fun streetLabel(raw: String?): String = when (raw) {
    "preflop" -> "Preflop"
    "flop" -> "Flop"
    "turn" -> "Turn"
    "river" -> "River"
    null, "" -> "Street"
    else -> raw.replaceFirstChar { if (it.isLowerCase()) it.titlecase() else it.toString() }
}

private fun actionLine(who: String, kind: String, amount: Int): String? {
    val chips = if (amount > 0) " $amount" else ""
    return when (kind) {
        "fold" -> "$who folds"
        "check" -> "$who checks"
        "call" -> "$who calls$chips"
        "bet" -> "$who bets$chips"
        "raise" -> "$who raises to$chips"
        "allin", "all_in" -> "$who goes all-in$chips"
        else -> null
    }
}

private fun winnersLine(winners: JsonArray?, names: Map<Int, String>): String? {
    if (winners == null || winners.isEmpty()) return null
    val parts = winners.mapNotNull { el ->
        val rec = el as? JsonObject ?: return@mapNotNull null
        val seat = rec.int("seat")
        val name = rec.string("name")?.takeIf { it.isNotBlank() }
            ?: seat?.let { names[it] ?: "Seat ${it + 1}" }
            ?: "Winner"
        val hand = rec.string("handName")?.takeIf { it.isNotBlank() }
        val amount = rec.int("amount")
        buildString {
            append(name)
            if (hand != null) append(" with $hand")
            if (amount != null && amount > 0) append(" · $amount")
        }
    }
    if (parts.isEmpty()) return null
    return parts.joinToString(", ")
}

private fun JsonObject.string(key: String): String? {
    val el = this[key] ?: return null
    return (el as? JsonPrimitive)?.contentOrNull
}

private fun JsonObject.int(key: String): Int? = runCatching {
    val prim = this[key] as? JsonPrimitive ?: return null
    if (prim.isString) return null
    prim.intOrNull ?: prim.content.toDoubleOrNull()?.takeIf { it % 1.0 == 0.0 }?.toInt()
}.getOrNull()

private fun JsonObject.bool(key: String): Boolean {
    val prim = this[key] as? JsonPrimitive ?: return false
    return prim.contentOrNull == "true"
}
