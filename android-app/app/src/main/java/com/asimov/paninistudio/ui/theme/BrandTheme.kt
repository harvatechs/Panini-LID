package com.asimov.paninistudio.ui.theme

import android.content.Context
import android.os.Build
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.core.graphics.ColorUtils
import com.asimov.paninistudio.model.BrandConfig

val PresetSeeds: List<Pair<String, Long>> = listOf(
    "Indigo" to 0xFF4F46E5L,
    "Cobalt" to 0xFF1D4ED8L,
    "Teal" to 0xFF0F766EL,
    "Emerald" to 0xFF047857L,
    "Amber" to 0xFFB45309L,
    "Crimson" to 0xFFBE123CL,
)

object BrandPreferences {
    private const val PREFS_NAME = "panini_white_label_prefs"

    fun load(context: Context): BrandConfig {
        val p = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return BrandConfig(
            appName = p.getString("appName", "Panini Studio") ?: "Panini Studio",
            subtitle = p.getString("subtitle", "Spoken Language Identification")
                ?: "Spoken Language Identification",
            orgName = p.getString("orgName", "Asimov Super Intelligence") ?: "Asimov Super Intelligence",
            seedColorHex = p.getLong("seedColorHex", 0xFF4F46E5L),
            darkMode = p.getBoolean("darkMode", false),
            useDynamicColor = p.getBoolean("useDynamicColor", false),
            showReliabilityWarnings = p.getBoolean("showReliabilityWarnings", true),
            defaultTopK = p.getInt("defaultTopK", 5).coerceIn(1, 20),
            defaultNumWindows = p.getInt("defaultNumWindows", 3).coerceIn(1, 10),
        )
    }

    fun save(context: Context, config: BrandConfig) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
            .putString("appName", config.appName)
            .putString("subtitle", config.subtitle)
            .putString("orgName", config.orgName)
            .putLong("seedColorHex", config.seedColorHex)
            .putBoolean("darkMode", config.darkMode)
            .putBoolean("useDynamicColor", config.useDynamicColor)
            .putBoolean("showReliabilityWarnings", config.showReliabilityWarnings)
            .putInt("defaultTopK", config.defaultTopK)
            .putInt("defaultNumWindows", config.defaultNumWindows)
            .apply()
    }
}

private fun hslTone(hue: Float, sat: Float, lightness: Float): Color {
    val hsl = floatArrayOf((hue % 360f + 360f) % 360f, sat.coerceIn(0f, 1f), lightness.coerceIn(0f, 1f))
    return Color(ColorUtils.HSLToColor(hsl))
}

fun buildTonalM3Scheme(seedHex: Long, darkTheme: Boolean): ColorScheme {
    val hsl = FloatArray(3)
    ColorUtils.colorToHSL(Color(seedHex).toArgb(), hsl)
    val h = hsl[0]
    val s = hsl[1].coerceAtLeast(0.45f)
    val secH = (h + 18f) % 360f
    val terH = (h + 62f) % 360f

    return if (darkTheme) {
        darkColorScheme(
            primary = hslTone(h, s * 0.85f, 0.78f),
            onPrimary = hslTone(h, s, 0.16f),
            primaryContainer = hslTone(h, s * 0.80f, 0.28f),
            onPrimaryContainer = hslTone(h, s * 0.90f, 0.92f),
            secondary = hslTone(secH, 0.28f, 0.78f),
            onSecondary = hslTone(secH, 0.35f, 0.18f),
            secondaryContainer = hslTone(secH, 0.26f, 0.26f),
            onSecondaryContainer = hslTone(secH, 0.35f, 0.90f),
            tertiary = hslTone(terH, 0.45f, 0.78f),
            onTertiary = hslTone(terH, 0.50f, 0.18f),
            tertiaryContainer = hslTone(terH, 0.40f, 0.28f),
            onTertiaryContainer = hslTone(terH, 0.50f, 0.92f),
            background = hslTone(h, 0.12f, 0.07f),
            onBackground = hslTone(h, 0.08f, 0.92f),
            surface = hslTone(h, 0.12f, 0.07f),
            onSurface = hslTone(h, 0.08f, 0.92f),
            surfaceVariant = hslTone(h, 0.14f, 0.18f),
            onSurfaceVariant = hslTone(h, 0.10f, 0.76f),
            surfaceContainerLowest = hslTone(h, 0.14f, 0.04f),
            surfaceContainerLow = hslTone(h, 0.12f, 0.10f),
            surfaceContainer = hslTone(h, 0.12f, 0.13f),
            surfaceContainerHigh = hslTone(h, 0.12f, 0.16f),
            surfaceContainerHighest = hslTone(h, 0.12f, 0.20f),
            outline = hslTone(h, 0.10f, 0.54f),
            outlineVariant = hslTone(h, 0.12f, 0.26f),
        )
    } else {
        lightColorScheme(
            primary = hslTone(h, s, 0.44f),
            onPrimary = Color.White,
            primaryContainer = hslTone(h, s * 0.85f, 0.90f),
            onPrimaryContainer = hslTone(h, s, 0.14f),
            secondary = hslTone(secH, 0.25f, 0.42f),
            onSecondary = Color.White,
            secondaryContainer = hslTone(secH, 0.35f, 0.90f),
            onSecondaryContainer = hslTone(secH, 0.35f, 0.16f),
            tertiary = hslTone(terH, 0.42f, 0.42f),
            onTertiary = Color.White,
            tertiaryContainer = hslTone(terH, 0.55f, 0.90f),
            onTertiaryContainer = hslTone(terH, 0.50f, 0.16f),
            background = hslTone(h, 0.18f, 0.98f),
            onBackground = hslTone(h, 0.12f, 0.12f),
            surface = hslTone(h, 0.18f, 0.98f),
            onSurface = hslTone(h, 0.12f, 0.12f),
            surfaceVariant = hslTone(h, 0.16f, 0.90f),
            onSurfaceVariant = hslTone(h, 0.12f, 0.32f),
            surfaceContainerLowest = Color.White,
            surfaceContainerLow = hslTone(h, 0.18f, 0.96f),
            surfaceContainer = hslTone(h, 0.16f, 0.93f),
            surfaceContainerHigh = hslTone(h, 0.15f, 0.90f),
            surfaceContainerHighest = hslTone(h, 0.14f, 0.87f),
            outline = hslTone(h, 0.10f, 0.48f),
            outlineVariant = hslTone(h, 0.12f, 0.78f),
        )
    }
}

@Composable
fun PaniniStudioTheme(
    brand: BrandConfig,
    content: @Composable () -> Unit,
) {
    val context = LocalContext.current
    val colorScheme = when {
        brand.useDynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
            if (brand.darkMode) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        }
        else -> buildTonalM3Scheme(brand.seedColorHex, brand.darkMode)
    }

    MaterialTheme(
        colorScheme = colorScheme,
        content = content,
    )
}
