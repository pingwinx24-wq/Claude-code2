package com.meme.roaches

import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.view.Gravity
import android.widget.*

class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val dp = resources.displayMetrics.density
        val view = RoachView(this)

        val counter = TextView(this).apply {
            textSize = 18f; setTypeface(null, Typeface.BOLD)
            setTextColor(Color.WHITE); setBackgroundColor(Color.argb(160, 0, 0, 0))
            setPadding((12 * dp).toInt(), (6 * dp).toInt(), (12 * dp).toInt(), (6 * dp).toInt())
            text = "Тарганів: 0"
        }
        view.onCount = { counter.text = "Тарганів: $it" }

        fun btn(label: String, action: () -> Unit) = Button(this).apply {
            text = label; textSize = 14f; setOnClickListener { action() }
        }
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.argb(160, 0, 0, 0))
            val lp = { LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f) }
            addView(btn("+1 🪳") { view.add(1) }, lp())
            addView(btn("+10 🪳") { view.add(10) }, lp())
            addView(btn("+50 🪳") { view.add(50) }, lp())
            addView(btn("🧹") { view.clearAll() }, lp())
        }

        val root = FrameLayout(this)
        root.addView(view)
        root.addView(counter, FrameLayout.LayoutParams(-2, -2, Gravity.TOP or Gravity.START).apply {
            topMargin = (32 * dp).toInt(); leftMargin = (8 * dp).toInt()
        })
        root.addView(bar, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM))
        setContentView(root)
        view.post { view.add(5) }
    }
}
