package com.pokr.android.feature.learn

/** Port of apps/web/lib/learn/catalog.ts, quiz.ts, and rankings.ts. */

enum class ModuleId { Rank, Flow, Bet, Tips, Quiz, Practice }

data class LearnModule(
    val id: ModuleId,
    val title: String,
    val description: String,
    val minutes: Int,
)

val LearnModules = listOf(
    LearnModule(ModuleId.Rank, "Hand rankings", "Best hand to worst", 2),
    LearnModule(ModuleId.Flow, "How a hand plays out", "Blinds to showdown in 7 steps", 2),
    LearnModule(ModuleId.Bet, "Betting actions", "Check, call, raise, fold, all-in", 2),
    LearnModule(ModuleId.Tips, "Beginner tips", "8 habits that save chips", 1),
    LearnModule(ModuleId.Quiz, "Which hand wins?", "10 quick questions", 1),
    LearnModule(ModuleId.Practice, "Guided practice hand", "One coached hand vs bots", 2),
)

fun moduleKey(id: ModuleId): String = when (id) {
    ModuleId.Rank -> "rank"
    ModuleId.Flow -> "flow"
    ModuleId.Bet -> "bet"
    ModuleId.Tips -> "tips"
    ModuleId.Quiz -> "quiz"
    ModuleId.Practice -> "practice"
}

fun moduleIdOf(key: String): ModuleId? = when (key) {
    "rank" -> ModuleId.Rank
    "flow" -> ModuleId.Flow
    "bet" -> ModuleId.Bet
    "tips" -> ModuleId.Tips
    "quiz" -> ModuleId.Quiz
    "practice" -> ModuleId.Practice
    else -> null
}

data class HandStep(
    val n: Int,
    val name: String,
    val title: String,
    val body: String,
    val note: String,
    val board: List<String>,
    val pot: Int,
    val blinds: Boolean = false,
    val holeDown: Boolean = false,
    val tag: String? = null,
    val hero: List<String>? = null,
    val villain: List<String>? = null,
)

val HandSteps = listOf(
    HandStep(
        n = 1,
        name = "Blinds",
        title = "Blinds",
        body = "Before any cards, the two players left of the dealer post forced bets: the small blind (5) and the big blind (10). This seeds the pot.",
        note = "The dealer button moves one seat left every hand, so everyone takes a turn posting blinds.",
        board = emptyList(),
        pot = 15,
        blinds = true,
    ),
    HandStep(
        n = 2,
        name = "Dealing",
        title = "Dealing",
        body = "Everyone gets two private cards, face down. Those are your hole cards. Only you can see them.",
        note = "In this lesson the hole cards stay face down until showdown.",
        board = emptyList(),
        pot = 15,
        holeDown = true,
    ),
    HandStep(
        n = 3,
        name = "Preflop",
        title = "Preflop",
        body = "First betting round. Action starts left of the big blind. You can fold, call 10, or raise.",
        note = "The example pot is 45 after a raise and a call. It is a picture, not a live pot.",
        board = emptyList(),
        pot = 45,
        tag = "Call 10",
    ),
    HandStep(
        n = 4,
        name = "Flop",
        title = "Flop",
        body = "Three shared cards are dealt face up. Everyone can use them. Another betting round starts left of the dealer.",
        note = "You may use either, both, or neither of your hole cards with the board.",
        board = listOf("Ac", "7d", "2s"),
        pot = 60,
    ),
    HandStep(
        n = 5,
        name = "Turn",
        title = "Turn",
        body = "A fourth shared card. Another betting round. Bets often get bigger here.",
        note = "The king is a new high card. It can change who is ahead.",
        board = listOf("Ac", "7d", "2s", "Ks"),
        pot = 120,
    ),
    HandStep(
        n = 6,
        name = "River",
        title = "River",
        body = "The fifth and last shared card. This is the final betting round.",
        note = "After this round, anyone still in the hand shows their cards.",
        board = listOf("Ac", "7d", "2s", "Ks", "9h"),
        pot = 200,
    ),
    HandStep(
        n = 7,
        name = "Showdown",
        title = "Showdown",
        body = "Players left in the hand show their cards. The best five-card hand, from your two cards plus the five on the board, wins the pot.",
        note = "",
        board = listOf("Ac", "7d", "2s", "Ks", "9h"),
        pot = 200,
        hero = listOf("Ah", "Kd"),
        villain = listOf("9c", "2c"),
    ),
)

/** Same sentence evaluateBest produces for the showdown example. */
const val ShowdownLine =
    "You make Two Pair. The other hand is Two Pair. Two Pair wins."

enum class ActionKey { Check, Call, Raise, Fold, AllIn }

data class BettingAction(
    val key: ActionKey,
    val title: String,
    val body: String,
    val example: String,
    val tag: String,
    val tone: String,
    val board: List<String>,
)

