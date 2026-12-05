package com.xeroox.vpn

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Плавающая круглая кнопка поверх других приложений (SYSTEM_ALERT_WINDOW).
 * Меню «Бег» / «Стоп» шлёт команды в WindowHelper.
 */
class FloatingButtonService : Service() {

    companion object {
        private const val CHANNEL_ID = "floating_button"
        private const val NOTIFICATION_ID = 4201

        private const val BUTTON_DP = 56
        private const val MENU_WIDTH_DP = 116
        private const val MENU_GAP_DP = 8
        private const val DRAG_SLOP_DP = 4

        private val ACCENT = 0xFFFF1493.toInt()
        private val STOP_BG = 0xFF2E2E3A.toInt()
        private val MENU_BG = 0xF014141B.toInt()
    }

    private lateinit var windowManager: WindowManager

    private var button: TextView? = null
    private var buttonParams: WindowManager.LayoutParams? = null

    private var menu: LinearLayout? = null
    private var menuParams: WindowManager.LayoutParams? = null

    private var touchDownX = 0f
    private var touchDownY = 0f
    private var dragOriginX = 0
    private var dragOriginY = 0
    private var moved = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager

        // Сервис запускается через startForegroundService, поэтому уведомление
        // должно появиться сразу — иначе система убьёт процесс.
        startForeground(NOTIFICATION_ID, buildNotification())

        if (!Settings.canDrawOverlays(this)) {
            stopSelf()
            return
        }

