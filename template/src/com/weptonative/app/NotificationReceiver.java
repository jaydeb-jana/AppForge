package com.weptonative.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

public class NotificationReceiver extends BroadcastReceiver {

    private static final String TAG = "NotificationReceiver";

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : "";
        Log.d(TAG, "NotificationReceiver received action: " + action);

        String userId = NotificationHelper.getUserId(context);
        if (userId == null || userId.isEmpty()) {
            return;
        }

        // Reschedule next check
        NotificationHelper.schedulePeriodicCheck(context);

        // Fetch notifications from server using goAsync() so OS keeps process alive during HTTP poll
        final PendingResult pendingResult = goAsync();
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    NotificationService.checkServerNotifications(context.getApplicationContext());
                } finally {
                    pendingResult.finish();
                }
            }
        }).start();
    }
}
