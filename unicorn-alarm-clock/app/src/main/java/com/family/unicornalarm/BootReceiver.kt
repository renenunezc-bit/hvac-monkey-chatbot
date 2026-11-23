package com.family.unicornalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Re-arms the alarm after a reboot or a clock/time-zone change. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        AlarmScheduler.schedule(context)
    }
}
