package com.xeroox.vpn

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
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
import kotlin.math.abs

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

        /** Общие настройки с точкой джойстика, рубильником и таймером. */
        const val PREFS = "nt_clear_overlay"
        const val KEY_RUNNING = "automation_running"
        const val KEY_X = "point_x"
        const val KEY_Y = "point_y"

        /** Авто-стоп по таймеру: минуты из поля ввода меню. */
        const val EXTRA_MINUTES = "minutes"
        const val KEY_MINUTES = "timer_minutes"
        private const val DEFAULT_MINUTES = 60

        private const val TIMER_CHANNEL_ID = "automation_timer"
        private const val TIMER_NOTIFICATION_ID = 4202

        /**
         * Центр базы джойстика Minecraft. База закреплена и не видна, пока её не
         * коснёшься, поэтому кнопку на неё не поставить — свайпаем прямо отсюда.
         */
        private const val BASE_X_FRACTION = 0.16f
        private const val BASE_Y_FRACTION = 0.49f
    }

    private val prefs by lazy { getSharedPreferences(PREFS, MODE_PRIVATE) }

    private var isRunning = false
    private var receiverRegistered = false
    private val handler = Handler(Looper.getMainLooper())
    private var swipeDirectionForward = true

    /** Держим палец на джойстике 5 секунд — персонаж бежит вперёд 5 с. */
    private val forwardDuration = 5000L

    /** Назад идём дольше, чтобы выйти из стены/ямки. */
    private val backwardDuration = 6500L

    /** Длина одного прохода; следующий стартует почти без паузы. */
    private val walkTime = 6500L

    /** Короткий зазор, чтобы джойстик отпустился перед обратным свайпом. */
    private val pauseTime = 500L

    /** Ход джойстика: полное отклонение, X при этом не меняется. */
    private val forwardDistance = 300f
    private val backwardDistance = 400f

    /** Координата джойстика: центр плавающей кнопки, поставленной на джойстик. */
    private var joystickX = 0f
    private var joystickY = 0f

    private val runnable = object : Runnable {
        override fun run() {
            // Рубильник: даже если broadcast «Стоп» не дошёл, цикл остановится сам.
            if (!isRunning || !prefs.getBoolean(KEY_RUNNING, true)) {
                stopFromCommand(announce = false)
                return
            }
            performWalk()
            // Свайп длится 5 с, потом короткий зазор: дальше — в обратную сторону.
            handler.postDelayed(this, walkTime + pauseTime)
        }
    }

    /** Авто-стоп по таймеру: гасит бег, сворачивает игру и показывает уведомление. */
    private val timerRunnable = object : Runnable {
        override fun run() {
            Log.d(TAG, "Время вышло — останавливаем авто-бег")
            stopByTimer()
        }
    }

    /** Слушает «Старт»/«Стоп» от плавающего меню. */
    private val commandReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                ACTION_START -> {
                    intent?.let {
                        saveTimerMinutes(it.getIntExtra(EXTRA_MINUTES, 0))
                    }
                    startAutomation()
                }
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
        handler.removeCallbacks(timerRunnable)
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
        handler.removeCallbacks(timerRunnable)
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

    /**
     * Берёт центр базы джойстика, а не центр кнопки: у Bedrock база закреплена,
     * и если тянуть от кнопки, вектор уходит влево. Держим точку внутри экрана —
     * жест за границей экрана уходит в шторку и не двигает игрока.
     */
    private fun loadPointFromScreen() {
        val metrics = resources.displayMetrics
        val width = metrics.widthPixels.toFloat()
        val height = metrics.heightPixels.toFloat()
        val marginX = metrics.density * 32f
        val marginY = metrics.density * 48f
        val prefs = getSharedPreferences(PREFS, MODE_PRIVATE)
        val savedX = prefs.getFloat(KEY_X, -1f)
        val savedY = prefs.getFloat(KEY_Y, -1f)
        // Если пользователь уже поставил кнопку на джойстик (drag + «Бег»),
        // берём эту точку: она точнее фиксированных долей, особенно на планшетах.
        if (savedX >= 0f && savedY >= 0f) {
            joystickX = savedX.coerceIn(marginX, (width - marginX).coerceAtLeast(marginX))
            joystickY = savedY.coerceIn(marginY, (height - marginY).coerceAtLeast(marginY))
        } else {
            // Доли подобраны под телефон; на планшетах (более квадратный экран)
            // джойстик сидит ближе к левому краю и чуть ниже.
            val aspect = width / height.coerceAtLeast(1f)
            val fracX = if (aspect < 1.5f) 0.12f else BASE_X_FRACTION
            val fracY = if (aspect < 1.5f) 0.55f else BASE_Y_FRACTION
            joystickX = (width * fracX).coerceIn(marginX, (width - marginX).coerceAtLeast(marginX))
            joystickY = (height * fracY).coerceIn(marginY, (height - marginY).coerceAtLeast(marginY))
        }
        Log.d(TAG, "Точка джойстика: $joystickX, $joystickY (экран $width x $height)")
    }

    /** Сохраняет минуты таймера; 0 или мусор — оставляем прежнее значение. */
    private fun saveTimerMinutes(minutes: Int) {
        val value = minutes.coerceIn(1, 24 * 60)
        if (minutes > 0) {
            prefs.edit().putInt(KEY_MINUTES, value).apply()
        }
    }

    private fun timerMinutes(): Int =
        prefs.getInt(KEY_MINUTES, DEFAULT_MINUTES).coerceIn(1, 24 * 60)

    /** Старт авто-бега по кнопке «Бег». */
    private fun startAutomation() {
        prefs.edit().putBoolean(KEY_RUNNING, true).apply()
        loadPointFromScreen()
        swipeDirectionForward = true
        Toast.makeText(this, "Свайп из: ${joystickX.toInt()}, ${joystickY.toInt()}", Toast.LENGTH_LONG).show()
        if (isRunning) {
            broadcastState()
            return
        }
        isRunning = true
        handler.removeCallbacks(runnable)
        handler.post(runnable)
        broadcastState()

        val minutes = timerMinutes()
        handler.removeCallbacks(timerRunnable)
        handler.postDelayed(timerRunnable, minutes * 60_000L)
        Log.d(TAG, "Авто-стоп через $minutes мин")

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

    /** Время вышло: стоп, «Домой», уведомление со звуком. */
    private fun stopByTimer() {
        prefs.edit().putBoolean(KEY_RUNNING, false).apply()
        isRunning = false
        handler.removeCallbacksAndMessages(null)
        broadcastState()
        performGlobalAction(GLOBAL_ACTION_HOME)
        showTimerNotification()
    }

    /** Пуш-уведомление «Время вышло! Смените аккаунт» (звук — канал IMPORTANCE_HIGH). */
    private fun showTimerNotification() {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(
                NotificationChannel(
                    TIMER_CHANNEL_ID,
                    "Авто-стоп по таймеру",
                    NotificationManager.IMPORTANCE_HIGH,
                ),
            )
        }

        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, TIMER_CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }

        manager.notify(
            TIMER_NOTIFICATION_ID,
            builder
                .setSmallIcon(android.R.drawable.ic_dialog_alert)
                .setContentTitle("Время вышло!")
                .setContentText("Смените аккаунт")
                .setAutoCancel(true)
                .build(),
        )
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

        // Если сверху шторка, лаунчер или другое приложение — свайп не шлём:
        // иначе жест попадает в системный UI и открывает шторку.
        if (!isGameInForeground()) return

        // Оба прохода — строго по вертикали от центра базы: X не меняется,
        // поэтому персонаж не уводит ни влево, ни вправо.
        val metrics = resources.displayMetrics
        val height = metrics.heightPixels.toFloat()
        val width = metrics.widthPixels.toFloat()
        val margin = metrics.density * 24f
        val marginX = metrics.density * 32f
        val distance = if (swipeDirectionForward) forwardDistance else backwardDistance
        val duration = if (swipeDirectionForward) forwardDuration else backwardDuration
        val endY = if (swipeDirectionForward) {
            (joystickY - distance).coerceAtLeast(margin)
        } else {
            (joystickY + distance).coerceAtMost(height - margin)
        }
        if (abs(endY - joystickY) < metrics.density * 16f) return
        // Назад джойстик чуть уводит влево — компенсируем малым сдвигом вправо.
        val endX = if (swipeDirectionForward) {
            joystickX
        } else {
            (joystickX + metrics.density * 12f).coerceIn(marginX, (width - marginX).coerceAtLeast(marginX))
        }

        val path = Path().apply {
            moveTo(joystickX, joystickY)
            lineTo(endX, endY)
        }

        val gesture = GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0, duration))
            .build()

        dispatchGesture(gesture, object : GestureResultCallback() {
            override fun onCompleted(gestureDescription: GestureDescription?) {
                // Следующий свайп — в обратную сторону (туда-обратно).
                swipeDirectionForward = !swipeDirectionForward
            }
        }, null)
    }

    /**
     * true — можно свайпать. Игра часто не отдаёт дерево (root == null), поэтому
     * null или неизвестный пакет не блокируем, а шторку и лаунчер пропускаем.
     */
    private fun isGameInForeground(): Boolean {
        val root = rootInActiveWindow ?: return true
        val pkg = root.packageName?.toString() ?: return true
        return when {
            pkg.startsWith("com.mojang.") -> true
            pkg == packageName -> true
            pkg == "com.android.systemui" -> false
            pkg.contains("launcher", ignoreCase = true) -> false
            else -> true
        }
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