        menuParams = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
        }

        addFloatingButton()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (button == null && Settings.canDrawOverlays(this)) addFloatingButton()
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        closeMenu()
        button?.let { view ->
            if (view.parent != null) windowManager.removeView(view)
        }
        button = null
        buttonParams = null
        menu = null
        menuParams = null
        super.onDestroy()
    }

    // --- кнопка на экране ---------------------------------------------------

    private fun addFloatingButton() {
        if (button != null) return

        val size = dp(BUTTON_DP)
        val view = TextView(this).apply {
            text = "▶"
            setTextColor(Color.WHITE)
            textSize = 22f
            gravity = Gravity.CENTER
            background = circleBackground(ACCENT)
            elevation = dp(6).toFloat()
            setOnTouchListener(dragListener())
        }

        val params = WindowManager.LayoutParams(
            size,
            size,
            overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = dp(16)
            y = dp(120)
        }

        windowManager.addView(view, params)
        button = view
        buttonParams = params
    }

    /** Тап открывает/закрывает меню, движение — перетаскивает кнопку. */
    private fun dragListener(): View.OnTouchListener {
        return View.OnTouchListener { view, event ->
            val params = buttonParams
            if (params == null) {
                false
            } else {
                when (event.actionMasked) {
                    MotionEvent.ACTION_DOWN -> {
                        touchDownX = event.rawX
                        touchDownY = event.rawY
                        dragOriginX = params.x
                        dragOriginY = params.y
                        moved = false
                        closeMenu()
                        true
                    }

                    MotionEvent.ACTION_MOVE -> {
                        val dx = event.rawX - touchDownX
                        val dy = event.rawY - touchDownY
                        if (!moved && (abs(dx) > dp(DRAG_SLOP_DP) || abs(dy) > dp(DRAG_SLOP_DP))) {
                            moved = true
                        }
                        if (moved) {
                            val metrics = resources.displayMetrics
                            val size = view.width.takeIf { it > 0 } ?: dp(BUTTON_DP)
                            params.x = (dragOriginX + dx).roundToInt()
                                .coerceIn(0, (metrics.widthPixels - size).coerceAtLeast(0))
                            params.y = (dragOriginY + dy).roundToInt()
                                .coerceIn(0, (metrics.heightPixels - size).coerceAtLeast(0))
                            windowManager.updateViewLayout(view, params)
                        }
                        true
                    }

                    MotionEvent.ACTION_UP -> {
                        if (moved) closeMenu() else toggleMenu()
                        true
                    }

                    else -> false
                }
            }
        }
    }

    // --- меню ---------------------------------------------------------------

    private fun toggleMenu() {
        if (menu?.parent != null) closeMenu() else openMenu()
    }

    private fun openMenu() {
        val params = menuParams ?: return
        val view = menu ?: buildMenu().also { menu = it }

        val metrics = resources.displayMetrics
        view.measure(
            View.MeasureSpec.makeMeasureSpec(metrics.widthPixels, View.MeasureSpec.AT_MOST),
            View.MeasureSpec.makeMeasureSpec(metrics.heightPixels, View.MeasureSpec.AT_MOST),
        )

        val anchor = buttonParams ?: return
        val buttonSize = button?.width?.takeIf { it > 0 } ?: dp(BUTTON_DP)
        val gap = dp(MENU_GAP_DP)

        // Справа от кнопки, а если не влезает — слева.
        var x = anchor.x + buttonSize + gap
        if (x + view.measuredWidth > metrics.widthPixels) {
            x = anchor.x - view.measuredWidth - gap
        }
        params.x = x.coerceIn(0, (metrics.widthPixels - view.measuredWidth).coerceAtLeast(0))
        params.y = (anchor.y + buttonSize / 2 - view.measuredHeight / 2)
            .coerceIn(0, (metrics.heightPixels - view.measuredHeight).coerceAtLeast(0))

        if (view.parent == null) {
            windowManager.addView(view, params)
        } else {
            windowManager.updateViewLayout(view, params)
        }
    }

    private fun closeMenu() {
        val view = menu ?: return
        if (view.parent != null) windowManager.removeView(view)
    }

    private fun buildMenu(): LinearLayout {
        val width = dp(MENU_WIDTH_DP)
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = roundedBackground(MENU_BG, dp(16).toFloat())
            setPadding(dp(8), dp(8), dp(8), dp(8))
            elevation = dp(8).toFloat()

            addView(menuButton("Бег", ACCENT, width, 0, WindowHelper.ACTION_START))
            addView(menuButton("Стоп", STOP_BG, width, dp(6), WindowHelper.ACTION_STOP))
        }
    }

    private fun menuButton(
        title: String,
        color: Int,
        width: Int,
        topMargin: Int,
        action: String,
    ): TextView = TextView(this).apply {
        text = title
        setTextColor(Color.WHITE)
        textSize = 15f
        typeface = Typeface.DEFAULT_BOLD
        gravity = Gravity.CENTER
        setPadding(dp(12), dp(10), dp(12), dp(10))
        background = roundedBackground(color, dp(12).toFloat())
        layoutParams = LinearLayout.LayoutParams(
            width,
            LinearLayout.LayoutParams.WRAP_CONTENT,
        ).apply {
            this.topMargin = topMargin
        }
        setOnClickListener {
            sendCommand(action)
            closeMenu()
        }
    }

    /** Команда только своему приложению: приёмник в WindowHelper защищён permission. */
    private fun sendCommand(action: String) {
        val intent = Intent(action)
        intent.setPackage(packageName)
        sendBroadcast(intent)
    }

    // --- мелочи -------------------------------------------------------------

    private fun overlayType(): Int =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).roundToInt()

    private fun circleBackground(color: Int): GradientDrawable = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(color)
        setStroke(dp(2), 0x33FFFFFF)
    }

    private fun roundedBackground(color: Int, radius: Float): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = radius
            setColor(color)
        }

    private fun buildNotification(): Notification {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(
                NotificationChannel(
                    CHANNEL_ID,
                    "Плавающая кнопка",
                    NotificationManager.IMPORTANCE_LOW,
                ),
            )
        }

        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }

        return builder
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle("NT Clear")
            .setContentText("Плавающая кнопка на экране")
            .setOngoing(true)
            .build()
    }
}
