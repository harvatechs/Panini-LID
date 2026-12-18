package com.asimov.paninistudio.ui.screens

import android.os.Build
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.asimov.paninistudio.model.BrandConfig
import com.asimov.paninistudio.ui.theme.PresetSeeds
import kotlin.math.roundToInt

@Composable
fun WhiteLabelScreen(
    brand: BrandConfig,
    onUpdateBrand: (BrandConfig) -> Unit,
    modifier: Modifier = Modifier,
) {
    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        item {
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(
                    containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                ),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text(
                        text = "White-Label Identity",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                    )

                    OutlinedTextField(
                        value = brand.appName,
                        onValueChange = { onUpdateBrand(brand.copy(appName = it.take(40))) },
                        label = { Text("Application Name") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = brand.subtitle,
                        onValueChange = { onUpdateBrand(brand.copy(subtitle = it.take(60))) },
                        label = { Text("Subtitle") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = brand.orgName,
                        onValueChange = { onUpdateBrand(brand.copy(orgName = it.take(40))) },
                        label = { Text("Organization / Tenant") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }

        item {
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(
                    containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                ),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Text(
                        text = "Material Design 3 Theme",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                    )

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column {
                            Text("Dark Theme", style = MaterialTheme.typography.bodyLarge)
                            Text(
                                "First-class dark tonal surface scheme",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Switch(
                            checked = brand.darkMode,
                            onCheckedChange = { onUpdateBrand(brand.copy(darkMode = it)) },
                        )
                    }

                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Material You Dynamic Color", style = MaterialTheme.typography.bodyLarge)
                                Text(
                                    "Use device wallpaper palette (Android 12+)",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            Switch(
                                checked = brand.useDynamicColor,
                                onCheckedChange = { onUpdateBrand(brand.copy(useDynamicColor = it)) },
                            )
                        }
                    }

                    if (!brand.useDynamicColor) {
                        Text(
                            text = "Brand Seed Color",
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            PresetSeeds.forEach { (name, hex) ->
                                val selected = brand.seedColorHex == hex
                                Box(
                                    modifier = Modifier
                                        .size(38.dp)
                                        .clip(CircleShape)
                                        .background(Color(hex))
                                        .then(
                                            if (selected) {
                                                Modifier.border(
                                                    3.dp,
                                                    MaterialTheme.colorScheme.onSurface,
                                                    CircleShape,
                                                )
                                            } else {
                                                Modifier
                                            }
                                        )
                                        .clickable(
                                            onClickLabel = "Select $name theme color",
                                            onClick = { onUpdateBrand(brand.copy(seedColorHex = hex)) },
                                        ),
                                )
                            }
                        }
                    }
                }
            }
        }

        item {
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(
                    containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                ),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text(
                        text = "On-Device Inference Parameters",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                    )

                    Column {
                        Text(
                            text = "Speech Windows: ${brand.defaultNumWindows}",
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        Slider(
                            value = brand.defaultNumWindows.toFloat(),
                            onValueChange = {
                                onUpdateBrand(brand.copy(defaultNumWindows = it.roundToInt().coerceIn(1, 8)))
                            },
                            valueRange = 1f..8f,
                            steps = 6,
                        )
                    }

                    Column {
                        Text(
                            text = "Top-K Candidates: ${brand.defaultTopK}",
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        Slider(
                            value = brand.defaultTopK.toFloat(),
                            onValueChange = {
                                onUpdateBrand(brand.copy(defaultTopK = it.roundToInt().coerceIn(1, 15)))
                            },
                            valueRange = 1f..15f,
                            steps = 13,
                        )
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Reliability Advisories", style = MaterialTheme.typography.bodyLarge)
                            Text(
                                "Flag margin < 25% or Nordic cluster (no / sv / da)",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Switch(
                            checked = brand.showReliabilityWarnings,
                            onCheckedChange = {
                                onUpdateBrand(brand.copy(showReliabilityWarnings = it))
                            },
                        )
                    }
                }
            }
        }
    }
}
