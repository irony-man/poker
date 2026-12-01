package com.pokr.android.feature.learn

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.hilt.navigation.compose.hiltViewModel
import com.pokr.android.core.designsystem.LockPortraitOrientation
import com.pokr.android.core.designsystem.PokrColors
import com.pokr.android.core.designsystem.PokrFonts
import com.pokr.android.core.designsystem.PokrGhostButton
import com.pokr.android.core.designsystem.PokrPrimaryButton
import com.pokr.android.core.designsystem.PokrRadius
import com.pokr.android.core.designsystem.pokrPageGround

@Composable
fun LearnScreen(
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: LearnViewModel = hiltViewModel(),
) {
    LockPortraitOrientation()
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val page = androidx.compose.runtime.saveable.rememberSaveable { androidx.compose.runtime.mutableStateOf("hub") }
    val progress = state.progress

    fun go(next: String) {
        page.value = next
    }

    Column(modifier = modifier.fillMaxSize()) {
        when {
            page.value == "hub" -> LearnHub(
                progress = progress,
                onBack = onBack,
                onOpen = ::go,
            )
            page.value == "rank" -> RankingsLesson(
                onOpen = { viewModel.openModule(ModuleId.Rank, 20) },
                onBack = { go("hub") },
                onQuiz = { go("quiz:1") },
                onNext = {
                    viewModel.completeModule(ModuleId.Rank)
                    go("flow:1")
                },
            )
            page.value.startsWith("flow:") -> {
                val step = page.value.substringAfter(":").toIntOrNull()?.coerceIn(1, HandSteps.size) ?: 1
                HandFlowLesson(
                    step = step,
                    onOpen = { viewModel.openModule(ModuleId.Flow, (step * 100) / HandSteps.size) },
                    onBack = {
                        if (step <= 1) go("hub") else go("flow:${step - 1}")
                    },
                    onJump = { go("flow:$it") },
                    onNext = {
                        if (step >= HandSteps.size) {
                            viewModel.completeModule(ModuleId.Flow)
                            go("bet")
                        } else {
                            go("flow:${step + 1}")
                        }
                    },
                )
            }
            page.value == "bet" -> ActionsLesson(
                viewed = progress.actionsViewed,
                onOpen = { viewModel.openModule(ModuleId.Bet, 10) },
                onView = viewModel::viewAction,
                onDone = { viewModel.completeModule(ModuleId.Bet) },
                onBack = { go("flow:${HandSteps.size}") },
                onNext = {
                    viewModel.completeModule(ModuleId.Bet)
                    go("tips")
                },
            )
            page.value == "tips" -> TipsLesson(
                onOpen = { viewModel.openModule(ModuleId.Tips, 30) },
                onDone = { viewModel.completeModule(ModuleId.Tips) },
                onBack = { go("bet") },
                onNext = {
                    viewModel.completeModule(ModuleId.Tips)
                    go("quiz:1")
                },
            )
            page.value.startsWith("quiz:") -> {
                val index = page.value.substringAfter(":").toIntOrNull()?.coerceIn(1, Quiz.size) ?: 1
                QuizLesson(
                    index = index,
                    answers = progress.quizAnswers,
                    onOpen = { viewModel.openModule(ModuleId.Quiz, ((index - 1) * 100) / Quiz.size) },
                    onAnswer = viewModel::answerQuiz,
                    onBack = { if (index <= 1) go("hub") else go("quiz:${index - 1}") },
                    onNext = {
                        if (index >= Quiz.size) {
                            viewModel.finishQuiz()
                            go("quiz-results")
                        } else {
                            go("quiz:${index + 1}")
                        }
                    },
                )
            }
            page.value == "quiz-results" -> QuizResultsLesson(
                progress = progress,
                onBack = { go("hub") },
                onRetry = {
                    viewModel.resetQuiz()
                    go("quiz:1")
                },
                onPractice = { go("practice:1") },
            )
            page.value.startsWith("practice:") -> {
                val step = page.value.substringAfter(":").toIntOrNull()?.coerceIn(1, PracticeSteps.size) ?: 1
                PracticeLesson(
                    step = step,
                    onOpen = { viewModel.openModule(ModuleId.Practice, (step * 100) / 4) },
                    onBack = { go("hub") },
                    onPlay = {
                        if (step >= PracticeSteps.size) {
                            viewModel.completePractice()
                            go("practice-done")
                        } else {
                            go("practice:${step + 1}")
                        }
                    },
                )
            }
            page.value == "practice-done" -> PracticeDoneLesson(
                onDone = { go("hub") },
            )
            else -> LearnHub(progress = progress, onBack = onBack, onOpen = ::go)
        }
    }
}

