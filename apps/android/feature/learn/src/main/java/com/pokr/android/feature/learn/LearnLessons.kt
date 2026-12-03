package com.pokr.android.feature.learn

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pokr.android.core.designsystem.PokrColors
import com.pokr.android.core.designsystem.PokrFonts
import com.pokr.android.core.designsystem.PokrGhostButton
import com.pokr.android.core.designsystem.PokrPrimaryButton
import com.pokr.android.core.designsystem.PokrRadius

@Composable
internal fun HandFlowLesson(
    step: Int,
    onOpen: () -> Unit,
    onBack: () -> Unit,
    onJump: (Int) -> Unit,
    onNext: () -> Unit,
) {
    LaunchedEffect(step) { onOpen() }
    val current = HandSteps[step - 1]
    val last = step == HandSteps.size
    LearnFrame(
        title = "How a hand plays out",
        subtitle = "One hand of No-Limit Hold'em, from blinds to showdown. Pots on the table are an example.",
        onBack = onBack,
        backLabel = if (step == 1) "Learn hub" else "Back",
        nextLabel = if (last) "Finish" else "Next",
        onNext = onNext,
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            HandSteps.forEach { item ->
                val selected = item.n == step
                Text(
                    text = "${item.n}",
                    color = if (selected) PokrColors.AccentInk else PokrColors.TextMuted,
                    fontFamily = PokrFonts.Display,
                    fontWeight = FontWeight.Bold,
                    fontSize = 14.sp,
                    modifier = Modifier
                        .clip(RoundedCornerShape(PokrRadius.Button))
                        .background(if (selected) PokrColors.Brass else PokrColors.BgRaised)
                        .clickable { onJump(item.n) }
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                )
            }
        }
        Text(
            text = current.title,
            color = PokrColors.TextPrimary,
            fontFamily = PokrFonts.Display,
            fontWeight = FontWeight.Bold,
            fontSize = 22.sp,
        )
        Text(
            text = current.body,
            color = PokrColors.TextPrimary,
            fontFamily = PokrFonts.Body,
            fontSize = 14.sp,
            lineHeight = 20.sp,
        )
        LessonPanel(color = PokrColors.FeltGreen) {
            Text(
                text = "Pot ${current.pot}",
                color = PokrColors.Cream,
                fontFamily = PokrFonts.Body,
                fontWeight = FontWeight.SemiBold,
                fontSize = 14.sp,
            )
            if (current.holeDown) {
                CardRow(emptyList(), faceDown = true)
            }
            current.hero?.let { cards ->
                Text("You", color = PokrColors.Cream, fontFamily = PokrFonts.Body, fontSize = 13.sp)
                CardRow(cards)
            }
            if (current.board.isNotEmpty()) CardRow(current.board)
            current.villain?.let { cards ->
                Text("Other hand", color = PokrColors.Cream, fontFamily = PokrFonts.Body, fontSize = 13.sp)
                CardRow(cards)
            }
            current.tag?.let {
                Text(it, color = PokrColors.BrassLight, fontFamily = PokrFonts.Body, fontSize = 13.sp)
            }
        }
        val aside = if (current.hero != null && current.villain != null) ShowdownLine else current.note
        if (aside.isNotBlank()) {
            Text(
                text = aside,
                color = PokrColors.TextMuted,
                fontFamily = PokrFonts.Body,
                fontSize = 14.sp,
            )
        }
    }
}

