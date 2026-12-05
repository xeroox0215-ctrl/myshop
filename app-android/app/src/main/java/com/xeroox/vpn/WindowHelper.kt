package com.xeroox.vpn

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.util.Log
import android.widget.Toast

class WindowHelper : AccessibilityService() {

    private val TAG = "WindowHelper"
    private var isRunning = false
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

    override fun onServiceConnected() {
        super.onServiceConnected()
        Log.d(TAG, "Сервис подключен")
        Toast.makeText(this, "Утилита тестирования запущена", Toast.LENGTH_SHORT).show()
        isRunning = true
        handler.post(runnable)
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
        super.onDestroy()
        isRunning = false
        handler.removeCallbacks(runnable)
    }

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
