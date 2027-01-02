package com.pokr.android.core.designsystem

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

/** App chrome look. Independent of table felt color. */
enum class PokrUiTheme {
    Classic,
    Arcade,
    Glass,
    ;

    fun toApi(): String = when (this) {
        Arcade -> "v2"
        Glass -> "v3"
        Classic -> "v1"
    }

    companion object {
        fun fromApi(value: String?): PokrUiTheme = when (value) {
            "v2" -> Arcade
            "v3" -> Glass
            else -> Classic
        }
    }
}

/**
 * Surface tokens that follow Classic vs Arcade vs Glass.
 * Status / brass / card faces stay on [PokrColors] as invariants.
 */
@Immutable
data class PokrPalette(
    val ink: Color,
    val inkPanel: Color,
    val inkRaised: Color,
    val inkOverlay: Color,
    val inkStrong: Color,
    val inkStrongMuted: Color,
    val mushroom: Color,
    val sidebar: Color,
    val lobbyPanel: Color,
    /** Nested cards inside lobby panels (stake tiles, option cards). */
    val lobbyCard: Color,
    val feltGreen: Color,
    val feltGreenDark: Color,
    val feltMid: Color,
    val feltEdge: Color,
    val feltRim: Color,
    val feltRimEdge: Color,
    val cream: Color,
    val creamMuted: Color,
    val stackRed: Color,
    /** Text/icons on purple sidebar chrome. */
    val onChrome: Color,
    /** Semantic page ground — mirrors web `--bg-page`. */
    val bgPage: Color = mushroom,
    /** Semantic body text — mirrors web `--text-primary` (page / lobby default). */
    val textPrimary: Color = inkStrong,
    /** Semantic muted text — mirrors web `--text-muted`. */
    val textMuted: Color = inkStrongMuted,
    /** Semantic chrome fill — mirrors web `--bg-chrome`. */
    val bgChrome: Color = sidebar,
) {
    companion object {
        /** Shared aubergine chrome. The same in Classic, Arcade, and Glass. */
        val Chrome = Color(0xFF1E0536)
        val ChromeTop = Color(0xFF22063D)
        val ChromeBottom = Color(0xFF170329)
        val Gold = Color(0xFFE8C15A)
        val GoldLight = Color(0xFFF3D98F)
        val GoldDim = Color(0xFF8A6510)
        val Ink = Color(0xFF1E0536)

        private val felt = arrayOf(
            Color(0xFF1D0432),
            Color(0xFF120220),
            Color(0xFF341252),
            Color(0xFF0A0414),
            Color(0xFF120220),
            Color(0xFFA88CA2),
        )

        val Classic = PokrPalette(
            ink = Color(0xFF0E0618),
            inkPanel = Color(0xFF1E0536),
            inkRaised = Color(0xFF2E1048),
            inkOverlay = Color(0xFF08030E),
            inkStrong = Ink,
            inkStrongMuted = Color(0xFF4E3D5A),
            mushroom = Color(0xFFE8DAD8),
            sidebar = Chrome,
            lobbyPanel = Color(0xFFFBF7F4),
            lobbyCard = Color(0xFFF2E9E7),
            feltGreen = felt[0],
            feltGreenDark = felt[1],
            feltMid = felt[2],
            feltEdge = felt[3],
            feltRim = felt[4],
            feltRimEdge = felt[5],
            cream = Color(0xFFF6F0E8),
            creamMuted = Color(0xFFD6CCE8),
            stackRed = Chrome,
            onChrome = Color.White,
            bgPage = Color(0xFFE8DAD8),
            textPrimary = Ink,
            textMuted = Color(0xFF4E3D5A),
            bgChrome = Chrome,
        )

        /** Sunflower ground. Chrome stays aubergine. */
        val Arcade = PokrPalette(
            ink = Color(0xFF0E0618),
            inkPanel = Color(0xFF1E0536),
            inkRaised = Color(0xFF2E1048),
            inkOverlay = Color(0xFF08030E),
            inkStrong = Ink,
            inkStrongMuted = Color(0xFF3D2A45),
            mushroom = Color(0xFFFFD23F),
            sidebar = Chrome,
            lobbyPanel = Color(0xFFFFF59D),
            lobbyCard = Color(0xFFFFF59D),
            feltGreen = felt[0],
            feltGreenDark = felt[1],
            feltMid = felt[2],
            feltEdge = felt[3],
            feltRim = felt[4],
            feltRimEdge = felt[5],
            cream = Color.White,
            creamMuted = Color(0xFF3D2A45),
            stackRed = Chrome,
            onChrome = Color.White,
            bgPage = Color(0xFFFFD23F),
            textPrimary = Ink,
            textMuted = Color(0xFF3D2A45),
            bgChrome = Chrome,
        )

        /** Dusk ground and light frost cards. Chrome stays aubergine. */
        val Glass = PokrPalette(
            ink = Color(0xFF0A0616),
            inkPanel = Color(0xFF1C1238),
            inkRaised = Color(0xFF3A1E5A),
            inkOverlay = Color(0xFF060410),
            inkStrong = Ink,
            inkStrongMuted = Color(0xFF4E3D5A),
            mushroom = Color(0xFF2B0B4A),
            sidebar = Chrome,
            lobbyPanel = Color(0xFFF4F0FA),
            lobbyCard = Color(0xFFE7DDF5),
            feltGreen = felt[0],
            feltGreenDark = felt[1],
            feltMid = felt[2],
            feltEdge = felt[3],
            feltRim = felt[4],
            feltRimEdge = felt[5],
            cream = Color.White,
            creamMuted = Color(0xFFD6CCE8),
            stackRed = Chrome,
            onChrome = Color.White,
            bgPage = Color(0xFF2B0B4A),
            textPrimary = Color.White,
            textMuted = Color(0xFFD6CCE8),
            bgChrome = Chrome,
        )
    }
}

