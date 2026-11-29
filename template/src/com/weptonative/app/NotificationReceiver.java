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

        // Fetch notifications from server in background thread
        NotificationService.enqueueWork(context);
    }
}
