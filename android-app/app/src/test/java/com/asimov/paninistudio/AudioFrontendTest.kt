package com.asimov.paninistudio

import com.asimov.paninistudio.engine.AudioFrontend
import com.asimov.paninistudio.model.LanguageCatalog
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.sin

class AudioFrontendTest {
    @Test
    fun selectSpeechWindowsPadsShortAudio() {
        val sr = AudioFrontend.SAMPLE_RATE
        val shortWave = FloatArray(sr * 2) { i ->
            sin(2.0 * PI * 220.0 * i / sr).toFloat()
        }
        val windows = AudioFrontend.selectSpeechWindows(shortWave, numWindows = 3)
        assertEquals(1, windows.size)
        assertEquals(AudioFrontend.WINDOW_SAMPLES, windows[0].size)
    }

    @Test
    fun waveformPeaksNormalized() {
        val wave = FloatArray(16_000) { i -> (i % 100) / 100f }
        val peaks = AudioFrontend.computeWaveformPeaks(wave, numBins = 96)
        assertEquals(96, peaks.size)
        assertTrue(peaks.all { it in 0f..1f })
    }

    @Test
    fun catalogMarksNordicUnreliable() {
        assertTrue(LanguageCatalog.getInfo("no").alwaysUnreliable)
        assertTrue(LanguageCatalog.getInfo("sv").alwaysUnreliable)
        assertTrue(LanguageCatalog.getInfo("da").alwaysUnreliable)
        assertEquals("English", LanguageCatalog.getInfo("en").name)
    }
}
