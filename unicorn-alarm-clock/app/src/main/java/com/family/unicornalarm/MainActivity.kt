package com.family.unicornalarm

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.provider.Settings
import android.speech.tts.TextToSpeech
import android.util.Base64
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject
import java.io.File
import java.util.Locale

/**
 * Full-screen clock. The look and feel lives in assets/clock (HTML/CSS/JS);
 * this activity hosts it and provides alarms, sound and brightness.
 */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private var tts: TextToSpeech? = null
    private var ttsReady = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
        }

        WebView.setWebContentsDebuggingEnabled(true)
        web = WebView(this)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.mediaPlaybackRequiresUserGesture = false
        web.setBackgroundColor(0xFFFF9CCF.toInt())
        web.addJavascriptInterface(Bridge(), "Android")
        setContentView(web)
        web.loadUrl("file:///android_asset/clock/index.html")

        tts = TextToSpeech(this) { status ->
            ttsReady = status == TextToSpeech.SUCCESS
            if (ttsReady) {
                tts?.language = Locale.getDefault()
                tts?.setPitch(1.15f)
                tts?.setSpeechRate(0.95f)
            }
        }

        AlarmSound.onAutoStop = { js("window.onAlarmStopped && window.onAlarmStopped()") }
        AlarmScheduler.schedule(this)
        handleIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIntent(intent)
    }

    private fun handleIntent(intent: Intent?) {
        if (intent?.action == AlarmScheduler.ACTION_RING) {
            intent.action = null
            ring()
        }
    }

    private fun ring() {
        AlarmScheduler.clearSnooze(this)
        AlarmSound.start(this, isAlarm = true)
        AlarmScheduler.schedule(this) // line up tomorrow's alarm right away
        setBrightness(1f)
        js("window.onAlarmRing && window.onAlarmRing()")
    }

    override fun onDestroy() {
        tts?.shutdown()
        super.onDestroy()
    }

    override fun onResume() {
        super.onResume()
        hideSystemBars()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    @Suppress("DEPRECATION")
    private fun hideSystemBars() {
        window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            or View.SYSTEM_UI_FLAG_FULLSCREEN
            or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN)
    }

    @Deprecated("Kiosk clock: the back button does nothing")
    override fun onBackPressed() { /* stay on the clock */ }

    private fun js(code: String) = runOnUiThread { web.evaluateJavascript(code, null) }

    private fun setBrightness(value: Float) = runOnUiThread {
        val lp = window.attributes
        lp.screenBrightness = value.coerceIn(0.01f, 1f)
        window.attributes = lp
    }

    @Deprecated("Simple activity result is fine for this app")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (resultCode != RESULT_OK) return
        val uri: Uri = data?.data ?: return
        if (requestCode == PICK_PICTURE) {
            Thread {
                if (savePicture(uri)) js("window.onPicturePicked && window.onPicturePicked()")
            }.start()
            return
        }
        if (requestCode != PICK_SOUND) return
        try {
            contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        } catch (_: SecurityException) { }
        AlarmScheduler.prefs(this).edit().putString(AlarmScheduler.KEY_SOUND_URI, uri.toString()).apply()
        var name = "song"
        contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) name = c.getString(0) ?: name
        }
        js("window.onSoundPicked && window.onSoundPicked(${JSONObject.quote(name)})")
    }

    private fun pictureFile() = File(filesDir, "picture.jpg")

    /** Shrinks the chosen picture to at most 800px and keeps a private copy. */
    private fun savePicture(uri: Uri): Boolean = try {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= 800) sample *= 2
        val bmp = contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
        } ?: throw IllegalStateException("unreadable image")
        val scale = minOf(1f, 800f / maxOf(bmp.width, bmp.height))
        val out = Bitmap.createScaledBitmap(bmp, (bmp.width * scale).toInt().coerceAtLeast(1), (bmp.height * scale).toInt().coerceAtLeast(1), true)
        pictureFile().outputStream().use { out.compress(Bitmap.CompressFormat.JPEG, 88, it) }
        true
    } catch (e: Exception) {
        false
    }

    /** Methods callable from JavaScript as window.Android.xxx(). */
    inner class Bridge {
        @JavascriptInterface fun getSettings(): String? = AlarmScheduler.settingsJson(this@MainActivity)
        @JavascriptInterface fun saveSettings(json: String) = AlarmScheduler.saveSettings(this@MainActivity, json)
        @JavascriptInterface fun getNextAlarm(): String = (AlarmScheduler.nextAlarm(this@MainActivity) ?: 0L).toString()
        @JavascriptInterface fun isRinging(): Boolean = AlarmSound.ringing
        @JavascriptInterface fun setBrightness(value: Float) = this@MainActivity.setBrightness(value)

        @JavascriptInterface fun stopAlarm() = runOnUiThread {
            AlarmSound.stop()
            AlarmScheduler.clearSnooze(this@MainActivity)
            AlarmScheduler.schedule(this@MainActivity)
        }

        @JavascriptInterface fun snooze() = runOnUiThread {
            AlarmSound.stop()
            AlarmScheduler.snooze(this@MainActivity)
        }

        @JavascriptInterface fun getState(): String? = AlarmScheduler.prefs(this@MainActivity).getString("state", null)

        @JavascriptInterface fun saveState(json: String) {
            AlarmScheduler.prefs(this@MainActivity).edit().putString("state", json).apply()
        }

        /** Talking clock: speaks over the alarm sound if it is still playing. */
        @JavascriptInterface fun speak(text: String) = runOnUiThread {
            if (ttsReady) tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "clock")
        }

        @JavascriptInterface fun getPicture(): String {
            val f = pictureFile()
            if (!f.exists()) return ""
            return "data:image/jpeg;base64," + Base64.encodeToString(f.readBytes(), Base64.NO_WRAP)
        }

        @JavascriptInterface fun pickPicture() = runOnUiThread {
            val i = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
            @Suppress("DEPRECATION")
            startActivityForResult(i, PICK_PICTURE)
        }

        @JavascriptInterface fun testAlarm() = runOnUiThread { ring() }
        @JavascriptInterface fun previewSound() = runOnUiThread { AlarmSound.start(this@MainActivity, isAlarm = false) }
        @JavascriptInterface fun stopPreview() = runOnUiThread { if (!AlarmSound.ringing) AlarmSound.stop() }

        @JavascriptInterface fun pickSound() = runOnUiThread {
            val i = Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("audio/*")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
            @Suppress("DEPRECATION")
            startActivityForResult(i, PICK_SOUND)
        }

        @JavascriptInterface fun openAndroidSettings() = runOnUiThread {
            startActivity(Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }

    companion object {
        private const val PICK_SOUND = 42
        private const val PICK_PICTURE = 43
    }
}
