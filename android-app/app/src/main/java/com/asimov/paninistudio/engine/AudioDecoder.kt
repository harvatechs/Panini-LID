package com.asimov.paninistudio.engine

import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.provider.OpenableColumns
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs
import kotlin.math.min

data class DecodedAudio(
    val filename: String,
    val samples16k: FloatArray,
    val originalSampleRate: Int,
)

object AudioDecoder {
    fun getDisplayName(context: Context, uri: Uri): String {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0) return cursor.getString(idx) ?: "audio"
            }
        }
        return uri.lastPathSegment?.substringAfterLast('/') ?: "audio"
    }

    fun decodeUri(context: Context, uri: Uri): DecodedAudio {
        val name = getDisplayName(context, uri)
        val rawBytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
            ?: throw IllegalArgumentException("Cannot open selected audio file.")

        // Fast path for RIFF/WAV files
        if (rawBytes.size >= 44 &&
            rawBytes[0] == 'R'.code.toByte() &&
            rawBytes[1] == 'I'.code.toByte() &&
            rawBytes[2] == 'F'.code.toByte() &&
            rawBytes[3] == 'F'.code.toByte()
        ) {
            val (mono, sr) = parseWavToMono(rawBytes)
            val resampled = resampleLinear(mono, sr, AudioFrontend.SAMPLE_RATE)
            validateWaveform(resampled)
            return DecodedAudio(name, resampled, sr)
        }

        // Universal MediaExtractor + MediaCodec path (MP3, M4A, AAC, OGG, FLAC, WebM)
        val (mono, sr) = decodeWithMediaCodec(context, uri)
        val resampled = resampleLinear(mono, sr, AudioFrontend.SAMPLE_RATE)
        validateWaveform(resampled)
        return DecodedAudio(name, resampled, sr)
    }

    private fun validateWaveform(samples: FloatArray) {
        if (samples.isEmpty()) throw IllegalArgumentException("Audio stream is empty.")
        val maxAmp = samples.maxOfOrNull { abs(it) } ?: 0f
        if (maxAmp == 0f) throw IllegalArgumentException("Audio clip is completely silent.")
    }

    private fun parseWavToMono(bytes: ByteArray): Pair<FloatArray, Int> {
        val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        var pos = 12
        var channels = 1
        var sampleRate = 16_000
        var bitsPerSample = 16
        var audioFormat = 1
        var dataOffset = -1
        var dataSize = 0

        while (pos + 8 <= bytes.size) {
            val chunkId = String(bytes, pos, 4, Charsets.US_ASCII)
            val chunkSize = buf.getInt(pos + 4)
            val nextPos = pos + 8 + chunkSize + (chunkSize and 1)
            if (chunkId == "fmt " && pos + 24 <= bytes.size) {
                audioFormat = buf.getShort(pos + 8).toInt() and 0xFFFF
                channels = buf.getShort(pos + 10).toInt() and 0xFFFF
                sampleRate = buf.getInt(pos + 12)
                bitsPerSample = buf.getShort(pos + 22).toInt() and 0xFFFF
            } else if (chunkId == "data") {
                dataOffset = pos + 8
                dataSize = min(chunkSize, bytes.size - dataOffset)
                break
            }
            if (nextPos <= pos) break
            pos = nextPos
        }

        require(dataOffset >= 0 && dataSize > 0) { "Invalid WAV file: missing data chunk." }
        val bytesPerSample = bitsPerSample / 8
        val frameSize = bytesPerSample * channels
        val numFrames = dataSize / frameSize
        val mono = FloatArray(numFrames)

        for (i in 0 until numFrames) {
            var sum = 0f
            val frameBase = dataOffset + i * frameSize
            for (ch in 0 until channels) {
                val sampleOff = frameBase + ch * bytesPerSample
                val sample = when {
                    audioFormat == 3 && bitsPerSample == 32 -> buf.getFloat(sampleOff)
                    bitsPerSample == 16 -> buf.getShort(sampleOff) / 32768f
                    bitsPerSample == 24 -> {
                        val b0 = bytes[sampleOff].toInt() and 0xFF
                        val b1 = bytes[sampleOff + 1].toInt() and 0xFF
                        val b2 = bytes[sampleOff + 2].toInt()
                        ((b2 shl 16) or (b1 shl 8) or b0) / 8388608f
                    }
                    bitsPerSample == 32 -> buf.getInt(sampleOff) / 2147483648f
                    else -> ((bytes[sampleOff].toInt() and 0xFF) - 128) / 128f
                }
                sum += sample
            }
            mono[i] = sum / channels
        }
        return mono to sampleRate
    }

    private fun decodeWithMediaCodec(context: Context, uri: Uri): Pair<FloatArray, Int> {
        val extractor = MediaExtractor()
        extractor.setDataSource(context, uri, null)
        var trackIndex = -1
        var format: MediaFormat? = null
        for (i in 0 until extractor.trackCount) {
            val f = extractor.getTrackFormat(i)
            val mime = f.getString(MediaFormat.KEY_MIME) ?: continue
            if (mime.startsWith("audio/")) {
                trackIndex = i
                format = f
                break
            }
        }
        require(trackIndex >= 0 && format != null) { "No audio track found in file." }
        extractor.selectTrack(trackIndex)

        val mime = format.getString(MediaFormat.KEY_MIME)!!
        var sampleRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)

        val codec = MediaCodec.createDecoderByType(mime)
        codec.configure(format, null, null, 0)
        codec.start()

        val pcmOut = ByteArrayOutputStream()
        val info = MediaCodec.BufferInfo()
        var sawInputEOS = false
        var sawOutputEOS = false

        try {
            while (!sawOutputEOS) {
                if (!sawInputEOS) {
                    val inIdx = codec.dequeueInputBuffer(10_000)
                    if (inIdx >= 0) {
                        val inBuf = codec.getInputBuffer(inIdx)!!
                        val sampleSize = extractor.readSampleData(inBuf, 0)
                        if (sampleSize < 0) {
                            codec.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                            sawInputEOS = true
                        } else {
                            codec.queueInputBuffer(inIdx, 0, sampleSize, extractor.sampleTime, 0)
                            extractor.advance()
                        }
                    }
                }

                val outIdx = codec.dequeueOutputBuffer(info, 10_000)
                if (outIdx >= 0) {
                    val outBuf = codec.getOutputBuffer(outIdx)!!
                    if (info.size > 0) {
                        outBuf.position(info.offset)
                        outBuf.limit(info.offset + info.size)
                        val chunk = ByteArray(info.size)
                        outBuf.get(chunk)
                        pcmOut.write(chunk)
                    }
                    codec.releaseOutputBuffer(outIdx, false)
                    if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) {
                        sawOutputEOS = true
                    }
                } else if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    val newFmt = codec.outputFormat
                    if (newFmt.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
                        sampleRate = newFmt.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                    }
                    if (newFmt.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
                        channels = newFmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                    }
                }
            }
        } finally {
            codec.stop()
            codec.release()
            extractor.release()
        }

        val pcmBytes = pcmOut.toByteArray()
        val shortCount = pcmBytes.size / 2
        val frameCount = shortCount / maxOf(1, channels)
        val buf = ByteBuffer.wrap(pcmBytes).order(ByteOrder.LITTLE_ENDIAN)
        val mono = FloatArray(frameCount)
        for (i in 0 until frameCount) {
            var sum = 0f
            for (ch in 0 until channels) {
                sum += buf.getShort((i * channels + ch) * 2) / 32768f
            }
            mono[i] = sum / channels
        }
        return mono to sampleRate
    }

    fun resampleLinear(input: FloatArray, srcSr: Int, dstSr: Int): FloatArray {
        if (srcSr == dstSr || input.isEmpty()) return input
        val ratio = srcSr.toDouble() / dstSr.toDouble()
        val outLen = maxOf(1, (input.size / ratio).toInt())
        val out = FloatArray(outLen)
        for (i in 0 until outLen) {
            val srcPos = i * ratio
            val idx0 = srcPos.toInt().coerceIn(0, input.lastIndex)
            val idx1 = min(idx0 + 1, input.lastIndex)
            val frac = (srcPos - idx0).toFloat()
            out[i] = input[idx0] * (1f - frac) + input[idx1] * frac
        }
        return out
    }
}