@Composable
internal fun ActionsLesson(
    viewed: List<String>,
    onOpen: () -> Unit,
    onView: (ActionKey) -> Unit,
    onDone: () -> Unit,
    onBack: () -> Unit,
    onNext: () -> Unit,
) {
    LaunchedEffect(Unit) { onOpen() }
    LearnFrame(
        title = "Betting actions",
        subtitle = "Five moves you can make when it is your turn. Chip amounts are examples.",
        onBack = onBack,
        backLabel = "Back",
        nextLabel = "Next",
        onNext = onNext,
    ) {
        Text(
            text = "${viewed.size} of ${BettingActions.size} opened",
            color = PokrColors.BrassDim,
            fontFamily = PokrFonts.Body,
            fontWeight = FontWeight.SemiBold,
            fontSize = 12.sp,
        )
        BettingActions.forEach { action ->
            val open = actionKeyName(action.key) in viewed
            LessonPanel(
                modifier = Modifier
                    .border(
                        width = if (open) 2.dp else 1.dp,
                        color = if (open) PokrColors.Brass else PokrColors.Line,
                        shape = RoundedCornerShape(PokrRadius.Md),
                    )
                    .clickable { onView(action.key) },
            ) {
                CardRow(action.board)
                Text(
                    text = action.tag,
                    color = when (action.tone) {
                        "danger" -> PokrColors.Danger
                        "dark" -> PokrColors.TextMuted
                        else -> PokrColors.BrassDim
                    },
                    fontFamily = PokrFonts.Body,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 13.sp,
                )
                Text(
                    text = action.title,
                    color = PokrColors.TextPrimary,
                    fontFamily = PokrFonts.Display,
                    fontWeight = FontWeight.Bold,
                    fontSize = 18.sp,
                )
                Text(
                    text = action.example,
                    color = PokrColors.TextMuted,
                    fontFamily = PokrFonts.Body,
                    fontSize = 13.sp,
                )
                Text(
                    text = action.body,
                    color = PokrColors.TextMuted,
                    fontFamily = PokrFonts.Body,
                    fontSize = 14.sp,
                )
            }
        }
        LessonPanel(color = PokrColors.BgChrome) {
            Text(
                text = "No-Limit means…",
                color = PokrColors.Cream,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.Bold,
                fontSize = 18.sp,
            )
            Text(
                text = "You can bet any amount up to everything in front of you, any time it is your turn. Micro stakes tables use blinds of $MicroBlinds.",
                color = PokrColors.CreamMuted,
                fontFamily = PokrFonts.Body,
                fontSize = 14.sp,
            )
            PokrPrimaryButton(text = "Mark as read", onClick = onDone)
        }
    }
}

@Composable
internal fun TipsLesson(
    onOpen: () -> Unit,
    onDone: () -> Unit,
    onBack: () -> Unit,
    onNext: () -> Unit,
) {
    LaunchedEffect(Unit) { onOpen() }
    LearnFrame(
        title = "Beginner tips",
        subtitle = "Eight habits that save chips at every table. Play money only.",
        onBack = onBack,
        backLabel = "Back",
        nextLabel = "Next",
        onNext = {
            onDone()
            onNext()
        },
    ) {
        Tips.forEach { tip ->
            LessonPanel {
                Text(
                    text = "Tip ${tip.n}",
                    color = PokrColors.TextMuted,
                    fontFamily = PokrFonts.Body,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 12.sp,
                )
                Text(
                    text = tip.title,
                    color = PokrColors.TextPrimary,
                    fontFamily = PokrFonts.Display,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                )
                Text(
                    text = tip.body,
                    color = PokrColors.TextMuted,
                    fontFamily = PokrFonts.Body,
                    fontSize = 14.sp,
                    lineHeight = 20.sp,
                )
            }
        }
    }
}

