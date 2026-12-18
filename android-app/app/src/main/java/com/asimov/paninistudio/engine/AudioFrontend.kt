package com.asimov.paninistudio.engine

import android.content.Context
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Exact Kotlin port of Panini-LID's audio frontend:
 * - 16 kHz mono, 30s windows (480,000 samples), 15s hop
 * - 3–6 Hz syllable-rate envelope modulation ranking
 * - n_fft=400, hop_length=160, periodic Hann window, center reflect padding
 * - 80-bin mel filterbank loaded from mel_filters.f32
 * - log10(clamp(1e-10)), floor max - 8.0, (x + 4.0) / 4.0
 */
object AudioFrontend {
    const val SAMPLE_RATE = 16_000
    const val WINDOW_SECONDS = 30
    const val WINDOW_SAMPLES = SAMPLE_RATE * WINDOW_SECONDS // 480,000
    const val N_FFT = 400
    const val HOP_LENGTH = 160
    const val N_MELS = 80
    const val N_BINS = 201 // N_FFT / 2 + 1
    const val FRAMES = 3_000

    private val hannWindow: FloatArray by lazy {
        FloatArray(N_FFT) { n ->
            (0.5 * (1.0 - cos(2.0 * PI * n / N_FFT))).toFloat()
        }
    }

    // Bluestein FFT workspace for exact N_FFT = 400 using M = 1024 radix-2 FFT
    private const val BLUESTEIN_M = 1024
    private val bluesteinCos = FloatArray(N_FFT)
    private val bluesteinSin = FloatArray(N_FFT)
    private val bluesteinFilterRe = FloatArray(BLUESTEIN_M)
    private val bluesteinFilterIm = FloatArray(BLUESTEIN_M)

    init {
        for (n in 0 until N_FFT) {
            val angle = PI * n * n / N_FFT
            bluesteinCos[n] = cos(angle).toFloat()
            bluesteinSin[n] = sin(angle).toFloat()
        }
        bluesteinFilterRe[0] = 1f
        bluesteinFilterIm[0] = 0f
        for (n in 1 until N_FFT) {
            bluesteinFilterRe[n] = bluesteinCos[n]
            bluesteinFilterIm[n] = bluesteinSin[n]
            bluesteinFilterRe[BLUESTEIN_M - n] = bluesteinCos[n]
            bluesteinFilterIm[BLUESTEIN_M - n] = bluesteinSin[n]
        }
        fftRadix2(bluesteinFilterRe, bluesteinFilterIm, inverse = false)
    }

    fun loadMelFilterbank(context: Context): FloatArray {
        val bytes = context.assets.open("mel_filters.f32").use { it.readBytes() }
        val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        val nMels = buf.int
        val nBins = buf.int
        require(nMels == N_MELS && nBins == N_BINS) {
            "Unexpected mel_filters.f32 shape: ${nMels}x${nBins}"
        }
        val out = FloatArray(N_MELS * N_BINS)
        buf.asFloatBuffer().get(out)
        return out
    }

    fun selectSpeechWindows(waveform: FloatArray, numWindows: Int = 3): List<FloatArray> {
        val k = numWindows.coerceIn(1, 10)
        if (waveform.size <= WINDOW_SAMPLES) {
            val padded = FloatArray(WINDOW_SAMPLES)
            waveform.copyInto(padded, endIndex = min(waveform.size, WINDOW_SAMPLES))
            return listOf(padded)
        }

        val maxStart = waveform.size - WINDOW_SAMPLES
        val step = max(1, WINDOW_SAMPLES / 2)
        val starts = mutableListOf<Int>()
        var s = 0
        while (s <= maxStart) {
            starts.add(s)
            s += step
        }
        if (starts.last() != maxStart) {
            starts.add(maxStart)
        }

        val scored = starts.map { start ->
            syllableModulationScore(waveform, start, WINDOW_SAMPLES) to start
        }
        val selectedStarts = scored
            .sortedByDescending { it.first }
            .take(k)
            .map { it.second }
            .sorted()

        return selectedStarts.map { start ->
            waveform.copyOfRange(start, start + WINDOW_SAMPLES)
        }
    }

