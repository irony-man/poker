package com.pokr.android.feature.lobby

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.mandatorySystemGestures
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pokr.android.core.designsystem.PokrChrome
import com.pokr.android.core.designsystem.PokrColors
import com.pokr.android.core.designsystem.PokrFonts
import com.pokr.android.core.designsystem.PokrPalette
import com.pokr.android.core.designsystem.PokrLabel
import com.pokr.android.core.designsystem.PokrPrimaryButton
import com.pokr.android.core.designsystem.PokrRadius
import com.pokr.android.core.designsystem.HudPanel
import com.pokr.android.core.designsystem.LocalPokrUiTheme
import com.pokr.android.core.designsystem.PlayerAvatar
import com.pokr.android.core.designsystem.PokrLogo
import com.pokr.android.core.designsystem.PokrUiTheme
import com.pokr.android.core.designsystem.arcadeOffsetShadow
import com.pokr.android.core.designsystem.pokrChoiceChipSurface
import com.pokr.android.core.designsystem.pokrChoiceForeground
import com.pokr.android.core.designsystem.R as DsR

enum class LobbyTab {
    Home,
    Play,
    Public,
    Contests,
    Friends,
    Games,
    Offline,
}

@Composable
fun LobbyTopBar(
    avatarId: Int,
    avatarUrl: String?,
    onAvatarClick: () -> Unit,
    onMoreClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .background(Brush.verticalGradient(listOf(PokrPalette.ChromeTop, PokrPalette.ChromeBottom)))
            .statusBarsPadding()
            .padding(horizontal = 16.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        PokrLogo(height = 28.dp)
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = "More",
                color = PokrColors.OnChrome,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.SemiBold,
                fontSize = 15.sp,
                modifier = Modifier
                    .clip(RoundedCornerShape(PokrRadius.Button))
                    .clickable(onClick = onMoreClick)
                    .padding(horizontal = 10.dp, vertical = 8.dp),
            )
            Box(
                modifier = Modifier
                    .clip(CircleShape)
                    .clickable(onClick = onAvatarClick)
                    .border(1.5.dp, PokrColors.OnChrome.copy(alpha = 0.45f), CircleShape)
                    .padding(2.dp),
            ) {
                PlayerAvatar(avatarId = avatarId, avatarUrl = avatarUrl, size = 36.dp)
            }
        }
    }
}