@Composable
internal fun QuizLesson(
    index: Int,
    answers: List<QuizAnswerRecord>,
    onOpen: () -> Unit,
    onAnswer: (qid: String, choice: QuizChoice, correct: Boolean) -> Unit,
    onBack: () -> Unit,
    onNext: () -> Unit,
) {
    LaunchedEffect(index) { onOpen() }
    val question = Quiz[index - 1]
    val saved = answers.find { it.qid == question.id }
    var picked by remember(question.id) { mutableStateOf(quizChoiceOf(saved?.choice.orEmpty())) }
    if (picked == null && saved != null) {
        picked = quizChoiceOf(saved.choice)
    }
    val locked = picked != null
    val correctCount = answers.count { it.correct }
    LearnFrame(
        title = "Which hand wins?",
        subtitle = "10 questions. Pick the winner at showdown. The answer comes from the hand evaluator.",
        onBack = onBack,
        backLabel = if (index == 1) "Learn hub" else "Back",
    ) {
        Text(
            text = "Question $index of ${Quiz.size}",
            color = PokrColors.TextMuted,
            fontFamily = PokrFonts.Body,
            fontWeight = FontWeight.SemiBold,
            fontSize = 12.sp,
        )
        Text(
            text = if (answers.isEmpty()) "Not scored yet" else "Score $correctCount / ${answers.size}",
            color = PokrColors.TextMuted,
            fontFamily = PokrFonts.Body,
            fontSize = 13.sp,
        )
        Text(
            text = question.topic,
            color = PokrColors.TextPrimary,
            fontFamily = PokrFonts.Display,
            fontWeight = FontWeight.Bold,
            fontSize = 20.sp,
        )
        Text("You", color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 12.sp)
        CardRow(question.you)
        Text("Opponent", color = PokrColors.TextMuted, fontFamily = PokrFonts.Body, fontSize = 12.sp)
        CardRow(question.opponent)
        LessonPanel(color = PokrColors.FeltGreen) {
            CardRow(question.board)
        }
        QuizOptions.forEach { (choice, label) ->
            val isPick = picked == choice
            val isAnswer = locked && choice == question.answer
            val isWrong = locked && isPick && choice != question.answer
            val fill = when {
                isAnswer -> PokrColors.Positive.copy(alpha = 0.16f)
                isWrong -> PokrColors.Danger.copy(alpha = 0.16f)
                else -> PokrColors.BgPanel
            }
            val border = when {
                isAnswer -> PokrColors.Positive
                isWrong -> PokrColors.Danger
                else -> PokrColors.Line
            }
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(PokrRadius.Sm))
                    .background(fill)
                    .border(2.dp, border, RoundedCornerShape(PokrRadius.Sm))
                    .clickable(enabled = !locked) {
                        picked = choice
                        onAnswer(question.id, choice, choice == question.answer)
                    }
                    .padding(14.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = label,
                    color = PokrColors.TextPrimary,
                    fontFamily = PokrFonts.Body,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 16.sp,
                )
                val mark = when {
                    isAnswer -> "Correct"
                    isWrong -> "Your pick"
                    else -> ""
                }
                if (mark.isNotEmpty()) {
                    Text(
                        text = mark,
                        color = if (isAnswer) PokrColors.Positive else PokrColors.Danger,
                        fontFamily = PokrFonts.Body,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 13.sp,
                    )
                }
            }
        }
        if (!locked) {
            Text(
                text = "Pick one answer. It locks in right away.",
                color = PokrColors.TextMuted,
                fontFamily = PokrFonts.Body,
                fontSize = 14.sp,
            )
        } else {
            val right = picked == question.answer
            LessonPanel(
                color = if (right) PokrColors.Positive.copy(alpha = 0.12f) else PokrColors.Danger.copy(alpha = 0.12f),
            ) {
                Text(
                    text = if (right) "Correct" else "Wrong",
                    color = if (right) PokrColors.Positive else PokrColors.Danger,
                    fontFamily = PokrFonts.Display,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                )
                Text(
                    text = if (right) question.correctTitle else question.wrongTitle,
                    color = PokrColors.TextPrimary,
                    fontFamily = PokrFonts.Body,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 14.sp,
                )
                Text(
                    text = "Right answer: ${rightAnswerLabel(question.answer)}",
                    color = PokrColors.TextPrimary,
                    fontFamily = PokrFonts.Body,
                    fontSize = 14.sp,
                )
                Text(
                    text = "You play ${question.youCategory}. Opponent plays ${question.opponentCategory}.",
                    color = PokrColors.TextMuted,
                    fontFamily = PokrFonts.Body,
                    fontSize = 14.sp,
                )
                Text(
                    text = question.detail,
                    color = PokrColors.TextMuted,
                    fontFamily = PokrFonts.Body,
                    fontSize = 14.sp,
                )
            }
            PokrPrimaryButton(
                text = if (index == Quiz.size) "See results" else "Next question",
                onClick = onNext,
            )
        }
    }
}

