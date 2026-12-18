package com.asimov.paninistudio.viewmodel

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.asimov.paninistudio.engine.AudioDecoder
import com.asimov.paninistudio.engine.AudioFrontend
import com.asimov.paninistudio.engine.MicRecorder
import com.asimov.paninistudio.engine.PaniniOnnxEngine
import com.asimov.paninistudio.model.BrandConfig
import com.asimov.paninistudio.model.IdentificationResult
import com.asimov.paninistudio.model.LanguageCatalog
import com.asimov.paninistudio.model.LanguageInfo
import com.asimov.paninistudio.ui.theme.BrandPreferences
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

enum class AppDestination {
    Studio,
    History,
    Languages,
    WhiteLabel,
}

data class MainUiState(
    val brand: BrandConfig = BrandConfig(),
    val destination: AppDestination = AppDestination.Studio,
    val engineReady: Boolean = false,
    val isProcessing: Boolean = false,
    val isRecording: Boolean = false,
    val recordingSeconds: Int = 0,
    val micLevel: Float = 0f,
    val currentResult: IdentificationResult? = null,
    val history: List<IdentificationResult> = emptyList(),
    val allLanguages: List<LanguageInfo> = emptyList(),
    val errorMessage: String? = null,
)

class MainViewModel(application: Application) : AndroidViewModel(application) {
    private val engine = PaniniOnnxEngine(application)
    private val recorder = MicRecorder()
    private var timerJob: Job? = null

    private val _uiState = MutableStateFlow(
        MainUiState(brand = BrandPreferences.load(application))
    )
    val uiState: StateFlow<MainUiState> = _uiState.asStateFlow()

    init {
        viewModelScope.launch(Dispatchers.IO) {
            try {
                engine.warmUp()
                val catalog = engine.languages.map { LanguageCatalog.getInfo(it) }
                _uiState.update { it.copy(engineReady = true, allLanguages = catalog) }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(errorMessage = "Model initialization failed: ${e.message}")
                }
            }
        }
    }

    fun selectDestination(dest: AppDestination) {
        _uiState.update { it.copy(destination = dest) }
    }

    fun dismissError() {
        _uiState.update { it.copy(errorMessage = null) }
    }

    fun updateBrand(next: BrandConfig) {
        BrandPreferences.save(getApplication(), next)
        _uiState.update { it.copy(brand = next) }
    }

    fun toggleDarkMode() {
        val current = _uiState.value.brand
        updateBrand(current.copy(darkMode = !current.darkMode))
    }

    fun startRecording() {
        if (_uiState.value.isRecording || _uiState.value.isProcessing) return
        _uiState.update {
            it.copy(isRecording = true, recordingSeconds = 0, micLevel = 0f, errorMessage = null)
        }
        recorder.start(
            scope = viewModelScope,
            onLevel = { lvl -> _uiState.update { it.copy(micLevel = lvl) } },
            onError = { msg ->
                _uiState.update { it.copy(isRecording = false, errorMessage = msg) }
            },
        )
        timerJob = viewModelScope.launch {
            while (isActive) {
                delay(1000)
                _uiState.update { it.copy(recordingSeconds = it.recordingSeconds + 1) }
            }
        }
    }

    fun stopRecordingAndIdentify() {
        if (!_uiState.value.isRecording) return
        timerJob?.cancel()
        timerJob = null
        val samples = recorder.stop()
        _uiState.update { it.copy(isRecording = false, micLevel = 0f) }

        if (samples.isEmpty()) {
            _uiState.update { it.copy(errorMessage = "Recorded audio is empty.") }
            return
        }
        val stamp = SimpleDateFormat("HH-mm-ss", Locale.getDefault()).format(Date())
        runInference(samples, "mic-$stamp.pcm", AudioFrontend.SAMPLE_RATE)
    }

    fun identifyAudioUri(uri: Uri) {
        if (_uiState.value.isProcessing) return
        _uiState.update { it.copy(isProcessing = true, errorMessage = null) }
        viewModelScope.launch(Dispatchers.IO) {
            try {
                val decoded = AudioDecoder.decodeUri(getApplication(), uri)
                val cfg = _uiState.value.brand
                val result = engine.identify(
                    samples16k = decoded.samples16k,
                    filename = decoded.filename,
                    originalSampleRate = decoded.originalSampleRate,
                    numWindows = cfg.defaultNumWindows,
                    topK = cfg.defaultTopK,
                )
                _uiState.update {
                    it.copy(
                        isProcessing = false,
                        currentResult = result,
                        history = listOf(result) + it.history,
                        destination = AppDestination.Studio,
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isProcessing = false,
                        errorMessage = e.message ?: "Could not identify selected audio file.",
                    )
                }
            }
        }
    }

    private fun runInference(samples16k: FloatArray, filename: String, originalSr: Int) {
        _uiState.update { it.copy(isProcessing = true, errorMessage = null) }
        viewModelScope.launch(Dispatchers.IO) {
            try {
                val cfg = _uiState.value.brand
                val result = engine.identify(
                    samples16k = samples16k,
                    filename = filename,
                    originalSampleRate = originalSr,
                    numWindows = cfg.defaultNumWindows,
                    topK = cfg.defaultTopK,
                )
                _uiState.update {
                    it.copy(
                        isProcessing = false,
                        currentResult = result,
                        history = listOf(result) + it.history,
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isProcessing = false,
                        errorMessage = e.message ?: "Inference failed.",
                    )
                }
            }
        }
    }

    fun inspectResult(result: IdentificationResult) {
        _uiState.update { it.copy(currentResult = result, destination = AppDestination.Studio) }
    }

    fun deleteHistoryItem(id: String) {
        _uiState.update { state ->
            state.copy(
                history = state.history.filterNot { it.id == id },
                currentResult = if (state.currentResult?.id == id) null else state.currentResult,
            )
        }
    }

    fun clearHistory() {
        _uiState.update { it.copy(history = emptyList(), currentResult = null) }
    }

    override fun onCleared() {
        super.onCleared()
        timerJob?.cancel()
        recorder.stop()
    }
}
