package com.xeroox.vpn

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Path
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Toast

class WindowHelper : AccessibilityService() {

    companion object {
        private const val TAG = "WindowHelper"

        /** Команды от плавающей кнопки (FloatingButtonService). */
        const val ACTION_START = "START_AUTOMATION"
        const val ACTION_STOP = "STOP_AUTOMATION"

        /** Обратный статус: оверлей показывает кнопку или «Стоп». */
        const val ACTION_STATE = "AUTOMATION_STATE"
        const val EXTRA_RUNNING = "running"

        /** Приёмник защищён: команды может слать только это же приложение. */
        const val CONTROL_PERMISSION = "com.xeroox.vpn.permission.CONTROL_AUTOMATION"

        /** Общие настройки с точкой джойстика и рубильником запуска. */
        const val PREFS = "nt_clear_overlay"
        const val KEY_RUNNING = "automation_running"
        const val KEY_X = "point_x"
        const val KEY_Y = "point_y"

        private const val DEFAULT_X = 850f
        private const val DEFAULT_Y = 1600f
    }

    private val prefs by lazy { getSharedPreferences(PREFS, MODE_PRIVATE) }

    private var isRunning = false
    private var receiverRegistered = false
    private val handler = Handler(Looper.getMainLooper())
    private var swipeDirectionForward = true

    /** 3 секунды держим палец на джойстике — персонаж бежит. */
    private val swipeDuration = 3000L

    /** Минимальная длина одного цикла бега. */
    private val walkTime = 4000L

    /** Пауза между бегом вперёд и назад. */
    private val pauseTime = 2000L

    /** Ход джойстика до упора, на полную скорость. */
    private val swipeDistance = 600f

    /** Координата джойстика: из SharedPreferences (кнопка «Сохранить точку»). */
    private var joystickX = DEFAULT_X
    private var joystickY = DEFAULT_Y

    private val runnable = object : Runnable {
        override fun run() {
            // Рубильник: даже если broadcast «Стоп» не дошёл, цикл остановится сам.
            if (!isRunning || !prefs.getBoolean(KEY_RUNNING, true)) {
                stopFromCommand(announce = false)
                return
            }
            performWalk()
            // Свайп длится swipeDuration, потом пауза: дальше — в обратную сторону.
            handler.postDelayed(this, maxOf(walkTime, swipeDuration + pauseTime))
        }
    }