    private fun syllableModulationScore(waveform: FloatArray, offset: Int, length: Int): Double {
        val frameLen = SAMPLE_RATE / 100 // 160 samples = 10 ms (100 Hz envelope)
        val nFrames = length / frameLen
        if (nFrames < 16) {
            var sumSq = 0.0
            for (i in 0 until length) {
                val v = waveform[offset + i].toDouble()
                sumSq += v * v
            }
            return sqrt(sumSq / max(1, length))
        }

        val env = DoubleArray(nFrames)
        var mean = 0.0
        for (f in 0 until nFrames) {
            var sq = 0.0
            val base = offset + f * frameLen
            for (j in 0 until frameLen) {
                val v = waveform[base + j].toDouble()
                sq += v * v
            }
            val rms = sqrt(sq / frameLen + 1e-12)
            env[f] = rms
            mean += rms
        }
        mean /= nFrames
        for (f in 0 until nFrames) {
            env[f] -= mean
        }

        // Next power of 2 for envelope FFT
        var fftSize = 1
        while (fftSize < nFrames) fftSize = fftSize shl 1
        val re = FloatArray(fftSize)
        val im = FloatArray(fftSize)
        for (f in 0 until nFrames) {
            re[f] = env[f].toFloat()
        }
        fftRadix2(re, im, inverse = false)

        var speechPower = 0.0
        val df = 100.0 / fftSize
        val half = fftSize / 2
        for (bin in 0..half) {
            val freq = bin * df
            if (freq in 3.0..6.0) {
                val p = re[bin].toDouble() * re[bin] + im[bin].toDouble() * im[bin]
                speechPower += p
            }
        }
        return speechPower
    }

    /**
     * Compute log-mel tensor [windows.size, 80, 3000] flattened in row-major order.
     */
    fun computeLogMelBatch(windows: List<FloatArray>, melFilters: FloatArray): FloatArray {
        val batchSize = windows.size
        val output = FloatArray(batchSize * N_MELS * FRAMES)
        val pad = N_FFT / 2 // 200
        val paddedLen = WINDOW_SAMPLES + 2 * pad
        val padded = FloatArray(paddedLen)

        val aRe = FloatArray(BLUESTEIN_M)
        val aIm = FloatArray(BLUESTEIN_M)
        val powerSpec = FloatArray(N_BINS)
        val melFrame = FloatArray(N_MELS)

        for ((b, win) in windows.withIndex()) {
            // Reflect-pad matching torch.stft(center=True)
            for (i in 0 until pad) {
                padded[i] = win[pad - i]
                padded[pad + WINDOW_SAMPLES + i] = win[WINDOW_SAMPLES - 2 - i]
            }
            win.copyInto(padded, destinationOffset = pad)

            val batchOffset = b * N_MELS * FRAMES
            var maxVal = Float.NEGATIVE_INFINITY

            for (t in 0 until FRAMES) {
                val start = t * HOP_LENGTH
                aRe.fill(0f)
                aIm.fill(0f)
                for (n in 0 until N_FFT) {
                    val sample = padded[start + n] * hannWindow[n]
                    aRe[n] = sample * bluesteinCos[n]
                    aIm[n] = -sample * bluesteinSin[n]
                }

                // Bluestein convolution via 1024-pt radix-2 FFT
                fftRadix2(aRe, aIm, inverse = false)
                for (i in 0 until BLUESTEIN_M) {
                    val xr = aRe[i]
                    val xi = aIm[i]
                    val yr = bluesteinFilterRe[i]
                    val yi = bluesteinFilterIm[i]
                    aRe[i] = xr * yr - xi * yi
                    aIm[i] = xr * yi + xi * yr
                }
                fftRadix2(aRe, aIm, inverse = true)

                for (k in 0 until N_BINS) {
                    val re = aRe[k] * bluesteinCos[k] + aIm[k] * bluesteinSin[k]
                    val im = aIm[k] * bluesteinCos[k] - aRe[k] * bluesteinSin[k]
                    powerSpec[k] = re * re + im * im
                }

                // Multiply melFilters (80 x 201) by powerSpec (201)
                for (m in 0 until N_MELS) {
                    val fOff = m * N_BINS
                    var acc = 0f
                    for (k in 0 until N_BINS) {
                        acc += melFilters[fOff + k] * powerSpec[k]
                    }
                    val clamped = max(acc, 1e-10f)
                    val logVal = log10(clamped)
                    if (logVal > maxVal) maxVal = logVal
                    melFrame[m] = logVal
                }

                for (m in 0 until N_MELS) {
                    output[batchOffset + m * FRAMES + t] = melFrame[m]
                }
            }

            val floorVal = maxVal - 8.0f
            val totalElems = N_MELS * FRAMES
            for (idx in 0 until totalElems) {
                val v = max(output[batchOffset + idx], floorVal)
                output[batchOffset + idx] = (v + 4.0f) / 4.0f
            }
        }

        return output
    }

