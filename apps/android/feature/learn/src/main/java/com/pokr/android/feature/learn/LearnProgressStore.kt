package com.pokr.android.feature.learn

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

private val Context.learnProgressDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "pokr_learn",
)

private val ProgressKey = stringPreferencesKey("pokr.learn.progress")

private val LearnJson = Json {
    ignoreUnknownKeys = true
    encodeDefaults = true
}

@Serializable
data class ModuleProgress(
    val status: String = "todo",
    val pct: Int = 0,
)

@Serializable
data class QuizAnswerRecord(
    val qid: String,
    val choice: String,
    val correct: Boolean = false,
)

@Serializable
data class LearnSnapshot(
    val modules: Map<String, ModuleProgress> = emptyModules(),
    val actionsViewed: List<String> = emptyList(),
    val quizAnswers: List<QuizAnswerRecord> = emptyList(),
    val quizFinished: Boolean = false,
    val practiceDone: Boolean = false,
)

private val ModuleKeys = listOf("rank", "flow", "bet", "tips", "quiz", "practice")

fun emptyModules(): Map<String, ModuleProgress> =
    ModuleKeys.associateWith { ModuleProgress() }

fun emptyLearn(): LearnSnapshot = LearnSnapshot()

fun sanitizeLearn(raw: LearnSnapshot): LearnSnapshot {
    val modules = emptyModules().toMutableMap()
    for (id in ModuleKeys) {
        val row = raw.modules[id] ?: continue
        if (row.status != "todo" && row.status != "progress" && row.status != "done") continue
        val pct = if (row.pct in 0..100) row.pct else 0
        modules[id] = ModuleProgress(row.status, pct)
    }
    val actions = raw.actionsViewed.filter { actionKeyOf(it) != null }.distinct()
    val answers = raw.quizAnswers.mapNotNull { row ->
        if (row.qid.isBlank() || quizChoiceOf(row.choice) == null) null
        else QuizAnswerRecord(row.qid, row.choice, row.correct)
    }
    return LearnSnapshot(
        modules = modules,
        actionsViewed = actions,
        quizAnswers = answers,
        quizFinished = raw.quizFinished,
        practiceDone = raw.practiceDone,
    )
}

@Singleton
class LearnProgressStore @Inject constructor(
    @ApplicationContext context: Context,
) {
    private val dataStore = context.learnProgressDataStore

    val snapshot: Flow<LearnSnapshot> = dataStore.data
        .map { prefs -> decode(prefs[ProgressKey]) }
        .catch { emit(emptyLearn()) }

    suspend fun update(transform: (LearnSnapshot) -> LearnSnapshot) {
        dataStore.edit { prefs ->
            val current = decode(prefs[ProgressKey])
            val next = sanitizeLearn(transform(current))
            prefs[ProgressKey] = LearnJson.encodeToString(LearnSnapshot.serializer(), next)
        }
    }

    private fun decode(raw: String?): LearnSnapshot {
        if (raw.isNullOrBlank()) return emptyLearn()
        return try {
            sanitizeLearn(LearnJson.decodeFromString(LearnSnapshot.serializer(), raw))
        } catch (_: Exception) {
            emptyLearn()
        }
    }
}