@Composable
fun LobbyBottomNav(
    selected: LobbyTab,
    onSelect: (LobbyTab) -> Unit,
    onProfile: () -> Unit,
    friendsBadge: Int = 0,
    avatarId: Int = 0,
    avatarUrl: String? = null,
    signedIn: Boolean = false,
    modifier: Modifier = Modifier,
) {
    val items = listOf(
        LobbyTab.Home to "Home",
        LobbyTab.Games to "Games",
        LobbyTab.Contests to "Contests",
        LobbyTab.Friends to "Friends",
    )
    val glass = LocalPokrUiTheme.current == PokrUiTheme.Glass
    val arcade = LocalPokrUiTheme.current == PokrUiTheme.Arcade
    val bar = if (glass) Color(0xCC1C1238) else Color.White
    val activeColor = if (glass) Color.White else PokrColors.AccentInk
    val idleColor = if (glass) Color(0xFFD6CCE8) else Color(0xFF6A5873)
    val navInset = maxOf(
        WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding(),
        WindowInsets.mandatorySystemGestures.asPaddingValues().calculateBottomPadding(),
        8.dp,
    )
    Row(
        modifier = modifier
            .fillMaxWidth()
            .background(bar)
            .border(
                width = if (arcade) 3.dp else 1.dp,
                color = if (arcade) PokrPalette.Ink else if (glass) Color.White.copy(alpha = 0.14f) else PokrColors.Line,
            )
            .padding(start = 4.dp, end = 4.dp, top = 6.dp, bottom = 6.dp + navInset),
        horizontalArrangement = Arrangement.SpaceEvenly,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        items.forEach { (tab, label) ->
            LobbyTabItem(
                label = label,
                active = selected == tab,
                activeColor = activeColor,
                idleColor = idleColor,
                glass = glass,
                badge = if (tab == LobbyTab.Friends) friendsBadge else 0,
                onClick = { onSelect(tab) },
                icon = { color, active -> LobbyNavIcon(tab = tab, active = active, color = color) },
            )
        }
        Column(
            modifier = Modifier
                .weight(1f)
                .clip(RoundedCornerShape(12.dp))
                .clickable(onClick = onProfile)
                .padding(vertical = 2.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            Box(
                modifier = Modifier
                    .clip(CircleShape)
                    .background(if (glass) Color.White.copy(alpha = 0.12f) else PokrColors.BrandSoft)
                    .padding(2.dp),
            ) {
                if (signedIn) {
                    PlayerAvatar(avatarId = avatarId, avatarUrl = avatarUrl, size = 26.dp)
                } else {
                    LobbyNavIcon(tab = LobbyTab.Friends, active = false, color = idleColor)
                }
            }
            Text(
                text = if (signedIn) "Profile" else "Sign in",
                color = idleColor,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.SemiBold,
                fontSize = 12.sp,
                maxLines = 1,
            )
        }
    }
}

@Composable
private fun RowScope.LobbyTabItem(
    label: String,
    active: Boolean,
    activeColor: Color,
    idleColor: Color,
    glass: Boolean,
    badge: Int,
    onClick: () -> Unit,
    icon: @Composable (Color, Boolean) -> Unit,
) {
    val color = if (active) activeColor else idleColor
    Column(
        modifier = Modifier
            .weight(1f)
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .padding(vertical = 2.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Box(
            modifier = Modifier
                .clip(CircleShape)
                .background(
                    if (active) {
                        if (glass) Color.White.copy(alpha = 0.16f) else PokrColors.BrandSoft
                    } else {
                        Color.Transparent
                    },
                )
                .padding(horizontal = 12.dp, vertical = 4.dp),
        ) {
            icon(color, active)
            if (badge > 0) {
                Text(
                    text = if (badge > 9) "9+" else badge.toString(),
                    color = Color.White,
                    fontFamily = PokrFonts.Display,
                    fontWeight = FontWeight.Bold,
                    fontSize = 10.sp,
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .clip(CircleShape)
                        .background(PokrColors.Notify)
                        .padding(horizontal = 4.dp, vertical = 1.dp),
                )
            }
        }
        Text(
            text = label,
            color = color,
            fontFamily = PokrFonts.Display,
            fontWeight = if (active) FontWeight.Bold else FontWeight.SemiBold,
            fontSize = 12.sp,
            maxLines = 1,
        )
    }
}

@Composable
private fun LobbyNavIcon(tab: LobbyTab, active: Boolean, color: Color) {
    Canvas(modifier = Modifier.size(22.dp)) {
        val stroke = Stroke(
            width = if (active) 3.2f else 3.5f,
            cap = StrokeCap.Round,
            join = StrokeJoin.Round,
        )
        val style = if (active) Fill else stroke
        when (tab) {
            LobbyTab.Home -> {
                val p = Path().apply {
                    moveTo(size.width * 0.15f, size.height * 0.45f)
                    lineTo(size.width * 0.5f, size.height * 0.16f)
                    lineTo(size.width * 0.85f, size.height * 0.45f)
                    lineTo(size.width * 0.85f, size.height * 0.84f)
                    quadraticTo(size.width * 0.85f, size.height * 0.9f, size.width * 0.78f, size.height * 0.9f)
                    lineTo(size.width * 0.58f, size.height * 0.9f)
                    lineTo(size.width * 0.58f, size.height * 0.64f)
                    lineTo(size.width * 0.42f, size.height * 0.64f)
                    lineTo(size.width * 0.42f, size.height * 0.9f)
                    lineTo(size.width * 0.22f, size.height * 0.9f)
                    quadraticTo(size.width * 0.15f, size.height * 0.9f, size.width * 0.15f, size.height * 0.84f)
                    close()
                }
                drawPath(p, color, style = if (active) Fill else stroke)
            }
            LobbyTab.Play -> {
                drawOval(
                    color = color,
                    topLeft = androidx.compose.ui.geometry.Offset(size.width * 0.12f, size.height * 0.32f),
                    size = androidx.compose.ui.geometry.Size(size.width * 0.76f, size.height * 0.5f),
                    style = style,
                )
                drawLine(
                    color = color,
                    start = androidx.compose.ui.geometry.Offset(size.width * 0.5f, size.height * 0.32f),
                    end = androidx.compose.ui.geometry.Offset(size.width * 0.5f, size.height * 0.18f),
                    strokeWidth = 3.2f,
                    cap = StrokeCap.Round,
                )
                drawCircle(
                    color = color,
                    radius = size.minDimension * 0.08f,
                    center = androidx.compose.ui.geometry.Offset(size.width * 0.5f, size.height * 0.14f),
                )
            }
            LobbyTab.Public -> {
                drawCircle(color, radius = size.minDimension * 0.38f, style = stroke)
                drawOval(
                    color = color,
                    topLeft = androidx.compose.ui.geometry.Offset(size.width * 0.32f, size.height * 0.12f),
                    size = androidx.compose.ui.geometry.Size(size.width * 0.36f, size.height * 0.76f),
                    style = stroke,
                )
                drawLine(
                    color = color,
                    start = androidx.compose.ui.geometry.Offset(size.width * 0.14f, size.height * 0.5f),
                    end = androidx.compose.ui.geometry.Offset(size.width * 0.86f, size.height * 0.5f),
                    strokeWidth = 3.2f,
                    cap = StrokeCap.Round,
                )
            }
            LobbyTab.Contests -> {
                val cup = Path().apply {
                    moveTo(size.width * 0.32f, size.height * 0.18f)
                    lineTo(size.width * 0.68f, size.height * 0.18f)
                    lineTo(size.width * 0.68f, size.height * 0.4f)
                    quadraticTo(size.width * 0.68f, size.height * 0.58f, size.width * 0.5f, size.height * 0.58f)
                    quadraticTo(size.width * 0.32f, size.height * 0.58f, size.width * 0.32f, size.height * 0.4f)
                    close()
                }
                drawPath(cup, color, style = style)
                drawLine(
                    color = color,
                    start = androidx.compose.ui.geometry.Offset(size.width * 0.5f, size.height * 0.58f),
                    end = androidx.compose.ui.geometry.Offset(size.width * 0.5f, size.height * 0.72f),
                    strokeWidth = 3.2f,
                    cap = StrokeCap.Round,
                )
                drawLine(
                    color = color,
                    start = androidx.compose.ui.geometry.Offset(size.width * 0.36f, size.height * 0.84f),
                    end = androidx.compose.ui.geometry.Offset(size.width * 0.64f, size.height * 0.84f),
                    strokeWidth = 3.2f,
                    cap = StrokeCap.Round,
                )
            }
            LobbyTab.Friends -> {
                drawCircle(
                    color = color,
                    radius = size.minDimension * 0.14f,
                    center = androidx.compose.ui.geometry.Offset(size.width * 0.38f, size.height * 0.32f),
                    style = style,
                )
                drawCircle(
                    color = color,
                    radius = size.minDimension * 0.11f,
                    center = androidx.compose.ui.geometry.Offset(size.width * 0.68f, size.height * 0.34f),
                    style = style,
                )
                val body = Path().apply {
                    moveTo(size.width * 0.16f, size.height * 0.82f)
                    quadraticTo(size.width * 0.16f, size.height * 0.58f, size.width * 0.38f, size.height * 0.54f)
                    lineTo(size.width * 0.5f, size.height * 0.54f)
                    quadraticTo(size.width * 0.68f, size.height * 0.58f, size.width * 0.7f, size.height * 0.82f)
                }
                drawPath(body, color, style = stroke)
            }
            LobbyTab.Games -> {
                drawRoundRect(
                    color = color,
                    topLeft = androidx.compose.ui.geometry.Offset(size.width * 0.18f, size.height * 0.18f),
                    size = androidx.compose.ui.geometry.Size(size.width * 0.64f, size.height * 0.64f),
                    cornerRadius = androidx.compose.ui.geometry.CornerRadius(5f, 5f),
                    style = style,
                )
                drawCircle(
                    color = color,
                    radius = size.minDimension * 0.06f,
                    center = androidx.compose.ui.geometry.Offset(size.width * 0.38f, size.height * 0.38f),
                )
                drawCircle(
                    color = color,
                    radius = size.minDimension * 0.06f,
                    center = androidx.compose.ui.geometry.Offset(size.width * 0.62f, size.height * 0.62f),
                )
            }
            LobbyTab.Offline -> {
                drawRoundRect(
                    color = color,
                    topLeft = androidx.compose.ui.geometry.Offset(size.width * 0.24f, size.height * 0.32f),
                    size = androidx.compose.ui.geometry.Size(size.width * 0.52f, size.height * 0.5f),
                    cornerRadius = androidx.compose.ui.geometry.CornerRadius(6f, 6f),
                    style = style,
                )
                drawCircle(
                    color = color,
                    radius = size.minDimension * 0.06f,
                    center = androidx.compose.ui.geometry.Offset(size.width * 0.4f, size.height * 0.54f),
                )
                drawCircle(
                    color = color,
                    radius = size.minDimension * 0.06f,
                    center = androidx.compose.ui.geometry.Offset(size.width * 0.6f, size.height * 0.54f),
                )
            }
        }
    }
}

@Composable
fun LobbyPageHeader(
    title: String,
    subtitle: String,
    modifier: Modifier = Modifier,
) {
    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            text = title,
            color = if (LocalPokrUiTheme.current == PokrUiTheme.Glass) Color.White else PokrColors.AccentInk,
            fontFamily = PokrFonts.Display,
            fontWeight = FontWeight.Bold,
            fontSize = 30.sp,
            lineHeight = 36.sp,
        )
        Text(
            text = subtitle,
            color = if (LocalPokrUiTheme.current == PokrUiTheme.Glass) Color(0xFFD6CCE8) else PokrColors.TextMuted,
            fontSize = 15.sp,
            lineHeight = 22.sp,
        )
    }
}

