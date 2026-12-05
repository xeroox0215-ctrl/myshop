package com.xeroox.vpn

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.animation.ValueAnimator
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.text.InputType
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Плавающая кнопка поверх других приложений (SYSTEM_ALERT_WINDOW).
 * Меню: минуты таймера, «Бег», «Стоп», «Сохранить точку».
 */
class FloatingButtonService : Service() {

    companion object {
        private const val CHANNEL_ID = "floating_button"
        private const val NOTIFICATION_ID = 4201

        private const val BUTTON_DP = 56
        private const val MENU_WIDTH_DP = 148
        private const val MENU_GAP_DP = 8
        private const val DRAG_SLOP_DP = 4
        private const val STOP_CHIP_TOP_DP = 48

        private val ACCENT = 0xFFF2F2F2.toInt()
        private val ACCENT_TEXT = 0xFF14141B.toInt()
        private val STOP_BG = 0xFF2E2E3A.toInt()
        private val CHIP_BG = 0xFF3A3A3A.toInt()
        private val MENU_BG = 0xF00A0A0F.toInt()
        private val INPUT_BG = 0xFF1F1F26.toInt()
        private val GLASS_STROKE = 0x55FFFFFF.toInt()

        private const val DEFAULT_MINUTES = 60
    }

    private lateinit var windowManager: WindowManager

    private var button: TextView? = null
    private var buttonParams: WindowManager.LayoutParams? = null

    private var menu: LinearLayout? = null
    private var menuParams: WindowManager.LayoutParams? = null

    private var minutesInput: EditText? = null

    private var stopChip: TextView? = null
    private var stopParams: WindowManager.LayoutParams? = null

    private var stateReceiverRegistered = false
    private var shimmerAnimator: ValueAnimator? = null

    private var touchDownX = 0f
    private var touchDownY = 0f
    private var dragOriginX = 0
    private var dragOriginY = 0
    private var moved = false

    override fun onBind(intent: Intent?): IBinder? = null