val BettingActions = listOf(
    BettingAction(
        ActionKey.Check,
        "Check",
        "Pass the action without betting. Only when nobody has bet yet this round.",
        "No bet to you",
        "You: Check",
        "gold",
        listOf("Ac", "7d", "2s"),
    ),
    BettingAction(
        ActionKey.Call,
        "Call",
        "Match the current bet to stay in the hand.",
        "Bet is 20, so you put in 20",
        "You: Call 20",
        "gold",
        listOf("Ac", "7d", "2s"),
    ),
    BettingAction(
        ActionKey.Raise,
        "Raise",
        "Increase the bet. In No-Limit, the minimum raise is the size of the last bet or raise. There is no maximum.",
        "Bet 20, so you make it 60",
        "You: Raise to 60",
        "gold",
        listOf("Ac", "7d", "2s"),
    ),
    BettingAction(
        ActionKey.Fold,
        "Fold",
        "Give up your cards and anything you have put in the pot. You are out until the next hand.",
        "Cards go face down",
        "You: Fold",
        "dark",
        listOf("Ac", "7d", "2s"),
    ),
    BettingAction(
        ActionKey.AllIn,
        "All-in",
        "Bet every chip you have in front of you. You can still win the part of the pot you matched.",
        "You push what is in front of you",
        "You: All-in",
        "danger",
        listOf("Ac", "7d", "2s"),
    ),
)

fun actionKeyName(key: ActionKey): String = when (key) {
    ActionKey.Check -> "check"
    ActionKey.Call -> "call"
    ActionKey.Raise -> "raise"
    ActionKey.Fold -> "fold"
    ActionKey.AllIn -> "allin"
}

fun actionKeyOf(raw: String): ActionKey? = when (raw) {
    "check" -> ActionKey.Check
    "call" -> ActionKey.Call
    "raise" -> ActionKey.Raise
    "fold" -> ActionKey.Fold
    "allin" -> ActionKey.AllIn
    else -> null
}

/** Micro preset from the shared stake list: 2/5. */
const val MicroBlinds = "2/5"

data class Tip(val n: Int, val title: String, val body: String)

val Tips = listOf(
    Tip(1, "Play fewer hands", "Strong starting hands, big pairs, A-K, and A-Q, win more often. Folding most hands preflop is normal."),
    Tip(2, "Position matters", "Acting last, on the button, lets you see what others do first. Play more hands late and fewer early."),
    Tip(3, "Watch the board", "Always ask what the best hand possible is. Flush and straight draws change everything."),
    Tip(4, "Bet with a reason", "Bet to get called by worse hands, or to make better hands fold. Not just because it is your turn."),
    Tip(5, "Mind the pot size", "Size bets relative to the pot. Half to three-quarters of the pot is a good default."),
    Tip(6, "Fold when beaten", "A good fold saves more chips than a lucky call wins. It is fine to let a hand go."),
    Tip(7, "Take your time", "Use your timer. Rushed decisions are the most common beginner leak."),
    Tip(8, "Play-money first", "Practise with play chips and bots before bigger tables. Chips and Whuffies have no cash value."),
)

data class PracticeAction(val label: String, val highlighted: Boolean, val danger: Boolean = false)

data class PracticeStep(
    val n: Int,
    val street: String,
    val context: String,
    val coach: String,
    val board: List<String>,
    val pot: Int,
    val hero: List<String>,
    val actions: List<PracticeAction>,
)

val PracticeSteps = listOf(
    PracticeStep(
        n = 1,
        street = "Preflop",
        context = "You have A♥ J♥ on the button. Two players called the big blind of 10.",
        coach = "A-J suited is a strong hand in late position. Raise to 30.",
        board = emptyList(),
        pot = 35,
        hero = listOf("Ah", "Jh"),
        actions = listOf(
            PracticeAction("Fold", highlighted = false, danger = true),
            PracticeAction("Call 10", highlighted = false),
            PracticeAction("Raise to 30", highlighted = true),
        ),
    ),
    PracticeStep(
        n = 2,
        street = "Flop",
        context = "Flop A♣ 7♦ 2♠. One player called your raise and checks to you.",
        coach = "You hit top pair with a good kicker. Bet 40, about half the pot.",
        board = listOf("Ac", "7d", "2s"),
        pot = 70,
        hero = listOf("Ah", "Jh"),
        actions = listOf(
            PracticeAction("Check", highlighted = false),
            PracticeAction("Bet 40", highlighted = true),
            PracticeAction("All-in", highlighted = false),
        ),
    ),
    PracticeStep(
        n = 3,
        street = "Turn",
        context = "Turn K♠. Your opponent bets 60 into a pot of 150.",
        coach = "A king is a scare card, but you likely still have the best hand. Call 60.",
        board = listOf("Ac", "7d", "2s", "Ks"),
        pot = 150,
        hero = listOf("Ah", "Jh"),
        actions = listOf(
            PracticeAction("Fold", highlighted = false, danger = true),
            PracticeAction("Call 60", highlighted = true),
            PracticeAction("Raise", highlighted = false),
        ),
    ),
)