@Composable
internal fun QuizResultsLesson(
    progress: LearnSnapshot,
    onBack: () -> Unit,
    onRetry: () -> Unit,
    onPractice: () -> Unit,
) {
    val score = progress.quizAnswers.count { it.correct }
    val total = Quiz.size
    val finished = progress.quizFinished && progress.quizAnswers.isNotEmpty()
    LearnFrame(
        title = "Quiz results",
        subtitle = "Which hand wins? 10 questions. This score stays on this device.",
        onBack = onBack,
        backLabel = "Learn hub",
    ) {
        if (!finished) {
            LessonPanel {
                Text(
                    text = "No finished quiz yet",
                    color = PokrColors.TextPrimary,
                    fontFamily = PokrFonts.Display,
                    fontWeight = FontWeight.Bold,
                    fontSize = 22.sp,
                )
                Text(
                    text = "Answer the 10 questions to see a score.",
                    color = PokrColors.TextMuted,
                    fontFamily = PokrFonts.Body,
                    fontSize = 14.sp,
                )
                PokrPrimaryButton(text = "Start the quiz", onClick = onRetry)
            }
        } else {
            if (score >= 8) {
                Text(
                    text = "✦ ✦ ✦",
                    color = PokrColors.BrassDim,
                    fontFamily = PokrFonts.Display,
                    fontWeight = FontWeight.Bold,
                    fontSize = 28.sp,
                )
                Text(
                    text = "Nice work",
                    color = PokrColors.BrassDim,
                    fontFamily = PokrFonts.Display,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                )
            }
            Text(
                text = "$score/$total",
                color = PokrColors.TextPrimary,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.Bold,
                fontSize = 36.sp,
            )
            Text(
                text = when {
                    score >= 8 -> "Strong reads"
                    score >= 5 -> "Solid start"
                    else -> "Worth another pass"
                },
                color = PokrColors.TextPrimary,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.Bold,
                fontSize = 22.sp,
            )
            Text(
                text = "You picked $score of $total winners. This score is not saved to your account.",
                color = PokrColors.TextMuted,
                fontFamily = PokrFonts.Body,
                fontSize = 14.sp,
            )
            if (progress.quizFinished) {
                Text(
                    text = "Practice hand unlocked",
                    color = PokrColors.AccentInk,
                    fontFamily = PokrFonts.Body,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 13.sp,
                    modifier = Modifier
                        .clip(RoundedCornerShape(PokrRadius.Xl))
                        .background(PokrColors.Brass.copy(alpha = 0.35f))
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                )
            }
            PokrGhostButton(text = "Retry quiz", onClick = onRetry)
            PokrPrimaryButton(text = "Start practice hand", onClick = onPractice)
            LessonPanel {
                Text(
                    text = "Your answers",
                    color = PokrColors.TextPrimary,
                    fontFamily = PokrFonts.Display,
                    fontWeight = FontWeight.Bold,
                    fontSize = 18.sp,
                )
                Quiz.forEachIndexed { i, question ->
                    val row = progress.quizAnswers.find { it.qid == question.id }
                    val ok = row?.correct == true
                    Text(
                        text = "Q${i + 1} · ${question.topic} · ${if (row == null) "Skipped" else if (ok) "Correct" else "Review"}",
                        color = if (row == null) PokrColors.TextMuted else if (ok) PokrColors.Positive else PokrColors.Danger,
                        fontFamily = PokrFonts.Body,
                        fontSize = 14.sp,
                    )
                }
            }
        }
    }
}

