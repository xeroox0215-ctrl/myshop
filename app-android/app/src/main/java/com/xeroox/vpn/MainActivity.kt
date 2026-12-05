package com.xeroox.vpn

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Android 13+: без разрешения не покажется уведомление «Время вышло».
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 101)
        }

        setContent {
            VpnTheme {
                // Твой основной экран
                VpnScreen()

                // Кнопки внизу: авто-бег и плавающее окно
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(16.dp),
                    contentAlignment = Alignment.BottomCenter
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        StartAutomationButton()
                        FloatingButtonToggle()
                    }
                }
            }
        }
    }
}

@Composable
fun StartAutomationButton() {
    val context = LocalContext.current
    Button(
        onClick = {
            val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
            context.startActivity(intent)
            android.widget.Toast.makeText(context, "Найди 'NT Clear' в списке и включи", android.widget.Toast.LENGTH_LONG).show()
        },
        colors = ButtonDefaults.buttonColors(
            containerColor = Color(0xFFF4F4F4),
            contentColor = Color(0xFF0A0A0A),
        ),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier
            .fillMaxWidth()
            .padding(bottom = 12.dp)
    ) {
        Text(
            text = "Включить авто-бег (Тест)",
            color = Color(0xFF0A0A0A),
            fontSize = 16.sp
        )
    }
}

/**
 * Просит разрешение «Поверх других приложений» и запускает FloatingButtonService.
 * Если разрешение уже выдано — сервис стартует сразу.
 */
@Composable
fun FloatingButtonToggle() {
    val context = LocalContext.current
    Button(
        onClick = {
            if (!Settings.canDrawOverlays(context)) {
                val intent = Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + context.packageName)
                )
                context.startActivity(intent)
                android.widget.Toast.makeText(
                    context,
                    "Разреши «Поверх других приложений» для NT Clear",
                    android.widget.Toast.LENGTH_LONG
                ).show()
            } else {
                context.startForegroundService(
                    Intent(context, FloatingButtonService::class.java)
                )
                android.widget.Toast.makeText(
                    context,
                    "Плавающая кнопка включена",
                    android.widget.Toast.LENGTH_SHORT
                ).show()
            }
        },
        colors = ButtonDefaults.buttonColors(
            containerColor = Color(0x1FFFFFFF),
            contentColor = Color.White,
        ),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, Color(0x2EFFFFFF), RoundedCornerShape(16.dp))
            .padding(bottom = 16.dp)
    ) {
        Text(
            text = "Плавающая кнопка",
            color = Color.White,
            fontSize = 16.sp
        )
    }
}