@Composable
internal fun LearnFrame(
    title: String,
    subtitle: String,
    onBack: () -> Unit,
    backLabel: String,
    nextLabel: String? = null,
    onNext: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .pokrPageGround()
            .statusBarsPadding()
            .navigationBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            PokrGhostButton(text = backLabel, onClick = onBack)
            if (nextLabel != null && onNext != null) {
                PokrPrimaryButton(text = nextLabel, onClick = onNext)
            }
        }
        Text(
            text = title,
            color = PokrColors.TextPrimary,
            fontFamily = PokrFonts.Display,
            fontWeight = FontWeight.Bold,
            fontSize = 28.sp,
        )
        Text(
            text = subtitle,
            color = PokrColors.TextMuted,
            fontFamily = PokrFonts.Body,
            fontSize = 14.sp,
            lineHeight = 20.sp,
        )
        content()
    }
}

@Composable
private fun LearnHub(
    progress: LearnSnapshot,
    onBack: () -> Unit,
    onOpen: (String) -> Unit,
) {
    val finished = LearnModules.count { progress.modules[moduleKey(it.id)]?.status == "done" }
    val started = finished > 0 || LearnModules.any { progress.modules[moduleKey(it.id)]?.status == "progress" }
    val next = LearnModules.firstOrNull { mod ->
        if (mod.id == ModuleId.Practice && !progress.quizFinished) return@firstOrNull false
        progress.modules[moduleKey(mod.id)]?.status != "done"
    } ?: LearnModules.first()
    val primary = if (started) "Continue: ${next.title}" else "Start with hand rankings"
    LearnFrame(
        title = "Learn",
        subtitle = "Poker basics for new players. No-Limit Hold'em. Six short modules, a quiz, and one coached practice hand. Play money only.",
        onBack = onBack,
        backLabel = "Back",
        nextLabel = "Hand rankings",
        onNext = { onOpen("rank") },
    ) {
        LessonPanel(color = PokrColors.BgChrome) {
            Text(
                text = "No-Limit Hold'em · for beginners",
                color = PokrColors.Brass,
                fontFamily = PokrFonts.Body,
                fontWeight = FontWeight.SemiBold,
                fontSize = 12.sp,
            )
            Text(
                text = "Learn poker in about 10 minutes.",
                color = PokrColors.Cream,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.Bold,
                fontSize = 26.sp,
            )
            Text(
                text = "$finished of ${LearnModules.size} modules done. Progress stays on this device.",
                color = PokrColors.CreamMuted,
                fontFamily = PokrFonts.Body,
                fontSize = 14.sp,
            )
            PokrPrimaryButton(text = primary, onClick = { onOpen(routeFor(next.id)) })
            if (progress.quizFinished) {
                PokrGhostButton(text = "Take the quiz", onClick = { onOpen("quiz:1") })
            }
        }
        LearnModules.forEach { mod ->
            val row = progress.modules[moduleKey(mod.id)] ?: ModuleProgress()
            val locked = mod.id == ModuleId.Practice && !progress.quizFinished
            val status = when {
                locked -> "Finish the quiz to unlock"
                row.status == "done" -> "Done"
                row.status == "progress" -> "In progress · ${row.pct}%"
                else -> "To do · ${mod.minutes} min"
            }
            LessonPanel(
                modifier = Modifier.clickable(enabled = !locked) { onOpen(routeFor(mod.id)) },
            ) {
                Text(
                    text = mod.title,
                    color = PokrColors.TextPrimary,
                    fontFamily = PokrFonts.Display,
                    fontWeight = FontWeight.Bold,
                    fontSize = 18.sp,
                )
                Text(
                    text = mod.description,
                    color = PokrColors.TextMuted,
                    fontFamily = PokrFonts.Body,
                    fontSize = 14.sp,
                )
                Text(
                    text = status,
                    color = if (row.status == "done") PokrColors.Positive else PokrColors.TextMuted,
                    fontFamily = PokrFonts.Body,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 13.sp,
                )
            }
        }
    }
}

