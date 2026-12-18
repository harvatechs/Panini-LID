package com.asimov.paninistudio.engine

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.content.Context
import android.os.SystemClock
import com.asimov.paninistudio.model.IdentificationResult
import com.asimov.paninistudio.model.LanguageCandidate
import com.asimov.paninistudio.model.LanguageCatalog
import org.json.JSONArray
import java.io.File
import java.nio.FloatBuffer
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import kotlin.math.exp

class PaniniOnnxEngine(private val context: Context) {
    private val env: OrtEnvironment = OrtEnvironment.getEnvironment()
    private val session: OrtSession by lazy { createSession() }
    private val melFilters: FloatArray by lazy { AudioFrontend.loadMelFilterbank(context) }
    val languages: List<String> by lazy { loadLanguages() }

    private fun createSession(): OrtSession {
        val modelFile = File(context.filesDir, "panini_lid.onnx")
        if (!modelFile.exists() || modelFile.length() == 0L) {
            context.assets.open("panini_lid.onnx").use { input ->
                modelFile.outputStream().use { output ->
                    input.copyTo(output)
                }
            }
        }
        val opts = OrtSession.SessionOptions().apply {
            setIntraOpNumThreads(4)
            setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT)
        }
        return env.createSession(modelFile.absolutePath, opts)
    }

    private fun loadLanguages(): List<String> {
        val raw = context.assets.open("languages.json").bufferedReader().use { it.readText() }
        val arr = JSONArray(raw)
        return List(arr.length()) { idx -> arr.getString(idx) }
    }

    fun warmUp() {
        // Trigger lazy initialization on background thread
        session
        melFilters
        languages
    }

    fun identify(
        samples16k: FloatArray,
        filename: String,
        originalSampleRate: Int = AudioFrontend.SAMPLE_RATE,
        numWindows: Int = 3,
        topK: Int = 5,
    ): IdentificationResult {
        val t0 = SystemClock.elapsedRealtime()
        val windows = AudioFrontend.selectSpeechWindows(samples16k, numWindows)
        val melBatch = AudioFrontend.computeLogMelBatch(windows, melFilters)
        val batchSize = windows.size

        val shape = longArrayOf(
            batchSize.toLong(),
            AudioFrontend.N_MELS.toLong(),
            AudioFrontend.FRAMES.toLong(),
        )
        val inputTensor = OnnxTensor.createTensor(env, FloatBuffer.wrap(melBatch), shape)

        val avgProbs = FloatArray(languages.size)
        inputTensor.use { tensor ->
            session.run(mapOf("mel" to tensor)).use { result ->
                @Suppress("UNCHECKED_CAST")
                val logits = result[0].value as Array<FloatArray>
                for (w in logits.indices) {
                    val row = logits[w]
                    val maxLogit = row.maxOrNull() ?: 0f
                    var sumExp = 0.0
                    val exps = DoubleArray(row.size)
                    for (c in row.indices) {
                        val e = exp((row[c] - maxLogit).toDouble())
                        exps[c] = e
                        sumExp += e
                    }
                    for (c in row.indices) {
                        avgProbs[c] += (exps[c] / sumExp / logits.size).toFloat()
                    }
                }
            }
        }

        val sortedIndices = avgProbs.indices.sortedByDescending { avgProbs[it] }
        val top1Idx = sortedIndices[0]
        val top1Code = languages[top1Idx]
        val top1Prob = avgProbs[top1Idx]
        val top2Prob = if (sortedIndices.size > 1) avgProbs[sortedIndices[1]] else 0f
        val margin = (top1Prob - top2Prob).coerceAtLeast(0f)

        val isReliable = (top1Code !in LanguageCatalog.unreliableCodes) && (margin >= 0.25f)
        val reliabilityReason = when {
            top1Code in LanguageCatalog.unreliableCodes ->
                "'$top1Code' belongs to the high-confusion Nordic cluster (no / sv / da)."
            !isReliable ->
                "Top-2 margin (${"%.1f".format(margin * 100f)}%) is below the 25% reliability threshold."
            else -> null
        }

        val k = topK.coerceIn(1, languages.size)
        val candidates = sortedIndices.take(k).map { idx ->
            LanguageCandidate(
                info = LanguageCatalog.getInfo(languages[idx]),
                probability = avgProbs[idx],
            )
        }

        val latencyMs = (SystemClock.elapsedRealtime() - t0).coerceAtLeast(1L)
        val peaks = AudioFrontend.computeWaveformPeaks(samples16k)
        val stamp = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())

        return IdentificationResult(
            id = UUID.randomUUID().toString().take(8),
            filename = filename,
            durationSec = samples16k.size.toFloat() / AudioFrontend.SAMPLE_RATE,
            originalSampleRate = originalSampleRate,
            topLanguage = LanguageCatalog.getInfo(top1Code),
            confidence = top1Prob,
            margin = margin,
            isReliable = isReliable,
            reliabilityReason = reliabilityReason,
            candidates = candidates,
            windowsAnalyzed = batchSize,
            latencyMs = latencyMs,
            waveformPeaks = peaks,
            timestampLabel = stamp,
        )
    }
}