@Composable
fun LobbySplitCard(
    imageRes: Int,
    imageAlt: String,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(4f / 3f),
            contentAlignment = Alignment.Center,
        ) {
            Image(
                painter = painterResource(imageRes),
                contentDescription = imageAlt,
                modifier = Modifier.fillMaxWidth(),
                contentScale = ContentScale.Fit,
            )
        }
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(PokrRadius.Xl))
                .background(PokrColors.White)
                .border(1.dp, PokrColors.Sidebar.copy(alpha = 0.1f), RoundedCornerShape(PokrRadius.Xl))
                .padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
            content = content,
        )
    }
}

@Composable
fun LobbyScrollColumn(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(
        modifier = modifier
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 18.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        content = content,
    )
}

@Composable
fun SignInGate(
    onGoHome: () -> Unit,
    modifier: Modifier = Modifier,
) {
    HudPanel(modifier = modifier.fillMaxWidth(), chrome = PokrChrome.Lobby) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                "Sign in to continue",
                color = PokrColors.Sidebar,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.Bold,
                fontSize = 18.sp,
            )
            Text(
                "Host, join, public tables, contests, and friends need an account.",
                color = PokrColors.InkStrongMuted,
                fontSize = 14.sp,
                lineHeight = 20.sp,
            )
            PokrPrimaryButton(
                text = "Sign in",
                onClick = onGoHome,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

@Composable
fun LobbyMoreSheet(
    signedIn: Boolean,
    onClose: () -> Unit,
    onHost: () -> Unit,
    onJoin: () -> Unit,
    onPublic: () -> Unit,
    onOffline: () -> Unit,
    onAnalysis: () -> Unit,
    onLearn: () -> Unit,
    onSignOut: () -> Unit,
) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.45f))
            .clickable(onClick = onClose),
    ) {
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
                .background(PokrColors.LobbyPanel)
                .clickable(onClick = {})
                .navigationBarsPadding()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Box(
                modifier = Modifier
                    .align(Alignment.CenterHorizontally)
                    .width(40.dp)
                    .height(4.dp)
                    .clip(CircleShape)
                    .background(PokrColors.LineStrong.copy(alpha = 0.45f)),
            )
            Text(
                text = "More",
                color = PokrColors.AccentInk,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.Bold,
                fontSize = 22.sp,
                modifier = Modifier.padding(vertical = 4.dp),
            )
            MoreRow("Host a table", badge = "NEW", onClick = onHost)
            MoreRow("Join with a code", onClick = onJoin)
            MoreRow("Public tables", onClick = onPublic)
            MoreRow("Offline arena", onClick = onOffline)
            MoreRow("Analysis", onClick = onAnalysis)
            MoreRow("Learn poker", onClick = onLearn)
            if (signedIn) {
                MoreRow("Sign out", danger = true, onClick = onSignOut)
            }
            Spacer(modifier = Modifier.height(8.dp))
        }
    }
}