    fun computeWaveformPeaks(waveform: FloatArray, numBins: Int = 96): List<Float> {
        if (waveform.isEmpty()) return List(numBins) { 0f }
        if (waveform.size < numBins) {
            val peak = waveform.maxOfOrNull { kotlin.math.abs(it) }?.takeIf { it > 0f } ?: 1f
            return List(numBins) { idx ->
                if (idx < waveform.size) (kotlin.math.abs(waveform[idx]) / peak).coerceIn(0f, 1f) else 0f
            }
        }
        val chunkSize = waveform.size / numBins
        val rms = FloatArray(numBins)
        var maxRms = 0f
        for (b in 0 until numBins) {
            var sumSq = 0.0
            val base = b * chunkSize
            for (j in 0 until chunkSize) {
                val v = waveform[base + j].toDouble()
                sumSq += v * v
            }
            val r = sqrt(sumSq / chunkSize).toFloat()
            rms[b] = r
            if (r > maxRms) maxRms = r
        }
        val norm = if (maxRms > 0f) maxRms else 1f
        return rms.map { (it / norm).coerceIn(0f, 1f) }
    }

    private fun fftRadix2(re: FloatArray, im: FloatArray, inverse: Boolean) {
        val n = re.size
        var j = 0
        for (i in 1 until n) {
            var bit = n shr 1
            while (j and bit != 0) {
                j = j xor bit
                bit = bit shr 1
            }
            j = j xor bit
            if (i < j) {
                val tr = re[i]; re[i] = re[j]; re[j] = tr
                val ti = im[i]; im[i] = im[j]; im[j] = ti
            }
        }

        var len = 2
        val sign = if (inverse) 1.0 else -1.0
        while (len <= n) {
            val halfLen = len / 2
            val angleStep = sign * 2.0 * PI / len
            val wStepRe = cos(angleStep).toFloat()
            val wStepIm = sin(angleStep).toFloat()

            var i = 0
            while (i < n) {
                var wRe = 1f
                var wIm = 0f
                for (k in 0 until halfLen) {
                    val uRe = re[i + k]
                    val uIm = im[i + k]
                    val vRe = re[i + k + halfLen] * wRe - im[i + k + halfLen] * wIm
                    val vIm = re[i + k + halfLen] * wIm + im[i + k + halfLen] * wRe
                    re[i + k] = uRe + vRe
                    im[i + k] = uIm + vIm
                    re[i + k + halfLen] = uRe - vRe
                    im[i + k + halfLen] = uIm - vIm

                    val nextWRe = wRe * wStepRe - wIm * wStepIm
                    wIm = wRe * wStepIm + wIm * wStepRe
                    wRe = nextWRe
                }
                i += len
            }
            len = len shl 1
        }

        if (inverse) {
            val invN = 1f / n
            for (i in 0 until n) {
                re[i] *= invN
                im[i] *= invN
            }
        }
    }
}
