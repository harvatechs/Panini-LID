package com.asimov.paninistudio.engine

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.min
import kotlin.math.sqrt

class MicRecorder {
    private var audioRecord: AudioRecord? = null
    private var recordJob: Job? = null
    private val bufferOut = ByteArrayOutputStream()

    @SuppressLint("MissingPermission")
    fun start(
        scope: CoroutineScope,
        onLevel: (Float) -> Unit,
        onError: (String) -> Unit,
    ) {
        val sampleRate = AudioFrontend.SAMPLE_RATE
        val minBuf = AudioRecord.getMinBufferSize(
            sampleRate,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
        )
        if (minBuf <= 0) {
            onError("Microphone hardware is unavailable.")
            return
        }

        val recorder = AudioRecord(
            MediaRecorder.AudioSource.MIC,
            sampleRate,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
            maxOf(minBuf * 2, 4096),
        )
        if (recorder.state != AudioRecord.STATE_INITIALIZED) {
            recorder.release()
            onError("Failed to initialize microphone recorder.")
            return
        }

        bufferOut.reset()
        audioRecord = recorder
        recorder.startRecording()

        recordJob = scope.launch(Dispatchers.IO) {
            val readBuf = ShortArray(1024)
            val byteBuf = ByteBuffer.allocate(readBuf.size * 2).order(ByteOrder.LITTLE_ENDIAN)
            while (isActive) {
                val read = recorder.read(readBuf, 0, readBuf.size)
                if (read > 0) {
                    byteBuf.clear()
                    var sumSq = 0.0
                    for (i in 0 until read) {
                        val s = readBuf[i]
                        byteBuf.putShort(s)
                        val norm = s / 32768.0
                        sumSq += norm * norm
                    }
                    synchronized(bufferOut) {
                        bufferOut.write(byteBuf.array(), 0, read * 2)
                    }
                    val rms = sqrt(sumSq / read).toFloat()
                    onLevel(min(1f, rms * 4.5f))
                }
            }
        }
    }

    fun stop(): FloatArray {
        recordJob?.cancel()
        recordJob = null
        audioRecord?.apply {
            try {
                stop()
            } catch (_: IllegalStateException) {
            }
            release()
        }
        audioRecord = null

        val bytes = synchronized(bufferOut) { bufferOut.toByteArray() }
        val shortCount = bytes.size / 2
        val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        return FloatArray(shortCount) { buf.getShort() / 32768f }
    }
}
