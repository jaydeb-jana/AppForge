package com.weptonative.app;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.IBinder;
import android.util.Log;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;

public class NotificationService extends Service {

    private static final String TAG = "NotificationService";

    public static void enqueueWork(final Context context) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                checkServerNotifications(context);
            }
        }).start();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                checkServerNotifications(getApplicationContext());
                stopSelf();
            }
        }).start();
        return START_NOT_STICKY;
    }

    public static void checkServerNotifications(Context context) {
        try {
            String userId = NotificationHelper.getUserId(context);
            String endpoint = NotificationHelper.getEndpoint(context);
            if (userId == null || userId.isEmpty() || endpoint == null || endpoint.isEmpty()) {
                return;
            }

            String lastId = NotificationHelper.getLastNotificationId(context);
            String separator = endpoint.contains("?") ? "&" : "?";
            String fullUrl = endpoint + separator + "userId=" + URLEncoder.encode(userId, "UTF-8")
                    + "&lastId=" + URLEncoder.encode(lastId != null ? lastId : "", "UTF-8");

            Log.d(TAG, "Checking notifications: " + fullUrl);

            URL url = new URL(fullUrl);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);
            conn.setRequestProperty("Accept", "application/json");

            int responseCode = conn.getResponseCode();
            if (responseCode == 200) {
                BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) {
                    sb.append(line);
                }
                reader.close();

                String jsonStr = sb.toString().trim();
                if (!jsonStr.isEmpty() && jsonStr.startsWith("{")) {
                    JSONObject json = new JSONObject(jsonStr);
                    boolean hasNotification = json.optBoolean("hasNotification", false);
                    if (hasNotification) {
                        String id = json.optString("id", String.valueOf(System.currentTimeMillis()));
                        String title = json.optString("title", "New Notification");
                        String message = json.optString("message", "");
                        String clickUrl = json.optString("url", "");

                        if (!id.equals(lastId)) {
                            NotificationHelper.setLastNotificationId(context, id);
                            int notifId = (int) (System.currentTimeMillis() % 100000);
                            NotificationHelper.showNotification(context, title, message, clickUrl, notifId);
                        }
                    }
                }
            }
            conn.disconnect();
        } catch (Exception e) {
            Log.e(TAG, "Error checking server notifications: " + e.getMessage());
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