    /** Слушает «Старт»/«Стоп» от плавающего меню. */
    private val commandReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                ACTION_START -> startAutomation()
                ACTION_STOP -> stopFromCommand(announce = true)
            }
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        Log.d(TAG, "Сервис подключен")
        receiverRegistered = false
        isRunning = false
        handler.removeCallbacks(runnable)
        registerCommandReceiver()
        Toast.makeText(this, "NT Clear: управляй кнопками «Бег» и «Стоп»", Toast.LENGTH_SHORT).show()
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return

        val rootNode = rootInActiveWindow ?: return
        val allText = extractTextFromNode(rootNode)

        Log.d(TAG, "Текст на экране: $allText")

        val lowerText = allText.lowercase()
        if (lowerText.contains("кд") && (lowerText.contains("прошло") || lowerText.contains("новичок"))) {
            Log.d(TAG, "Условие выполнено! Завершаем тест.")
            stopAutomation()
        }
    }

    override fun onInterrupt() {
        isRunning = false
        handler.removeCallbacks(runnable)
    }

    override fun onDestroy() {
        unregisterCommandReceiver()
        super.onDestroy()
        isRunning = false
        handler.removeCallbacksAndMessages(null)
    }

    // --- команды от плавающей кнопки ---------------------------------------

    private fun registerCommandReceiver() {
        if (receiverRegistered) return
        val filter = IntentFilter().apply {
            addAction(ACTION_START)
            addAction(ACTION_STOP)
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(
                    commandReceiver,
                    filter,
                    CONTROL_PERMISSION,
                    null,
                    Context.RECEIVER_NOT_EXPORTED,
                )
            } else {
                registerReceiver(commandReceiver, filter, CONTROL_PERMISSION, null)
            }
            receiverRegistered = true
        } catch (e: Exception) {
            Log.e(TAG, "Не удалось подписаться на команды: ${e.message}")
        }
    }

    private fun unregisterCommandReceiver() {
        if (!receiverRegistered) return
        receiverRegistered = false
        try {
            unregisterReceiver(commandReceiver)
        } catch (e: Exception) {
            Log.e(TAG, "Не удалось отписаться от команд: ${e.message}")
        }
    }

    /** Читает сохранённую точку; дефолт — если ещё не сохраняли. */
    private fun loadPointFromPrefs() {
        joystickX = prefs.getFloat(KEY_X, DEFAULT_X)
        joystickY = prefs.getFloat(KEY_Y, DEFAULT_Y)
    }

    /** Старт авто-бега по кнопке «Бег». */
    private fun startAutomation() {
        prefs.edit().putBoolean(KEY_RUNNING, true).apply()
        loadPointFromPrefs()
        if (isRunning) {
            broadcastState()
            return
        }
        isRunning = true
        handler.removeCallbacks(runnable)
        handler.post(runnable)
        broadcastState()
        Toast.makeText(this, "Авто-бег запущен", Toast.LENGTH_SHORT).show()
    }

    /** Стоп по кнопке: всегда гасит цикл, даже если он «не был запущен». */
    private fun stopFromCommand(announce: Boolean) {
        prefs.edit().putBoolean(KEY_RUNNING, false).apply()
        val wasRunning = isRunning
        isRunning = false
        handler.removeCallbacksAndMessages(null)
        broadcastState()
        if (announce && wasRunning) {
            Toast.makeText(this, "Авто-бег остановлен", Toast.LENGTH_SHORT).show()
        }
    }

    /** Сообщает оверлею, показывать кнопку или «Стоп». */
    private fun broadcastState() {
        val intent = Intent(ACTION_STATE)
        intent.setPackage(packageName)
        intent.putExtra(EXTRA_RUNNING, isRunning)
        sendBroadcast(intent)
    }

    // --- авто-бег: строго вертикально, туда-обратно -------------------------

    private fun performWalk() {
        if (!isRunning) return

        // X не меняется: вперёд — вверх на swipeDistance, назад — вниз на столько же.
        val endY = if (swipeDirectionForward) {
            joystickY - swipeDistance
        } else {
            joystickY + swipeDistance
        }

        val path = Path().apply {
            moveTo(joystickX, joystickY)
            lineTo(joystickX, endY)
        }

        val gesture = GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0, swipeDuration))
            .build()

        dispatchGesture(gesture, object : GestureResultCallback() {
            override fun onCompleted(gestureDescription: GestureDescription?) {
                // Следующий свайп — в обратную сторону (туда-обратно).
                swipeDirectionForward = !swipeDirectionForward
            }
        }, null)
    }

    private fun extractTextFromNode(node: AccessibilityNodeInfo?): String {
        if (node == null) return ""
        val textBuilder = StringBuilder()
        if (node.text != null) textBuilder.append(node.text).append(" ")
        if (node.contentDescription != null) textBuilder.append(node.contentDescription).append(" ")
        for (i in 0 until node.childCount) {
            val child = node.getChild(i)
            textBuilder.append(extractTextFromNode(child))
        }
        return textBuilder.toString()
    }

    /** Остановка по игровому условию: гасим и уходим на домашний экран. */
    private fun stopAutomation() {
        prefs.edit().putBoolean(KEY_RUNNING, false).apply()
        isRunning = false
        handler.removeCallbacksAndMessages(null)
        broadcastState()
        performGlobalAction(GLOBAL_ACTION_HOME)
        Toast.makeText(this, "Тест завершен", Toast.LENGTH_LONG).show()
    }
}
