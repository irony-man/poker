package com.pokr.android.navigation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.pokr.android.BuildConfig
import com.pokr.android.feature.admin.AdminRoute
import com.pokr.android.feature.admin.AdminScreen
import com.pokr.android.feature.lobby.ContestRoute
import com.pokr.android.feature.lobby.ContestScreen
import com.pokr.android.feature.lobby.LobbyRoute
import com.pokr.android.feature.lobby.LobbyScreen
import com.pokr.android.feature.lobby.ProfileRoute
import com.pokr.android.feature.lobby.ProfileScreen
import com.pokr.android.feature.lobby.PublicProfileRoute
import com.pokr.android.feature.lobby.PublicProfileScreen
import com.pokr.android.feature.lobby.SocialInviteBanner
import com.pokr.android.feature.ludo.LudoBoardRoute
import com.pokr.android.feature.ludo.LudoBoardScreen
import com.pokr.android.feature.memory.MemoryBoardRoute
import com.pokr.android.feature.memory.MemoryBoardScreen
import com.pokr.android.feature.analysis.AnalysisRoute
import com.pokr.android.feature.analysis.AnalysisScreen
import com.pokr.android.feature.courtpiece.CourtpieceBoardRoute
import com.pokr.android.feature.courtpiece.CourtpieceBoardScreen
import com.pokr.android.feature.gadha.GadhaBoardRoute
import com.pokr.android.feature.gadha.GadhaBoardScreen
import com.pokr.android.feature.learn.LearnRoute
import com.pokr.android.feature.learn.LearnScreen
import com.pokr.android.feature.teenpatti.TeenpattiBoardRoute
import com.pokr.android.feature.teenpatti.TeenpattiBoardScreen
import com.pokr.android.feature.offline.OfflineTableRoute
import com.pokr.android.feature.offline.OfflineTableScreen
import com.pokr.android.feature.progress.HandsRoute
import com.pokr.android.feature.progress.HandsScreen
import com.pokr.android.feature.snakes.SnakesBoardRoute
import com.pokr.android.feature.snakes.SnakesBoardScreen
import com.pokr.android.feature.table.OnlineTableRoute
import com.pokr.android.feature.table.TableScreen