@Composable
private fun MoreRow(
    label: String,
    onClick: () -> Unit,
    badge: String? = null,
    danger: Boolean = false,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(PokrRadius.Md))
            .background(PokrColors.LobbyCard)
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(
            text = label,
            color = if (danger) PokrColors.Danger else PokrColors.AccentInk,
            fontFamily = PokrFonts.Display,
            fontWeight = FontWeight.SemiBold,
            fontSize = 16.sp,
        )
        if (badge != null) {
            Text(
                text = badge,
                color = Color.White,
                fontFamily = PokrFonts.Display,
                fontWeight = FontWeight.Bold,
                fontSize = 11.sp,
                modifier = Modifier
                    .clip(CircleShape)
                    .background(PokrColors.Notify)
                    .padding(horizontal = 8.dp, vertical = 3.dp),
            )
        }
    }
}

@Composable
fun PlayHostJoinMenu(
    onHost: () -> Unit,
    onJoin: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier
            .width(148.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(PokrColors.Sidebar)
            .border(1.dp, PokrColors.OnChrome.copy(alpha = 0.15f), RoundedCornerShape(12.dp)),
    ) {
        PlayMenuItem(text = "Host", onClick = onHost)
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(1.dp)
                .background(PokrColors.OnChrome.copy(alpha = 0.1f)),
        )
        PlayMenuItem(text = "Join", onClick = onJoin)
    }
}