@Composable
internal fun PracticeLesson(
    step: Int,
    onOpen: () -> Unit,
    onBack: () -> Unit,
    onPlay: () -> Unit,
) {
    LaunchedEffect(step) { onOpen() }
    val script = PracticeSteps[step - 1]
    LearnFrame(
        title = "Guided practice",
        subtitle = "A scripted hand. Only the coached button works. Practice chips are not your balance.",
        onBack = onBack,
        backLabel = "Exit practice",
    ) {
        Text(
            text = "Practice · play chips · 3 seats",
            color = PokrColors.Cream,
            fontFamily = PokrFonts.Body,
            fontWeight = FontWeight.SemiBold,
            fontSize = 12.sp,
            modifier = Modifier
                .clip(RoundedCornerShape(PokrRadius.Xl))
                .background(PokrColors.BgChrome)
                .padding(horizontal = 12.dp, vertical = 6.dp),
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PracticeStreets.forEachIndexed { i, name ->
                val n = i + 1
                val current = n == step
                val done = n < step
                Text(
                    text = "$n $name",
                    color = if (current || done) PokrColors.AccentInk else PokrColors.TextMuted,
                    fontFamily = PokrFonts.Body,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 12.sp,
                    modifier = Modifier
                        .clip(RoundedCornerShape(PokrRadius.Xl))
                        .background(if (current || done) PokrColors.Brass else PokrColors.BgRaised)
                        .padding(horizontal = 8.dp, vertical = 4.dp),
                )
            }
        }
        LessonPanel(color = PokrColors.FeltGreen) {
            Text(
                text = script.context,
                color = PokrColors.Cream,
                fontFamily = PokrFonts.Body,
                fontSize = 14.sp,
            )
            Text("Pot ${script.pot}", color = PokrColors.BrassLight, fontFamily = PokrFonts.Body, fontSize = 13.sp)
            CardRow(script.hero)
            if (script.board.isNotEmpty()) CardRow(script.board)
        }
        LessonPanel {
            Text(
                text = script.coach,
                color = PokrColors.TextPrimary,
                fontFamily = PokrFonts.Body,
                fontSize = 14.sp,
            )
        }
        script.actions.forEach { action ->
            if (action.highlighted) {
                PokrPrimaryButton(
                    text = action.label,
                    onClick = onPlay,
                    modifier = Modifier.fillMaxWidth(),
                )
            } else {
                PokrGhostButton(
                    text = action.label,
                    onClick = {},
                    enabled = false,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

@Composable
internal fun PracticeDoneLesson(
    onDone: () -> Unit,
) {
    LearnFrame(
        title = "Practice",
        subtitle = "The coached line is finished on this device.",
        onBack = onDone,
        backLabel = "Learn hub",
    ) {
        CardRow(listOf("Ah", "Jh"))
        Text(
            text = "Practice hand complete",
            color = PokrColors.TextMuted,
            fontFamily = PokrFonts.Body,
            fontWeight = FontWeight.SemiBold,
            fontSize = 12.sp,
        )
        Text(
            text = "You followed the coached line",
            color = PokrColors.TextPrimary,
            fontFamily = PokrFonts.Display,
            fontWeight = FontWeight.Bold,
            fontSize = 24.sp,
        )
        Text(
            text = "Raise with A-J suited, bet top pair for value, then call the scare card. The river is not dealt. These chips are practice chips and do not change the wallet.",
            color = PokrColors.TextMuted,
            fontFamily = PokrFonts.Body,
            fontSize = 14.sp,
            lineHeight = 20.sp,
        )
        listOf("Raised a strong hand", "Bet for value", "Didn't over-fold").forEach { skill ->
            Text(
                text = skill,
                color = PokrColors.Positive,
                fontFamily = PokrFonts.Body,
                fontWeight = FontWeight.SemiBold,
                fontSize = 13.sp,
            )
        }
        Text(
            text = "A Rookie badge is not awarded. Your profile does not change.",
            color = PokrColors.TextMuted,
            fontFamily = PokrFonts.Body,
            fontSize = 14.sp,
        )
        PokrGhostButton(text = "Back to learn", onClick = onDone)
    }
}