val LocalPokrUiTheme = staticCompositionLocalOf { PokrUiTheme.Classic }
val LocalPokrPalette = staticCompositionLocalOf { PokrPalette.Classic }

/**
 * Canonical design tokens — POKR purple / mushroom (mirrors web globals.css).
 *
 * Surface getters read the active palette (set by [PokrTheme]) so Classic/Arcade/Glass
 * restyle existing screens. Not @Composable — DrawScope / Canvas cannot call
 * composable getters; [PokrTheme] keys the tree so reads stay in sync.
 * Status, brass, and card faces stay constant. See `docs/DESIGN_SYSTEM.md`.
 */
object PokrColors {
    @Volatile
    internal var active: PokrPalette = PokrPalette.Classic

    val Ink get() = active.ink
    val InkPanel get() = active.inkPanel
    val InkRaised get() = active.inkRaised
    val InkOverlay get() = active.inkOverlay
    val InkStrong get() = active.inkStrong
    val InkStrongMuted get() = active.inkStrongMuted
    val Mushroom get() = active.mushroom
    val Sidebar get() = active.sidebar
    val LobbyPanel get() = active.lobbyPanel
    val LobbyCard get() = active.lobbyCard
    val White = Color(0xFFFFFFFF)

    /** Semantic aliases — prefer these for new Compose screens. */
    val BgPage get() = active.bgPage
    val BgPanel get() = active.lobbyPanel
    val BgRaised get() = active.lobbyCard
    val BgOverlay get() = active.inkOverlay
    val BgChrome get() = active.bgChrome
    val TextPrimary get() = active.textPrimary
    val TextMuted get() = active.textMuted

    val FeltGreen get() = active.feltGreen
    val FeltGreenDark get() = active.feltGreenDark
    val FeltMid get() = active.feltMid
    val FeltEdge get() = active.feltEdge
    val FeltRim get() = active.feltRim
    val FeltRimEdge get() = active.feltRimEdge

    val Brass = PokrPalette.Gold
    val BrassLight = PokrPalette.GoldLight
    val BrassDim = PokrPalette.GoldDim
    val Notify = Color(0xFFD93A3A)
    val BrandSoft = Color(0xFFEFE6F6)
    val AccentInk = PokrPalette.Ink
    val Line = Color(0xFFE2D3D0)
    val LineStrong = Color(0xFF8F7D8A)

    val Cream get() = active.cream
    val CreamMuted get() = active.creamMuted
    val OnChrome get() = active.onChrome

    val Danger = Color(0xFFB8262B)
    val Positive = Color(0xFF2FA36B)
    val Patina = Color(0xFFBAA2C6)
    val PatinaDim = Color(0xFF583E70)

    val CardFace = Color(0xFFFAF7F0)
    val CardRed = Color(0xFFE53935)
    val CardInk = Color(0xFF1A1A1A)

    val StackRed get() = active.stackRed

    val Gold get() = Brass
    val GoldDim get() = BrassDim
    val Cyan get() = Patina
    val Neon get() = Positive
    val YouYellow get() = BrassLight

    val PrimaryGradient: Brush
        get() = Brush.verticalGradient(listOf(FeltMid, Sidebar))
}

/** Ludo seat colors (0 red, 1 green, 2 yellow, 3 blue). */
object LudoSeatColors {
    val Red = Color(0xFFC0392B)
    val Green = Color(0xFF2E8B57)
    val Yellow = Color(0xFFE0B43A)
    val Blue = Color(0xFF2F6FBF)

    fun of(seat: Int): Color = when (seat) {
        0 -> Red
        1 -> Green
        2 -> Yellow
        else -> Blue
    }

    fun label(seat: Int): String = when (seat) {
        0 -> "Red"
        1 -> "Green"
        2 -> "Yellow"
        else -> "Blue"
    }
}

/**
 * Chrome context: light lobby pages vs dark play HUD.
 * Matches web `.lobby-shell` vs default `.hud-*` / play chrome.
 */
enum class PokrChrome {
    Lobby,
    Play,
}

/**
 * Type roles. Body is Inter. Display is Outfit (variable, OFL).
 */
object PokrFonts {
    val Body: FontFamily = FontFamily(
        Font(R.font.inter_regular, FontWeight.Normal),
        Font(R.font.inter_semibold, FontWeight.SemiBold),
        Font(R.font.inter_bold, FontWeight.Bold),
    )
    val Display: FontFamily = FontFamily(
        outfit(FontWeight.Normal, 400),
        outfit(FontWeight.Medium, 500),
        outfit(FontWeight.SemiBold, 600),
        outfit(FontWeight.Bold, 700),
        outfit(FontWeight.ExtraBold, 800),
    )
    val Serif: FontFamily = Body

    @OptIn(ExperimentalTextApi::class)
    private fun outfit(weight: FontWeight, axis: Int) = Font(
        R.font.outfit,
        weight,
        variationSettings = FontVariation.Settings(FontVariation.weight(axis)),
    )
}

/** Corner radii. Buttons use [Button] (10dp). */
object PokrRadius {
    val Xs = 8.dp
    val Sm = 12.dp
    val Md = 16.dp
    val Lg = 20.dp
    val Xl = 28.dp
    val Button = 10.dp
}