val PracticeStreets = listOf("Preflop", "Flop", "Turn", "Done")

data class RankingRow(
    val place: Int,
    val name: String,
    val cards: List<String>,
    val blurb: String,
    val approx: String,
)

/** Best category first, in the engine's numeric order. A royal flush is the ace-high straight flush. */
val HandRankings = listOf(
    RankingRow(
        1,
        "Straight Flush",
        listOf("As", "Ks", "Qs", "Js", "Ts"),
        "Five in a row, all one suit. Ace-high is a royal flush, the best straight flush.",
        "0.03%",
    ),
    RankingRow(
        2,
        "Four of a Kind",
        listOf("Qc", "Qd", "Qh", "Qs", "7d"),
        "Four cards of the same rank.",
        "0.17%",
    ),
    RankingRow(
        3,
        "Full House",
        listOf("Ks", "Kh", "Kd", "4c", "4s"),
        "Three of a kind plus a pair.",
        "2.6%",
    ),
    RankingRow(
        4,
        "Flush",
        listOf("Ad", "Jd", "8d", "6d", "2d"),
        "Any five of one suit, not in a row.",
        "3.0%",
    ),
    RankingRow(
        5,
        "Straight",
        listOf("Tc", "9d", "8s", "7h", "6c"),
        "Five in a row, mixed suits. An ace can be high or low.",
        "4.6%",
    ),
    RankingRow(
        6,
        "Three of a Kind",
        listOf("7s", "7h", "7d", "Kc", "2s"),
        "Three cards of the same rank.",
        "4.8%",
    ),
    RankingRow(
        7,
        "Two Pair",
        listOf("Jh", "Jc", "5s", "5d", "Ac"),
        "Two different pairs.",
        "23.5%",
    ),
    RankingRow(
        8,
        "One Pair",
        listOf("As", "Ad", "9c", "6h", "3s"),
        "Two cards of the same rank.",
        "43.8%",
    ),
    RankingRow(
        9,
        "High Card",
        listOf("Ac", "Qd", "8s", "5h", "3c"),
        "Nothing else. Your highest card plays.",
        "17.4%",
    ),
)

val KickerBoard = listOf("As", "7d", "2c", "9h", "4s")
val KickerKing = listOf("Ad", "Kc")
val KickerQueen = listOf("Ah", "Qd")

enum class QuizChoice { You, Opponent, Split }

data class QuizQuestion(
    val id: String,
    val topic: String,
    val board: List<String>,
    val you: List<String>,
    val opponent: List<String>,
    val answer: QuizChoice,
    val youCategory: String,
    val opponentCategory: String,
    val correctTitle: String,
    val wrongTitle: String,
    val detail: String,
)

/**
 * Ten showdown questions. Winners match evaluateBest in quiz.ts:
 * flush over straight, king kicker, kings-and-nines, the wheel, full house over flush,
 * board straight split, set over two pair, higher flush, board straight split, quads kicker.
 */