@Composable
fun PokrNavHost(modifier: Modifier = Modifier) {
    val navController = rememberNavController()
    val entry by navController.currentBackStackEntryAsState()
    val dest = entry?.destination?.route.orEmpty()
    val compact = dest.contains("OnlineTable", ignoreCase = true) ||
        dest.contains("LudoBoard", ignoreCase = true) ||
        dest.contains("SnakesBoard", ignoreCase = true) ||
        dest.contains("MemoryBoard", ignoreCase = true) ||
        dest.contains("CourtpieceBoard", ignoreCase = true) ||
        dest.contains("GadhaBoard", ignoreCase = true) ||
        dest.contains("TeenpattiBoard", ignoreCase = true)

    Box(modifier = modifier.fillMaxSize()) {
    NavHost(
        navController = navController,
        startDestination = LobbyRoute,
        modifier = Modifier.fillMaxSize(),
    ) {
        composable<LobbyRoute> {
            LobbyScreen(
                onHosted = { tableId, invite ->
                    navController.navigate(OnlineTableRoute(tableId = tableId, invite = invite))
                },
                onJoined = { tableId, invite, spectate ->
                    navController.navigate(
                        OnlineTableRoute(tableId = tableId, invite = invite, spectate = spectate),
                    )
                },
                onOffline = { seats, bots, name ->
                    navController.navigate(OfflineTableRoute(seats = seats, bots = bots, name = name))
                },
                onContest = { contestId ->
                    navController.navigate(ContestRoute(contestId = contestId))
                },
                onLudo = { ludoId, invite, spectate ->
                    navController.navigate(
                        LudoBoardRoute(id = ludoId, invite = invite, spectate = spectate),
                    )
                },
                onSnakes = { snakesId, invite, spectate ->
                    navController.navigate(
                        SnakesBoardRoute(id = snakesId, invite = invite, spectate = spectate),
                    )
                },
                onMemory = { memoryId, invite, spectate ->
                    navController.navigate(
                        MemoryBoardRoute(id = memoryId, invite = invite, spectate = spectate),
                    )
                },
                onCourtpiece = { courtpieceId, invite, spectate ->
                    navController.navigate(
                        CourtpieceBoardRoute(id = courtpieceId, invite = invite, spectate = spectate),
                    )
                },
                onGadha = { gadhaId, invite, spectate ->
                    navController.navigate(
                        GadhaBoardRoute(id = gadhaId, invite = invite, spectate = spectate),
                    )
                },
                onTeenpatti = { teenpattiId, invite, spectate ->
                    navController.navigate(
                        TeenpattiBoardRoute(id = teenpattiId, invite = invite, spectate = spectate),
                    )
                },
                onAnalysis = { navController.navigate(AnalysisRoute()) },
                onLearn = { navController.navigate(LearnRoute) },
                onProfile = {
                    navController.navigate(ProfileRoute)
                },
                onPublicProfile = { username ->
                    navController.navigate(PublicProfileRoute(username = username))
                },
            )
        }
        composable<ProfileRoute> {
            ProfileScreen(
                onBack = {
                    navController.popBackStack(LobbyRoute, inclusive = false)
                },
                onSignedOut = {
                    navController.popBackStack(LobbyRoute, inclusive = false)
                },
                onContest = { contestId ->
                    navController.navigate(ContestRoute(contestId = contestId))
                },
                onPlay = {
                    navController.popBackStack(LobbyRoute, inclusive = false)
                },
                onOpenTable = { tableId, invite ->
                    navController.navigate(OnlineTableRoute(tableId = tableId, invite = invite))
                },
                onOpenLudo = { ludoId, invite ->
                    navController.navigate(LudoBoardRoute(id = ludoId, invite = invite))
                },
                onOpenSnakes = { snakesId, invite ->
                    navController.navigate(SnakesBoardRoute(id = snakesId, invite = invite))
                },
                onOpenMemory = { memoryId, invite ->
                    navController.navigate(MemoryBoardRoute(id = memoryId, invite = invite))
                },
                onOpenCourtpiece = { courtpieceId, invite ->
                    navController.navigate(CourtpieceBoardRoute(id = courtpieceId, invite = invite))
                },
                onOpenProfile = { username ->
                    navController.navigate(PublicProfileRoute(username = username))
                },
                onAdmin = {
                    navController.navigate(AdminRoute)
                },
            )
        }
        composable<PublicProfileRoute> {
            PublicProfileScreen(
                onBack = { navController.popBackStack() },
                onOpenSelf = {
                    navController.popBackStack()
                    navController.navigate(ProfileRoute)
                },
                onOpenTable = { tableId, invite ->
                    navController.navigate(OnlineTableRoute(tableId = tableId, invite = invite))
                },
                onAnalyse = { tableId ->
                    navController.navigate(AnalysisRoute(tableId = tableId))
                },
            )
        }
        composable<LearnRoute> {
            LearnScreen(onBack = { navController.popBackStack() })
        }
        composable<AnalysisRoute> {
            AnalysisScreen(onBack = { navController.popBackStack() })
        }
        composable<GadhaBoardRoute> {
            GadhaBoardScreen(onBack = { navController.popBackStack(LobbyRoute, inclusive = false) })
        }
        composable<TeenpattiBoardRoute> {
            TeenpattiBoardScreen(onBack = { navController.popBackStack(LobbyRoute, inclusive = false) })
        }
        composable<AdminRoute> {
            AdminScreen(
                onBack = { navController.popBackStack() },
            )
        }
        composable<ContestRoute> {
            ContestScreen(
                onBack = {
                    navController.popBackStack(LobbyRoute, inclusive = false)
                },
                onOpenTable = { tableId ->
                    navController.navigate(OnlineTableRoute(tableId = tableId))
                },
            )
        }
        composable<HandsRoute> {
            HandsScreen(
                onBack = {
                    navController.popBackStack(LobbyRoute, inclusive = false)
                },
                onPlay = {
                    navController.popBackStack(LobbyRoute, inclusive = false)
                },
            )
        }
        composable<OnlineTableRoute> {
            TableScreen(
                webBaseUrl = BuildConfig.POKR_WEB_URL,
                onBack = {
                    navController.popBackStack(LobbyRoute, inclusive = false)
                },
            )
        }
        composable<OfflineTableRoute> {
            OfflineTableScreen(
                onBack = {
                    navController.popBackStack(LobbyRoute, inclusive = false)
                },
            )
        }
        composable<LudoBoardRoute> {
            LudoBoardScreen(
                webBaseUrl = BuildConfig.POKR_WEB_URL,
                onBack = {
                    navController.popBackStack(LobbyRoute, inclusive = false)
                },
            )
        }
        composable<SnakesBoardRoute> {
            SnakesBoardScreen(
                webBaseUrl = BuildConfig.POKR_WEB_URL,
                onBack = {
                    navController.popBackStack(LobbyRoute, inclusive = false)
                },
            )
        }
        composable<MemoryBoardRoute> {
            MemoryBoardScreen(
                webBaseUrl = BuildConfig.POKR_WEB_URL,
                onBack = {
                    navController.popBackStack(LobbyRoute, inclusive = false)
                },
            )
        }
        composable<CourtpieceBoardRoute> {
            CourtpieceBoardScreen(
                webBaseUrl = BuildConfig.POKR_WEB_URL,
                onBack = {
                    navController.popBackStack(LobbyRoute, inclusive = false)
                },
            )
        }
    }

        SocialInviteBanner(
            compact = compact,
            onOpenTable = { tableId, invite ->
                navController.navigate(OnlineTableRoute(tableId = tableId, invite = invite))
            },
            onOpenContest = { contestId ->
                navController.navigate(ContestRoute(contestId = contestId))
            },
            onOpenLudo = { ludoId, invite ->
                navController.navigate(LudoBoardRoute(id = ludoId, invite = invite))
            },
            onOpenSnakes = { snakesId, invite ->
                navController.navigate(SnakesBoardRoute(id = snakesId, invite = invite))
            },
            onOpenMemory = { memoryId, invite ->
                navController.navigate(MemoryBoardRoute(id = memoryId, invite = invite))
            },
            onOpenCourtpiece = { courtpieceId, invite ->
                navController.navigate(CourtpieceBoardRoute(id = courtpieceId, invite = invite))
            },
            onOpenFriends = {
                navController.popBackStack(LobbyRoute, inclusive = false)
            },
            modifier = Modifier.align(Alignment.TopEnd),
        )
    }
}