@Composable
private fun PlayMenuItem(text: String, onClick: () -> Unit) {
    Text(
        text = text,
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        color = PokrColors.OnChrome,
        fontFamily = PokrFonts.Display,
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
    )
}

@Composable
fun LobbyTextField(
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String? = null,
    numeric: Boolean = false,
    password: Boolean = false,
    email: Boolean = false,
) {
    val shape = RoundedCornerShape(PokrRadius.Md)
    val interactionSource = remember { MutableInteractionSource() }
    val focused by interactionSource.collectIsFocusedAsState()
    var passwordVisible by remember { mutableStateOf(false) }
    val textStyle = TextStyle(
        color = PokrColors.InkStrong,
        fontFamily = PokrFonts.Body,
        fontSize = 14.sp,
        lineHeight = 18.sp,
    )
    BasicTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = Modifier.fillMaxWidth(),
        singleLine = true,
        textStyle = textStyle,
        cursorBrush = SolidColor(PokrColors.Sidebar),
        interactionSource = interactionSource,
        visualTransformation = if (password && !passwordVisible) {
            PasswordVisualTransformation()
        } else {
            VisualTransformation.None
        },
        keyboardOptions = KeyboardOptions(
            keyboardType = when {
                password -> KeyboardType.Password
                numeric -> KeyboardType.Number
                email -> KeyboardType.Email
                else -> KeyboardType.Text
            },
            imeAction = ImeAction.Done,
        ),
        decorationBox = { inner ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(40.dp)
                    .clip(shape)
                    .background(PokrColors.Mushroom.copy(alpha = 0.55f))
                    .border(
                        width = 1.dp,
                        color = if (focused) PokrColors.Sidebar.copy(alpha = 0.45f)
                        else PokrColors.Sidebar.copy(alpha = 0.15f),
                        shape = shape,
                    )
                    .padding(start = 12.dp, end = if (password) 4.dp else 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .padding(vertical = 8.dp),
                    contentAlignment = Alignment.CenterStart,
                ) {
                    if (value.isEmpty() && placeholder != null) {
                        Text(
                            text = placeholder,
                            color = PokrColors.InkStrongMuted.copy(alpha = 0.65f),
                            fontSize = 14.sp,
                            lineHeight = 18.sp,
                            fontFamily = PokrFonts.Body,
                        )
                    }
                    inner()
                }
                if (password) {
                    val toggleLabel = if (passwordVisible) "Hide password" else "Show password"
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .semantics {
                                contentDescription = toggleLabel
                                role = Role.Button
                            }
                            .clickable { passwordVisible = !passwordVisible },
                        contentAlignment = Alignment.Center,
                    ) {
                        PasswordVisibilityIcon(
                            visible = passwordVisible,
                            color = PokrColors.InkStrongMuted,
                        )
                    }
                }
            }
        },
    )
}

