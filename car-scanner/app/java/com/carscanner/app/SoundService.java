package com.carscanner.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.IBinder;
import android.util.Log;

/** Shows a notification while the engine sound is on, which lets it keep playing with the screen off. */
public class SoundService extends Service {
    private static final String CHANNEL = "sound";

    @Override
    public int onStartCommand(Intent intent, int flags, int id) {
        Notification.Builder b = new Notification.Builder(this)
                .setSmallIcon(R.drawable.ic_plug).setContentTitle("Engine sound is on").setContentText("Tap to open Car Scanner")
                .setOngoing(true).setContentIntent(PendingIntent.getActivity(this, 0,
                        new Intent(this, MainActivity.class), 1 << 26 /* immutable */));
        try {
            // Android 8+ notification channel. Called by name because the build tools here only know Android 6.
            Class<?> type = Class.forName("android.app.NotificationChannel");
            Object channel = type.getConstructor(String.class, CharSequence.class, int.class).newInstance(CHANNEL, "Engine sound", 2 /* quiet */);
            NotificationManager.class.getMethod("createNotificationChannel", type).invoke(getSystemService(Context.NOTIFICATION_SERVICE), channel);
            Notification.Builder.class.getMethod("setChannelId", String.class).invoke(b, CHANNEL);
            startForeground(1, b.build());
        } catch (ReflectiveOperationException | RuntimeException e) {
            Log.w("CarScanner", "No background sound", e);
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    @Override public void onTaskRemoved(Intent root) { stopSelf(); }

    @Override public IBinder onBind(Intent intent) { return null; }
}
