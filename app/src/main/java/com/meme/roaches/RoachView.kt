package com.meme.roaches

import android.content.Context
import android.graphics.*
import android.view.MotionEvent
import android.view.View
import kotlin.math.*
import kotlin.random.Random

class Roach(var x: Float, var y: Float, var angle: Float, val size: Float) {
    var speed = 120f + Random.nextFloat() * 220f   // px/s
    var phase = Random.nextFloat() * 6.28f
    var turn = 0f
    var turnTimer = 0f
    var pause = 0f
}

class RoachView(ctx: Context) : View(ctx) {
    val roaches = ArrayList<Roach>()
    private val splats = ArrayList<Triple<Float, Float, Long>>()
    var onCount: ((Int) -> Unit)? = null
    private var last = 0L
    private val dp = resources.displayMetrics.density

    private val body = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(92, 52, 20) }
    private val shine = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(120, 200, 140, 80) }
    private val head = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(45, 25, 10) }
    private val leg = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.rgb(40, 22, 8); style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND
    }
    private val splat = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(200, 150, 160, 40) }
    private val floor = Paint().apply { color = Color.rgb(222, 205, 170) }
    private val tile = Paint().apply { color = Color.argb(40, 0, 0, 0); strokeWidth = 2f }

    fun add(n: Int) {
        for (i in 0 until n) {
            val edge = Random.nextInt(4)
            val w = width.toFloat().coerceAtLeast(1f); val h = height.toFloat().coerceAtLeast(1f)
            val (x, y) = when (edge) {
                0 -> Random.nextFloat() * w to 0f
                1 -> Random.nextFloat() * w to h
                2 -> 0f to Random.nextFloat() * h
                else -> w to Random.nextFloat() * h
            }
            val a = atan2(h / 2 - y, w / 2 - x) + (Random.nextFloat() - 0.5f)
            roaches.add(Roach(x, y, a, (14f + Random.nextFloat() * 14f) * dp))
        }
        onCount?.invoke(roaches.size)
    }

    fun clearAll() { roaches.clear(); splats.clear(); onCount?.invoke(0) }

    override fun onTouchEvent(e: MotionEvent): Boolean {
        if (e.action == MotionEvent.ACTION_DOWN) {
            val it = roaches.iterator()
            var hit = false
            while (it.hasNext()) {
                val r = it.next()
                if (hypot(r.x - e.x, r.y - e.y) < r.size * 1.6f) {
                    splats.add(Triple(r.x, r.y, System.currentTimeMillis()))
                    it.remove(); hit = true
                }
            }
            if (hit) onCount?.invoke(roaches.size)
            // решта тікають
            for (r in roaches) if (hypot(r.x - e.x, r.y - e.y) < 200 * dp) {
                r.angle = atan2(r.y - e.y, r.x - e.x); r.speed = 400f + Random.nextFloat() * 200f; r.pause = 0f
            }
            return true
        }
        return super.onTouchEvent(e)
    }

    private fun step(dt: Float) {
        val w = width.toFloat(); val h = height.toFloat()
        for (r in roaches) {
            if (r.pause > 0) { r.pause -= dt; continue }
            r.turnTimer -= dt
            if (r.turnTimer <= 0) {
                r.turn = (Random.nextFloat() - 0.5f) * 4f
                r.turnTimer = 0.2f + Random.nextFloat() * 0.8f
                if (Random.nextInt(12) == 0) r.pause = 0.3f + Random.nextFloat() * 0.8f
                r.speed = 120f + Random.nextFloat() * 220f
            }
            r.angle += r.turn * dt
            r.x += cos(r.angle) * r.speed * dt
            r.y += sin(r.angle) * r.speed * dt
            r.phase += r.speed * dt / r.size * 1.6f
            val m = r.size
            if (r.x < m) { r.x = m; r.angle = PI.toFloat() - r.angle }
            if (r.x > w - m) { r.x = w - m; r.angle = PI.toFloat() - r.angle }
            if (r.y < m) { r.y = m; r.angle = -r.angle }
            if (r.y > h - m) { r.y = h - m; r.angle = -r.angle }
        }
    }

    override fun onDraw(c: Canvas) {
        val now = System.nanoTime()
        val dt = if (last == 0L) 0.016f else ((now - last) / 1e9f).coerceAtMost(0.05f)
        last = now
        step(dt)

        c.drawRect(0f, 0f, width.toFloat(), height.toFloat(), floor)
        val t = 90 * dp
        var gx = 0f; while (gx < width) { c.drawLine(gx, 0f, gx, height.toFloat(), tile); gx += t }
        var gy = 0f; while (gy < height) { c.drawLine(0f, gy, width.toFloat(), gy, tile); gy += t }

        val tm = System.currentTimeMillis()
        splats.removeAll { tm - it.third > 6000 }
        for ((x, y, _) in splats) {
            c.drawCircle(x, y, 16 * dp, splat)
            for (i in 0 until 7) {
                val a = i * 0.9f
                c.drawCircle(x + cos(a) * 22 * dp, y + sin(a) * 22 * dp, (3 + i % 3) * dp, splat)
            }
        }
        for (r in roaches) drawRoach(c, r)
        invalidate()
    }

    private fun drawRoach(c: Canvas, r: Roach) {
        val s = r.size
        c.save()
        c.translate(r.x, r.y)
        c.rotate(Math.toDegrees(r.angle.toDouble()).toFloat())   // +x = вперед
        leg.strokeWidth = s * 0.09f
        val moving = r.pause <= 0
        for (i in 0 until 3) {
            val lx = s * (0.25f - i * 0.3f)
            for (side in intArrayOf(-1, 1)) {
                val sw = if (moving) sin(r.phase + i * 2.1f + if (side > 0) 3.14f else 0f) * s * 0.25f else 0f
                c.drawLine(lx, 0f, lx + sw, side * s * 0.8f, leg)
                c.drawLine(lx + sw, side * s * 0.8f, lx + sw + s * 0.15f, side * s * 1.0f, leg)
            }
        }
        // вуса
        val w = sin(r.phase * 0.7f) * s * 0.2f
        for (side in intArrayOf(-1, 1)) {
            val p = Path()
            p.moveTo(s * 0.8f, side * s * 0.1f)
            p.quadTo(s * 1.4f, side * (s * 0.4f + w), s * 1.9f, side * (s * 0.9f - w))
            c.drawPath(p, leg.apply { strokeWidth = s * 0.05f; style = Paint.Style.STROKE })
        }
        c.drawOval(RectF(-s, -s * 0.5f, s * 0.8f, s * 0.5f), body)
        c.drawOval(RectF(-s * 0.7f, -s * 0.35f, s * 0.3f, -s * 0.05f), shine)
        c.drawLine(-s * 0.8f, 0f, s * 0.5f, 0f, leg.apply { strokeWidth = s * 0.06f })
        c.drawCircle(s * 0.85f, 0f, s * 0.33f, head)
        c.restore()
    }
}