@Composable
private fun PasswordVisibilityIcon(visible: Boolean, color: Color) {
    Canvas(modifier = Modifier.size(18.dp)) {
        val stroke = Stroke(width = 2.4f, cap = StrokeCap.Round, join = StrokeJoin.Round)
        val eye = Path().apply {
            moveTo(size.width * 0.08f, size.height * 0.5f)
            quadraticTo(size.width * 0.5f, size.height * 0.12f, size.width * 0.92f, size.height * 0.5f)
            quadraticTo(size.width * 0.5f, size.height * 0.88f, size.width * 0.08f, size.height * 0.5f)
            close()
        }
        drawPath(eye, color, style = stroke)
        drawCircle(
            color = color,
            radius = size.minDimension * 0.14f,
            center = androidx.compose.ui.geometry.Offset(size.width * 0.5f, size.height * 0.5f),
            style = stroke,
        )
        if (visible) {
            drawLine(
                color = color,
                start = androidx.compose.ui.geometry.Offset(size.width * 0.12f, size.height * 0.12f),
                end = androidx.compose.ui.geometry.Offset(size.width * 0.88f, size.height * 0.88f),
                strokeWidth = 2.4f,
                cap = StrokeCap.Round,
            )
        }
    }
}

@Composable
fun ChoiceRow(
    label: String,
    selected: Int,
    options: List<Int>,
    onSelect: (Int) -> Unit,
    style: ChoiceStyle = ChoiceStyle.Chip,
    format: (Int) -> String = { it.toString() },
) {
    SegmentedChoice(
        label = label,
        selected = selected,
        options = options,
        onSelect = onSelect,
        format = format,
        style = style,
    )
}

@Composable
fun ChoiceRowString(
    label: String,
    selected: String,
    options: List<String>,
    onSelect: (String) -> Unit,
    style: ChoiceStyle = ChoiceStyle.Chip,
    format: (String) -> String = { it },
) {
    SegmentedChoice(
        label = label,
        selected = selected,
        options = options,
        onSelect = onSelect,
        format = format,
        style = style,
    )
}

/** Matches web `ChoiceStyle`: `chip` (outline wrap) vs `segmented` (pill track + solid selected). */
enum class ChoiceStyle { Chip, Segmented }