    /** Показывает кнопку или «Стоп» по статусу из WindowHelper. */
    private val stateReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != WindowHelper.ACTION_STATE) return
            if (intent.getBooleanExtra(WindowHelper.EXTRA_RUNNING, false)) {
                showStopChip()
            } else {
                showFloatingButton()
            }
        }
    }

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
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
        }

        stopParams = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            y = dp(STOP_CHIP_TOP_DP)
        }

        registerStateReceiver()
        addFloatingButton()
        startShimmer()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (button == null && stopChip == null && Settings.canDrawOverlays(this)) {
            addFloatingButton()
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        shimmerAnimator?.cancel()
        shimmerAnimator = null
        unregisterStateReceiver()
        hideStopChip()
        hideFloatingButton()
        menu = null
        menuParams = null
        minutesInput = null
        super.onDestroy()
    }

    // --- кнопка на экране ---------------------------------------------------

    private fun addFloatingButton() {
        if (button != null) return

        val size = dp(BUTTON_DP)
        val view = TextView(this).apply {
            text = "▶"
            setTextColor(ACCENT_TEXT)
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
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            // Кнопка возвращается на своё место: иначе после «Стоп» она прыгает
            // в угол и следующий «Бег» свайпает от угла, а не от джойстика.
            val metrics = resources.displayMetrics
            val savedPrefs = getSharedPreferences(WindowHelper.PREFS, MODE_PRIVATE)
            val savedX = savedPrefs.getFloat(WindowHelper.KEY_X, -1f)
            val savedY = savedPrefs.getFloat(WindowHelper.KEY_Y, -1f)
            val defaultX = dp(16)
            val defaultY = dp(120)
            x = if (savedX >= 0f) {
                (savedX - size / 2f).roundToInt()
                    .coerceIn(0, (metrics.widthPixels - size).coerceAtLeast(0))
            } else {
                defaultX
            }
            y = if (savedY >= 0f) {
                (savedY - size / 2f).roundToInt()
                    .coerceIn(0, (metrics.heightPixels - size).coerceAtLeast(0))
            } else {
                defaultY
            }
        }

        windowManager.addView(view, params)
        button = view
        buttonParams = params
    }

    private fun showFloatingButton() {
        if (stopChip != null) hideStopChip()
        addFloatingButton()
    }

    private fun hideFloatingButton() {
        closeMenu()
        val view = button
        if (view != null && view.parent != null) windowManager.removeView(view)
        button = null
        buttonParams = null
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

    // --- окно «Стоп» --------------------------------------------------------

    private fun showStopChip() {
        hideFloatingButton()
        if (stopChip != null) return
        val params = stopParams ?: return

        val view = TextView(this).apply {
            text = "■ Стоп"
            setTextColor(Color.WHITE)
            textSize = 16f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(dp(20), dp(12), dp(20), dp(12))
            background = roundedBackground(CHIP_BG, dp(22).toFloat())
            elevation = dp(8).toFloat()
            setOnClickListener { requestStop() }
        }

        windowManager.addView(view, params)
        stopChip = view
    }

    private fun hideStopChip() {
        val view = stopChip
        if (view != null && view.parent != null) windowManager.removeView(view)
        stopChip = null
    }

    // --- команды ------------------------------------------------------------

    private fun requestStart() {
        val minutes = minutesInput?.text?.toString()?.trim()?.toIntOrNull()
            ?.coerceIn(1, 24 * 60)
            ?: DEFAULT_MINUTES

        // Кнопку ставят на джойстик — её центр и станет точкой свайпа.
        rememberPoint()

        getSharedPreferences(WindowHelper.PREFS, MODE_PRIVATE).edit()
            .putBoolean(WindowHelper.KEY_RUNNING, true)
            .putInt(WindowHelper.KEY_MINUTES, minutes)
            .apply()
        sendCommand(WindowHelper.ACTION_START, minutes)
        closeMenu()
        showStopChip()
        Toast.makeText(this, "Авто-стоп через $minutes мин", Toast.LENGTH_SHORT).show()
    }

    private fun requestStop() {
        // Мгновенный рубильник: даже если broadcast не дойдёт, цикл увидит флаг.
        getSharedPreferences(WindowHelper.PREFS, MODE_PRIVATE).edit()
            .putBoolean(WindowHelper.KEY_RUNNING, false)
            .apply()
        sendCommand(WindowHelper.ACTION_STOP, null)
        showFloatingButton()
    }

    /** Полностью выключает авто-бег и убирает плавающую кнопку/сервис. */
    private fun requestFinish() {
        getSharedPreferences(WindowHelper.PREFS, MODE_PRIVATE).edit()
            .putBoolean(WindowHelper.KEY_RUNNING, false)
            .apply()
        sendCommand(WindowHelper.ACTION_STOP, null)
        hideStopChip()
        hideFloatingButton()
        @Suppress("DEPRECATION")
        stopForeground(true)
        stopSelf()
    }

    /** Запоминает центр плавающей кнопки как точку джойстика (координаты экрана). */
    private fun rememberPoint() {
        val view = button
        val params = buttonParams
        if (view == null || params == null) return
        val size = view.width.takeIf { it > 0 } ?: dp(BUTTON_DP)
        val centerX = params.x + size / 2f
        val centerY = params.y + size / 2f
        getSharedPreferences(WindowHelper.PREFS, MODE_PRIVATE).edit()
            .putFloat(WindowHelper.KEY_X, centerX)
            .putFloat(WindowHelper.KEY_Y, centerY)
            .apply()
        Toast.makeText(this, "Точка: ${centerX.toInt()}, ${centerY.toInt()}", Toast.LENGTH_SHORT).show()
    }

    /** Команда только своему приложению: приёмник в WindowHelper защищён permission. */
    private fun sendCommand(action: String, minutes: Int?) {
        val intent = Intent(action)
        intent.setPackage(packageName)
        if (minutes != null) intent.putExtra(WindowHelper.EXTRA_MINUTES, minutes)
        sendBroadcast(intent)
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
        // Меню снова не забирает фокус, чтобы не блокировать игру.
        menuParams?.let {
            it.flags = it.flags or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
        }
        minutesInput?.clearFocus()
        if (view.parent != null) windowManager.removeView(view)
    }

    private fun buildMenu(): LinearLayout {
        val width = dp(MENU_WIDTH_DP)
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = roundedBackground(MENU_BG, dp(16).toFloat()).apply { setStroke(dp(1), GLASS_STROKE) }
            setPadding(dp(8), dp(8), dp(8), dp(8))
            elevation = dp(8).toFloat()

            val field = minutesInput().also { minutesInput = it }
            addView(field)

            addView(menuButton("Бег", ACCENT, width, dp(6)) { requestStart() })
            addView(menuButton("Стоп", STOP_BG, width, dp(6)) { requestStop() })
            addView(menuButton("Завершить", CHIP_BG, width, dp(6)) { requestFinish() })
        }
    }

    /** Поле минут: на фокус меню становится вводимым, потом снова «прозрачным». */
    private fun minutesInput(): EditText {
        val width = dp(MENU_WIDTH_DP)
        return EditText(this).apply {
            hint = "Минут: $DEFAULT_MINUTES"
            setHintTextColor(0xFF9E9EA8.toInt())
            setTextColor(Color.WHITE)
            textSize = 15f
            gravity = Gravity.CENTER
            inputType = InputType.TYPE_CLASS_NUMBER
            setSingleLine(true)
            setPadding(dp(12), dp(8), dp(12), dp(8))
            background = roundedBackground(INPUT_BG, dp(12).toFloat())
            setText(
                getSharedPreferences(WindowHelper.PREFS, MODE_PRIVATE)
                    .getInt(WindowHelper.KEY_MINUTES, DEFAULT_MINUTES)
                    .toString(),
            )
            layoutParams = LinearLayout.LayoutParams(
                width,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            )
            setOnFocusChangeListener { _, hasFocus ->
                val params = menuParams ?: return@setOnFocusChangeListener
                params.flags = if (hasFocus) {
                    params.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE.inv()
                } else {
                    params.flags or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                }
                menu?.let { windowManager.updateViewLayout(it, params) }
            }
        }
    }

    private fun menuButton(
        title: String,
        color: Int,
        width: Int,
        topMargin: Int,
        onClick: () -> Unit,
    ): TextView = TextView(this).apply {
        text = title
        setTextColor(if (color == ACCENT) ACCENT_TEXT else Color.WHITE)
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
        setOnClickListener { onClick() }
    }

    // --- приёмник статуса ----------------------------------------------------

    private fun registerStateReceiver() {
        if (stateReceiverRegistered) return
        val filter = IntentFilter(WindowHelper.ACTION_STATE)
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(
                    stateReceiver,
                    filter,
                    WindowHelper.CONTROL_PERMISSION,
                    null,
                    Context.RECEIVER_NOT_EXPORTED,
                )
            } else {
                registerReceiver(stateReceiver, filter, WindowHelper.CONTROL_PERMISSION, null)
            }
            stateReceiverRegistered = true
        } catch (e: Exception) {
            // Статус не критичен: кнопки всё равно работают.
        }
    }

    private fun unregisterStateReceiver() {
        if (!stateReceiverRegistered) return
        stateReceiverRegistered = false
        try {
            unregisterReceiver(stateReceiver)
        } catch (e: Exception) {
        }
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

    /** Мягкое «переливание» стеклянной обводки кнопок (ч/б). */
    private fun startShimmer() {
        shimmerAnimator?.cancel()
        val animator = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 1800L
            repeatCount = ValueAnimator.INFINITE
            repeatMode = ValueAnimator.REVERSE
            addUpdateListener { a ->
                val t = a.animatedValue as Float
                val alpha = (0.25f + 0.5f * t)
                val stroke = ((alpha * 255).toInt() shl 24) or 0x00FFFFFF
                button?.background = circleBackground(ACCENT).apply { setStroke(dp(2), stroke) }
                menu?.background = roundedBackground(MENU_BG, dp(16).toFloat()).apply { setStroke(dp(1), stroke) }
                stopChip?.background = roundedBackground(CHIP_BG, dp(22).toFloat()).apply { setStroke(dp(1), stroke) }
            }
        }
        animator.start()
        shimmerAnimator = animator
    }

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
