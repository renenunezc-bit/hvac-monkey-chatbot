package com.family.unicornalarm

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Handler
import android.os.Looper

/** Plays the alarm on the ALARM audio stream with a gentle fade-in. */
object AlarmSound {
    private var player: MediaPlayer? = null
    private val handler = Handler(Looper.getMainLooper())

    var ringing = false
        private set

    /** Called when the alarm stops by itself after the time limit. */
    var onAutoStop: (() -> Unit)? = null

    fun start(ctx: Context, isAlarm: Boolean) {
        stop()
        val settings = AlarmScheduler.settings(ctx)
        val volumePct = settings.optInt("volume", 80).coerceIn(10, 100)
        val rampSec = settings.optInt("rampSec", 30).coerceIn(0, 120)
        val useCustom = settings.optString("sound", "chime") == "custom"
        val customUri = AlarmScheduler.prefs(ctx).getString(AlarmScheduler.KEY_SOUND_URI, null)

        val audio = ctx.getSystemService(AudioManager::class.java)
        audio?.let {
            val max = it.getStreamMaxVolume(AudioManager.STREAM_ALARM)
            it.setStreamVolume(AudioManager.STREAM_ALARM, (max * volumePct / 100).coerceAtLeast(1), 0)
        }

        val mp = MediaPlayer()
        mp.setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build()
        )
        val loaded = useCustom && customUri != null && try {
            mp.setDataSource(ctx, Uri.parse(customUri)); true
        } catch (e: Exception) {
            mp.reset(); false
        }
        if (!loaded) {
            mp.setAudioAttributes(
                AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build()
            )
            ctx.resources.openRawResourceFd(R.raw.chime).use { afd ->
                mp.setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
            }
        }
        mp.isLooping = true
        try {
            mp.prepare()
        } catch (e: Exception) {
            mp.release()
            return
        }
        player = mp
        ringing = isAlarm

        // Fade in from quiet to full over rampSec seconds.
        val steps = (rampSec * 2).coerceAtLeast(1)
        var step = 0
        mp.setVolume(if (rampSec == 0) 1f else 0.05f, if (rampSec == 0) 1f else 0.05f)
        mp.start()
        if (rampSec > 0) {
            handler.post(object : Runnable {
                override fun run() {
                    val p = player ?: return
                    step++
                    val v = (0.05f + 0.95f * step / steps).coerceAtMost(1f)
                    p.setVolume(v, v)
                    if (step < steps) handler.postDelayed(this, 500)
                }
            })
        }
        // Safety limit: alarm rings for 10 minutes max, previews for 12 seconds.
        handler.postDelayed({
            val wasRinging = ringing
            stop()
            if (wasRinging) onAutoStop?.invoke()
        }, if (isAlarm) 10 * 60_000L else 12_000L)
    }

    fun stop() {
        handler.removeCallbacksAndMessages(null)
        player?.let {
            try { it.stop() } catch (_: Exception) { }
            it.release()
        }
        player = null
        ringing = false
    }
}
