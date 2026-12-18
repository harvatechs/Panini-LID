package com.asimov.paninistudio

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.Palette
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import com.asimov.paninistudio.ui.screens.HistoryScreen
import com.asimov.paninistudio.ui.screens.LanguagesScreen
import com.asimov.paninistudio.ui.screens.StudioScreen
import com.asimov.paninistudio.ui.screens.WhiteLabelScreen
import com.asimov.paninistudio.ui.theme.PaniniStudioTheme
import com.asimov.paninistudio.viewmodel.AppDestination
import com.asimov.paninistudio.viewmodel.MainViewModel

class MainActivity : ComponentActivity() {
    @OptIn(ExperimentalMaterial3Api::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        setContent {
            val vm: MainViewModel = viewModel()
            val state by vm.uiState.collectAsState()
            val context = LocalContext.current
            val snackbarHostState = remember { SnackbarHostState() }

            val audioPicker = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.OpenDocument(),
            ) { uri ->
                if (uri != null) {
                    vm.identifyAudioUri(uri)
                }
            }

            val micPermissionLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.RequestPermission(),
            ) { granted ->
                if (granted) {
                    vm.startRecording()
                }
            }

            LaunchedEffect(state.errorMessage) {
                val msg = state.errorMessage
                if (msg != null) {
                    snackbarHostState.showSnackbar(msg)
                    vm.dismissError()
                }
            }

            PaniniStudioTheme(brand = state.brand) {
                val initials = state.brand.appName
                    .split(" ")
                    .filter { it.isNotBlank() }
                    .take(2)
                    .joinToString("") { it.first().uppercase() }
                    .ifEmpty { "PS" }

                Scaffold(
                    modifier = Modifier.fillMaxSize(),
                    snackbarHost = { SnackbarHost(snackbarHostState) },
                    topBar = {
                        TopAppBar(
                            colors = TopAppBarDefaults.topAppBarColors(
                                containerColor = MaterialTheme.colorScheme.surface,
                            ),
                            title = {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                                ) {
                                    Surface(
                                        shape = CircleShape,
                                        color = MaterialTheme.colorScheme.primary,
                                        contentColor = MaterialTheme.colorScheme.onPrimary,
                                        modifier = Modifier.size(36.dp),
                                    ) {
                                        Box(contentAlignment = Alignment.Center) {
                                            Text(
                                                text = initials,
                                                style = MaterialTheme.typography.labelLarge,
                                                fontWeight = FontWeight.Bold,
                                            )
                                        }
                                    }
                                    Column {
                                        Text(
                                            text = state.brand.appName,
                                            style = MaterialTheme.typography.titleMedium,
                                            fontWeight = FontWeight.Bold,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                        Text(
                                            text = state.brand.orgName,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                }
                            },
                            actions = {
                                IconButton(onClick = { vm.toggleDarkMode() }) {
                                    Icon(
                                        imageVector = if (state.brand.darkMode) {
                                            Icons.Rounded.LightMode
                                        } else {
                                            Icons.Rounded.DarkMode
                                        },
                                        contentDescription = "Toggle theme",
                                    )
                                }
                            },
                        )
                    },
                    bottomBar = {
                        NavigationBar {
                            NavigationBarItem(
                                selected = state.destination == AppDestination.Studio,
                                onClick = { vm.selectDestination(AppDestination.Studio) },
                                icon = { Icon(Icons.Rounded.Mic, contentDescription = null) },
                                label = { Text("Studio") },
                            )
                            NavigationBarItem(
                                selected = state.destination == AppDestination.History,
                                onClick = { vm.selectDestination(AppDestination.History) },
                                icon = { Icon(Icons.Rounded.History, contentDescription = null) },
                                label = { Text("History") },
                            )
                            NavigationBarItem(
                                selected = state.destination == AppDestination.Languages,
                                onClick = { vm.selectDestination(AppDestination.Languages) },
                                icon = { Icon(Icons.Rounded.Language, contentDescription = null) },
                                label = { Text("99 Langs") },
                            )
                            NavigationBarItem(
                                selected = state.destination == AppDestination.WhiteLabel,
                                onClick = { vm.selectDestination(AppDestination.WhiteLabel) },
                                icon = { Icon(Icons.Rounded.Palette, contentDescription = null) },
                                label = { Text("Brand") },
                            )
                        }
                    },
                ) { innerPadding ->
                    when (state.destination) {
                        AppDestination.Studio -> StudioScreen(
                            state = state,
                            onRecordToggle = {
                                if (state.isRecording) {
                                    vm.stopRecordingAndIdentify()
                                } else {
                                    val granted = ContextCompat.checkSelfPermission(
                                        context,
                                        Manifest.permission.RECORD_AUDIO,
                                    ) == PackageManager.PERMISSION_GRANTED
                                    if (granted) {
                                        vm.startRecording()
                                    } else {
                                        micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                    }
                                }
                            },
                            onPickFile = { audioPicker.launch(arrayOf("audio/*")) },
                            onInspectResult = { vm.inspectResult(it) },
                            onDeleteResult = { vm.deleteHistoryItem(it) },
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(innerPadding),
                        )

                        AppDestination.History -> HistoryScreen(
                            history = state.history,
                            onInspect = { vm.inspectResult(it) },
                            onDelete = { vm.deleteHistoryItem(it) },
                            onClearAll = { vm.clearHistory() },
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(innerPadding),
                        )

                        AppDestination.Languages -> LanguagesScreen(
                            languages = state.allLanguages,
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(innerPadding),
                        )

                        AppDestination.WhiteLabel -> WhiteLabelScreen(
                            brand = state.brand,
                            onUpdateBrand = { vm.updateBrand(it) },
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(innerPadding),
                        )
                    }
                }
            }
        }
    }
}
