package com.pokr.android

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.lifecycleScope
import com.pokr.android.core.datastore.SessionPreferences
import com.pokr.android.core.designsystem.PokrColors
import com.pokr.android.core.designsystem.TableSoundPlayer
import kotlinx.coroutines.launch
import com.pokr.android.core.designsystem.PokrPalette
import com.pokr.android.core.designsystem.PokrTheme
import com.pokr.android.core.designsystem.PokrToastHost
import com.pokr.android.core.designsystem.PokrUiTheme
import com.pokr.android.navigation.PokrNavHost
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    @Inject lateinit var sessionPreferences: SessionPreferences
    @Inject lateinit var tableSounds: TableSoundPlayer

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        lifecycleScope.launch {
            sessionPreferences.sfxMutedFlow.collect { muted ->
                tableSounds.enabled = !muted
            }
        }
        val chrome = PokrPalette.Chrome.toArgb()
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(chrome),
            navigationBarStyle = SystemBarStyle.dark(chrome),
        )
        setContent {
            val uiThemeRaw by sessionPreferences.uiThemeFlow.collectAsStateWithLifecycle("v1")
            val uiTheme = PokrUiTheme.fromApi(uiThemeRaw)
            PokrTheme(uiTheme) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = PokrColors.Ink,
                    contentColor = PokrColors.Cream,
                ) {
                    Box(modifier = Modifier.fillMaxSize()) {
                        PokrNavHost(modifier = Modifier.fillMaxSize())
                        PokrToastHost(modifier = Modifier.align(Alignment.TopCenter))
                    }
                }
            }
        }
    }
}