private fun routeFor(id: ModuleId): String = when (id) {
    ModuleId.Rank -> "rank"
    ModuleId.Flow -> "flow:1"
    ModuleId.Bet -> "bet"
    ModuleId.Tips -> "tips"
    ModuleId.Quiz -> "quiz:1"
    ModuleId.Practice -> "practice:1"
}

@Composable
internal fun LessonPanel(
    modifier: Modifier = Modifier,
    color: Color = PokrColors.BgPanel,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(PokrRadius.Md))
            .background(color)
            .border(1.dp, PokrColors.Line, RoundedCornerShape(PokrRadius.Md))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        content = content,
    )
}

@Composable
internal fun CardRow(codes: List<String>, faceDown: Boolean = false) {
    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        if (faceDown) {
            repeat(2) {
                com.pokr.android.core.designsystem.PlayingCard(
                    code = null,
                    faceDown = true,
                    width = 36.dp,
                    height = 52.dp,
                    animateDeal = false,
                )
            }
        }
        codes.forEach { code ->
            com.pokr.android.core.designsystem.PlayingCard(
                code = code,
                width = 36.dp,
                height = 52.dp,
                animateDeal = false,
            )
        }
    }
}

@Composable
private fun RankingsLesson(
    onOpen: () -> Unit,
    onBack: () -> Unit,
    onQuiz: () -> Unit,
    onNext: () -> Unit,
) {
    LaunchedEffect(Unit) { onOpen() }
    LearnFrame(
        title = "Hand rankings",
        subtitle = "Best to worst, in the order the hand evaluator uses. The % is a published chance of making that category by the river with 7 cards.",
        onBack = onBack,
        backLabel = "Learn hub",
        nextLabel = "Next",
        onNext = onNext,
    ) {
        HandRankings.forEach { row ->
            val wash = if (row.place == 1) Color(0xFFFDF4D9) else PokrColors.BgPanel
            LessonPanel(color = wash) {
                Text(
                    text = "${row.place}",
                    color = PokrColors.TextPrimary,
                    fontFamily = PokrFonts.Display,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                )
                CardRow(row.cards)
                Text(
                    text = row.name,
                    color = PokrColors.TextPrimary,
                    fontFamily = PokrFonts.Display,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                )
                Text(
                    text = row.blurb,
                    color = PokrColors.TextMuted,
                    fontFamily = PokrFonts.Body,
                    fontSize = 14.sp,
                )
                Text(
                    text = row.approx,
                    color = PokrColors.TextMuted,
                    fontFamily = PokrFonts.Body,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 14.sp,
                )
            }
        }
        LessonPanel {
            Text(
                text = "How to read it",
                color = PokrColors.TextPrimary,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.Bold,
                fontSize = 18.sp,
            )
            Text(
                text = "You always make the best five-card hand from your 2 hole cards and the 5 on the board. Suits never rank. A tie is split.",
                color = PokrColors.TextMuted,
                fontFamily = PokrFonts.Body,
                fontSize = 14.sp,
            )
            Text(
                text = "Kicker example",
                color = PokrColors.TextMuted,
                fontFamily = PokrFonts.Body,
                fontWeight = FontWeight.SemiBold,
                fontSize = 12.sp,
            )
            CardRow(KickerKing)
            Text("beats", color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 14.sp)
            CardRow(KickerQueen)
            Text(
                text = "Both hands are one pair on A-7-2-9-4. The king kicker wins.",
                color = PokrColors.TextMuted,
                fontFamily = PokrFonts.Body,
                fontSize = 14.sp,
            )
        }
        LessonPanel {
            Text(
                text = "Remember",
                color = PokrColors.TextPrimary,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.Bold,
                fontSize = 18.sp,
            )
            Text("Flush beats straight.", color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 14.sp)
            Text("Full house beats flush.", color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 14.sp)
            Text("A-2-3-4-5 is the lowest straight.", color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 14.sp)
            Text(
                text = "A royal flush is the ace-high straight flush. The evaluator does not give it a separate category.",
                color = PokrColors.TextMuted,
                fontFamily = PokrFonts.Body,
                fontSize = 14.sp,
            )
        }
        PokrGhostButton(text = "Test yourself", onClick = onQuiz)
    }
}
