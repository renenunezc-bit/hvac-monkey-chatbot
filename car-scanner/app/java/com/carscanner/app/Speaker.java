package com.carscanner.app;

import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.net.Uri;
import android.util.Base64;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * Makes the phone treat the engine sound like music, so Android Auto sends it to the car.
 * With carPath on, the sound itself is also played here, as an ordinary music stream,
 * instead of by the web view.
 */
class Speaker implements AudioManager.OnAudioFocusChangeListener {
    interface Listener { void onSpeaker(String type, String data); }

    private final Context context;
    private final AudioManager manager;
    private final Listener listener;
    private AudioTrack track;
    private boolean on;

    Speaker(Context context, Listener listener) {
        this.context = context; this.listener = listener;
        manager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
    }

    /** True while the phone is showing Android Auto on a car screen. */
    boolean androidAuto() {
        Cursor c = null;
        try {
            c = context.getContentResolver().query(Uri.parse("content://androidx.car.app.connection"),
                    new String[] {"CarConnectionState"}, null, null, null);
            if (c == null || !c.moveToNext()) return false;
            int column = c.getColumnIndex("CarConnectionState");
            return column >= 0 && c.getInt(column) == 2;
        } catch (RuntimeException e) {
            return false; // Android Auto isn't installed or won't say
        } finally {
            if (c != null) c.close();
        }
    }

    synchronized void start(boolean carPath, int rate) {
        closeTrack();
        if (!on) {
            int got = manager.requestAudioFocus(this, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
            on = true;
            listener.onSpeaker("log", "Music focus " + (got == AudioManager.AUDIOFOCUS_REQUEST_GRANTED ? "granted" : "refused"));
            try { context.startService(new Intent(context, SoundService.class)); } catch (RuntimeException e) {
                listener.onSpeaker("log", "Background sound not available: " + e.getMessage());
            }
        }
        listener.onSpeaker("log", "Sound path " + (carPath ? "car" : "phone") + ", Android Auto " + (androidAuto() ? "connected" : "not connected")
                + ", volume " + manager.getStreamVolume(AudioManager.STREAM_MUSIC) + "/" + manager.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        if (!carPath) return;
        int smallest = AudioTrack.getMinBufferSize(rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        int bytes = Math.max(smallest, rate / 4 * 2); // a quarter second, to ride out short delays
        try {
            track = new AudioTrack(
                    new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build(),
                    new AudioFormat.Builder().setSampleRate(rate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build(),
                    bytes, AudioTrack.MODE_STREAM, AudioManager.AUDIO_SESSION_ID_GENERATE);
            track.play();
        } catch (RuntimeException e) {
            closeTrack();
            listener.onSpeaker("log", "Car sound path failed: " + e.getMessage());
        }
    }

    /** 16-bit samples from the sound engine. Never waits: if the buffer is full the extra is dropped, so lag can't build up. */
    synchronized void write(String base64) {
        if (track == null) return;
        byte[] bytes = Base64.decode(base64, Base64.NO_WRAP);
        short[] samples = new short[bytes.length / 2];
        ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(samples);
        int wrote = track.write(samples, 0, samples.length, AudioTrack.WRITE_NON_BLOCKING);
        if (wrote < 0) { closeTrack(); listener.onSpeaker("log", "Car sound path stopped, code " + wrote); }
    }

    synchronized void stop() {
        closeTrack();
        if (!on) return;
        on = false;
        manager.abandonAudioFocus(this);
        context.stopService(new Intent(context, SoundService.class));
    }

    private void closeTrack() {
        if (track == null) return;
        try { track.pause(); track.flush(); } catch (IllegalStateException ignored) { /* already stopped */ }
        track.release();
        track = null;
    }

    /** Calls and voice directions silence the engine. Starting a music app doesn't: both play together. */
    @Override
    public void onAudioFocusChange(int change) {
        listener.onSpeaker("log", "Music focus change " + change);
        if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) listener.onSpeaker("mute", "1");
        else if (change == AudioManager.AUDIOFOCUS_GAIN || change == AudioManager.AUDIOFOCUS_LOSS) listener.onSpeaker("mute", "");
    }
}
