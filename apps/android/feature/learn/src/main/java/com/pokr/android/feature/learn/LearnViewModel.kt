package com.pokr.android.feature.learn

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class LearnUiState(
    val ready: Boolean = false,
    val progress: LearnSnapshot = emptyLearn(),
)

@HiltViewModel
class LearnViewModel @Inject constructor(
    private val store: LearnProgressStore,
) : ViewModel() {

    private val _uiState = MutableStateFlow(LearnUiState())
    val uiState: StateFlow<LearnUiState> = _uiState.asStateFlow()

    init {
        viewModelScope.launch {
            store.snapshot.collect { snap ->
                _uiState.value = LearnUiState(ready = true, progress = snap)
            }
        }
    }

    fun openModule(id: ModuleId, pct: Int) {
        val key = moduleKey(id)
        viewModelScope.launch {
            store.update { current ->
                val row = current.modules[key] ?: ModuleProgress()
                if (row.status == "done") return@update current
                current.copy(
                    modules = current.modules + (key to ModuleProgress(
                        status = "progress",
                        pct = maxOf(row.pct, pct.coerceIn(0, 100)),
                    )),
                )
            }
        }
    }

    fun completeModule(id: ModuleId) {
        val key = moduleKey(id)
        viewModelScope.launch {
            store.update { current ->
                current.copy(
                    modules = current.modules + (key to ModuleProgress(status = "done", pct = 100)),
                )
            }
        }
    }

    fun viewAction(key: ActionKey) {
        val name = actionKeyName(key)
        viewModelScope.launch {
            store.update { current ->
                val viewed = if (name in current.actionsViewed) current.actionsViewed else current.actionsViewed + name
                val pct = (viewed.size * 100) / BettingActions.size
                val row = current.modules["bet"] ?: ModuleProgress()
                val modules = if (row.status == "done") {
                    current.modules
                } else {
                    current.modules + ("bet" to ModuleProgress("progress", maxOf(row.pct, pct)))
                }
                current.copy(actionsViewed = viewed, modules = modules)
            }
        }
    }

    fun answerQuiz(qid: String, choice: QuizChoice, correct: Boolean) {
        viewModelScope.launch {
            store.update { current ->
                val answers = current.quizAnswers.filter { it.qid != qid } +
                    QuizAnswerRecord(qid, quizChoiceName(choice), correct)
                val pct = (answers.size * 100) / Quiz.size
                val row = current.modules["quiz"] ?: ModuleProgress()
                val modules = if (row.status == "done") {
                    current.modules
                } else {
                    current.modules + ("quiz" to ModuleProgress("progress", pct))
                }
                current.copy(quizAnswers = answers, modules = modules)
            }
        }
    }

    fun finishQuiz() {
        viewModelScope.launch {
            store.update { current ->
                current.copy(
                    quizFinished = true,
                    modules = current.modules + ("quiz" to ModuleProgress("done", 100)),
                )
            }
        }
    }

    fun resetQuiz() {
        viewModelScope.launch {
            store.update { current ->
                current.copy(
                    quizAnswers = emptyList(),
                    quizFinished = false,
                    modules = current.modules + ("quiz" to ModuleProgress("todo", 0)),
                )
            }
        }
    }

    fun completePractice() {
        viewModelScope.launch {
            store.update { current ->
                current.copy(
                    practiceDone = true,
                    modules = current.modules + ("practice" to ModuleProgress("done", 100)),
                )
            }
        }
    }
}