/**
 * Choice control — web `ChoiceRow` / `Tabs`.
 * - [ChoiceStyle.Chip]: outline chips (seats, stakes, table size)
 * - [ChoiceStyle.Segmented]: full-width track with solid purple selected tab
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun <T> SegmentedChoice(
    selected: T,
    options: List<T>,
    onSelect: (T) -> Unit,
    label: String? = null,
    style: ChoiceStyle = ChoiceStyle.Chip,
    content: (@Composable (option: T, selected: Boolean) -> Unit)? = null,
    format: (T) -> String = { it.toString() },
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (label != null) PokrLabel(label)
        when (style) {
            ChoiceStyle.Segmented -> SegmentedTrack(
                selected = selected,
                options = options,
                onSelect = onSelect,
                content = content,
                format = format,
            )
            ChoiceStyle.Chip -> ChipTrack(
                selected = selected,
                options = options,
                onSelect = onSelect,
                content = content,
                format = format,
            )
        }
    }
}

@Composable
private fun <T> SegmentedTrack(
    selected: T,
    options: List<T>,
    onSelect: (T) -> Unit,
    content: (@Composable (option: T, selected: Boolean) -> Unit)?,
    format: (T) -> String,
) {
    val arcade = LocalPokrUiTheme.current == PokrUiTheme.Arcade
    val trackShape = RoundedCornerShape(12.dp)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .then(
                if (arcade) Modifier.arcadeOffsetShadow(trackShape, offset = 3.dp)
                else Modifier.clip(trackShape),
            )
            .background(
                if (arcade) PokrColors.White else PokrColors.Mushroom.copy(alpha = 0.5f),
                trackShape,
            )
            .border(
                if (arcade) 2.dp else 1.dp,
                if (arcade) Color.Black else PokrColors.Sidebar.copy(alpha = 0.15f),
                trackShape,
            )
            .padding(4.dp),
        horizontalArrangement = Arrangement.spacedBy(0.dp),
    ) {
        options.forEach { option ->
            val selectedOption = option == selected
            val optionShape = RoundedCornerShape(PokrRadius.Md)
            Box(
                modifier = Modifier
                    .weight(1f)
                    .heightIn(min = 40.dp)
                    .then(
                        if (selectedOption && !arcade) {
                            Modifier.shadow(
                                elevation = 6.dp,
                                shape = optionShape,
                                ambientColor = PokrColors.Sidebar.copy(alpha = 0.18f),
                                spotColor = PokrColors.Sidebar.copy(alpha = 0.18f),
                            )
                        } else {
                            Modifier
                        },
                    )
                    .clip(optionShape)
                    .background(
                        when {
                            !selectedOption -> Color.Transparent
                            arcade -> PokrColors.Mushroom
                            else -> PokrColors.Sidebar
                        },
                    )
                    .clickable { onSelect(option) }
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                contentAlignment = Alignment.Center,
            ) {
                if (content != null) {
                    content(option, selectedOption)
                } else {
                    Text(
                        text = format(option).uppercase(),
                        color = when {
                            selectedOption && arcade -> PokrColors.InkStrong
                            selectedOption -> PokrColors.OnChrome
                            else -> PokrColors.InkStrongMuted
                        },
                        fontFamily = PokrFonts.Display,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp,
                        letterSpacing = 0.8.sp,
                        lineHeight = 16.sp,
                        textAlign = TextAlign.Center,
                        maxLines = 1,
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun <T> ChipTrack(
    selected: T,
    options: List<T>,
    onSelect: (T) -> Unit,
    content: (@Composable (option: T, selected: Boolean) -> Unit)?,
    format: (T) -> String,
) {
    val arcade = LocalPokrUiTheme.current == PokrUiTheme.Arcade
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(if (arcade) 10.dp else 8.dp),
        verticalArrangement = Arrangement.spacedBy(if (arcade) 10.dp else 8.dp),
    ) {
        options.forEach { option ->
            val selectedOption = option == selected
            val shape = RoundedCornerShape(PokrRadius.Md)
            Box(
                modifier = Modifier
                    .widthIn(min = 44.dp)
                    .pokrChoiceChipSurface(selected = selectedOption, shape = shape, arcade = arcade)
                    .clickable { onSelect(option) }
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                contentAlignment = Alignment.Center,
            ) {
                if (content != null) {
                    content(option, selectedOption)
                } else {
                    Text(
                        text = format(option),
                        color = pokrChoiceForeground(selected = selectedOption, arcade = arcade),
                        fontFamily = PokrFonts.Display,
                        fontWeight = if (selectedOption) FontWeight.Bold else FontWeight.SemiBold,
                        fontSize = 13.sp,
                        lineHeight = 16.sp,
                        textAlign = TextAlign.Center,
                        maxLines = 2,
                    )
                }
            }
        }
    }
}

@Composable
fun FieldHelp(text: String) {
    Text(
        text = text,
        color = PokrColors.InkStrongMuted,
        fontSize = 13.sp,
        lineHeight = 18.sp,
    )
}

object LobbyIllustrations {
    val offline = DsR.drawable.home_offline
    val host = DsR.drawable.host_table
    val join = DsR.drawable.join_table
    val publicTables = DsR.drawable.public_tables
    val contests = DsR.drawable.home_knockout
}
