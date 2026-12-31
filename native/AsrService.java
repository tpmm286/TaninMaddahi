// SPDX-License-Identifier: GPL-3.0-or-later
package ir.tanin.asr;

import android.app.*;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.*;

public class AsrService extends Service {
    private PowerManager.WakeLock lock;

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            getSystemService(NotificationManager.class).createNotificationChannel(
                new NotificationChannel("asr", "استخراج متن", NotificationManager.IMPORTANCE_LOW));
            b = new Notification.Builder(this, "asr");
        } else b = new Notification.Builder(this);
        Notification n = b.setContentTitle("طنین مداحی")
            .setContentText("در حال استخراج متن از صوت...")
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setOngoing(true).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        else startForeground(1, n);
        if (lock == null) {
            lock = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "tanin:asr");
            lock.acquire(60 * 60 * 1000L);
        }
        return START_NOT_STICKY;
    }
    @Override public void onDestroy() { if (lock != null && lock.isHeld()) lock.release(); }
    @Override public IBinder onBind(Intent i) { return null; }
}
