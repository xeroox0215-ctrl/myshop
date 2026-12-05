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

        /** Приёмник защищён: команды может слать только это же приложение. */
        const val CONTROL_PERMISSION = "com.xeroox.vpn.permission.CONTROL_AUTOMATION"
    }

    private var isRunning = false
    private var receiverRegistered = false
    private val handler = Handler(Looper.getMainLooper())
    private var swipeDirectionForward = true

    private val swipeDuration = 500L 
    private val walkTime = 3000L     
    private val pauseTime = 2000L    

    private val joystickX = 850f
    private val joystickY = 1600f
    private val swipeDistance = 300f 

    private val runnable = object : Runnable {
        override fun run() {
            if (!isRunning) return
            performWalk()
            handler.postDelayed(this, walkTime + pauseTime)
        }
    }

    /** Слушает «Старт»/«Стоп» от плавающего меню. */
    private val commandReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                ACTION_START -> startAutomation()
                ACTION_STOP -> stopFromCommand()
            }
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        Log.d(TAG, "Сервис подключен")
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
        handler.removeCallbacks(runnable)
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

    /** Старт авто-бега по кнопке «Бег». */
    private fun startAutomation() {
        if (isRunning) return
        isRunning = true
        handler.removeCallbacks(runnable)
        handler.post(runnable)
        Toast.makeText(this, "Авто-бег запущен", Toast.LENGTH_SHORT).show()
    }

    /** Стоп по кнопке: без ухода на домашний экран. */
    private fun stopFromCommand() {
        if (!isRunning) return
        isRunning = false
        handler.removeCallbacks(runnable)
        Toast.makeText(this, "Авто-бег остановлен", Toast.LENGTH_SHORT).show()
    }

    // --- авто-бег -----------------------------------------------------------

    private fun performWalk() {
        if (!isRunning) return

        val endX = joystickX
        val endY = if (swipeDirectionForward) joystickY - swipeDistance else joystickY + swipeDistance

        val path = Path()
        path.moveTo(joystickX, joystickY)
        path.lineTo(endX, endY)

        val gestureBuilder = GestureDescription.Builder()
        gestureBuilder.addStroke(GestureDescription.StrokeDescription(path, 0, swipeDuration))
        val gesture = gestureBuilder.build()

        dispatchGesture(gesture, object : GestureResultCallback() {
            override fun onCompleted(gestureDescription: GestureDescription?) {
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

    private fun stopAutomation() {
        isRunning = false
        handler.removeCallbacks(runnable)
        performGlobalAction(GLOBAL_ACTION_HOME)
        Toast.makeText(this, "Тест завершен", Toast.LENGTH_LONG).show()
    }
}