val Quiz = listOf(
    QuizQuestion(
        id = "q1",
        topic = "Flush vs straight",
        board = listOf("9h", "8d", "7c", "2h", "4h"),
        you = listOf("Ah", "Kh"),
        opponent = listOf("Td", "6s"),
        answer = QuizChoice.You,
        youCategory = "Flush",
        opponentCategory = "Straight",
        correctTitle = "Nice. You win with Flush.",
        wrongTitle = "Not quite. You win with Flush.",
        detail = "A flush beats a straight.",
    ),
    QuizQuestion(
        id = "q2",
        topic = "Pair of aces, kicker",
        board = listOf("Ah", "9c", "4d", "2s", "7h"),
        you = listOf("Ad", "Qc"),
        opponent = listOf("As", "Kd"),
        answer = QuizChoice.Opponent,
        youCategory = "One Pair",
        opponentCategory = "One Pair",
        correctTitle = "Nice. The opponent wins with One Pair.",
        wrongTitle = "Not quite. The opponent wins with One Pair.",
        detail = "Both hands are a pair of aces. The king kicker beats the queen.",
    ),
    QuizQuestion(
        id = "q3",
        topic = "Two pair on a paired board",
        board = listOf("Ks", "9d", "9c", "4h", "2s"),
        you = listOf("As", "Kd"),
        opponent = listOf("Qh", "Qc"),
        answer = QuizChoice.You,
        youCategory = "Two Pair",
        opponentCategory = "Two Pair",
        correctTitle = "Nice. You win with Two Pair.",
        wrongTitle = "Not quite. You win with Two Pair.",
        detail = "The board pairs nines for everyone. Kings and nines beat queens and nines.",
    ),
    QuizQuestion(
        id = "q4",
        topic = "Wheel straight A-2-3-4-5",
        board = listOf("Ah", "2d", "3c", "4s", "9h"),
        you = listOf("5c", "Kd"),
        opponent = listOf("Kh", "Qh"),
        answer = QuizChoice.You,
        youCategory = "Straight",
        opponentCategory = "High Card",
        correctTitle = "Nice. You win with Straight.",
        wrongTitle = "Not quite. You win with Straight.",
        detail = "A-2-3-4-5 is a straight. The ace plays low. The other hand has no straight.",
    ),
    QuizQuestion(
        id = "q5",
        topic = "Full house vs flush",
        board = listOf("Kd", "9d", "4d", "2s", "2c"),
        you = listOf("Ks", "Kh"),
        opponent = listOf("Ad", "Qd"),
        answer = QuizChoice.You,
        youCategory = "Full House",
        opponentCategory = "Flush",
        correctTitle = "Nice. You win with Full House.",
        wrongTitle = "Not quite. You win with Full House.",
        detail = "A full house beats a flush.",
    ),
    QuizQuestion(
        id = "q6",
        topic = "Board plays, split pot",
        board = listOf("As", "Kd", "Qh", "Jc", "Tc"),
        you = listOf("2c", "3d"),
        opponent = listOf("4h", "5s"),
        answer = QuizChoice.Split,
        youCategory = "Straight",
        opponentCategory = "Straight",
        correctTitle = "Nice. The pot is split. Both play Straight.",
        wrongTitle = "Not quite. The pot is split. Both play Straight.",
        detail = "The board is a straight, ace through ten. Neither pair of hole cards plays.",
    ),
    QuizQuestion(
        id = "q7",
        topic = "Set vs two pair",
        board = listOf("Ks", "9d", "4c", "2h", "7s"),
        you = listOf("9h", "9c"),
        opponent = listOf("Kh", "4d"),
        answer = QuizChoice.You,
        youCategory = "Three of a Kind",
        opponentCategory = "Two Pair",
        correctTitle = "Nice. You win with Three of a Kind.",
        wrongTitle = "Not quite. You win with Three of a Kind.",
        detail = "Three of a kind beats two pair.",
    ),
    QuizQuestion(
        id = "q8",
        topic = "Higher flush",
        board = listOf("Ah", "9h", "4h", "2c", "7d"),
        you = listOf("Kh", "Qh"),
        opponent = listOf("Jh", "Th"),
        answer = QuizChoice.You,
        youCategory = "Flush",
        opponentCategory = "Flush",
        correctTitle = "Nice. You win with Flush.",
        wrongTitle = "Not quite. You win with Flush.",
        detail = "Both hands are flushes. King-queen outranks jack-ten.",
    ),
    QuizQuestion(
        id = "q9",
        topic = "Straight on the board",
        board = listOf("9s", "8d", "7c", "6h", "5s"),
        you = listOf("Ah", "Ad"),
        opponent = listOf("2c", "3d"),
        answer = QuizChoice.Split,
        youCategory = "Straight",
        opponentCategory = "Straight",
        correctTitle = "Nice. The pot is split. Both play Straight.",
        wrongTitle = "Not quite. The pot is split. Both play Straight.",
        detail = "The board is a straight, nine through five. A pair of aces does not play.",
    ),
    QuizQuestion(
        id = "q10",
        topic = "Quads kicker",
        board = listOf("Qh", "Qd", "Qc", "Qs", "7c"),
        you = listOf("Ah", "2d"),
        opponent = listOf("Kh", "3s"),
        answer = QuizChoice.You,
        youCategory = "Four of a Kind",
        opponentCategory = "Four of a Kind",
        correctTitle = "Nice. You win with Four of a Kind.",
        wrongTitle = "Not quite. You win with Four of a Kind.",
        detail = "Both hands are four queens. The ace kicker beats the king.",
    ),
)

val QuizOptions = listOf(
    QuizChoice.You to "You",
    QuizChoice.Opponent to "Opponent",
    QuizChoice.Split to "Split pot",
)

fun quizChoiceName(choice: QuizChoice): String = when (choice) {
    QuizChoice.You -> "you"
    QuizChoice.Opponent -> "opponent"
    QuizChoice.Split -> "split"
}

fun quizChoiceOf(raw: String): QuizChoice? = when (raw) {
    "you" -> QuizChoice.You
    "opponent" -> QuizChoice.Opponent
    "split" -> QuizChoice.Split
    else -> null
}

fun rightAnswerLabel(choice: QuizChoice): String = when (choice) {
    QuizChoice.You -> "You"
    QuizChoice.Opponent -> "Opponent"
    QuizChoice.Split -> "Split pot"
}
