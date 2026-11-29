package com.weptonative.app;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.animation.Animation;
import android.view.animation.AnimationUtils;
import android.widget.ImageView;
import android.widget.TextView;

public class SplashActivity extends Activity {

    // Configurable parameters replaced by builder
    public static final int SPLASH_DURATION = 2200; // ms
    public static final String ANIMATION_TYPE = "zoom"; // zoom, fade, pulse, bounce, slide

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_splash);

        View container = findViewById(R.id.splashContainer);
        ImageView logo = findViewById(R.id.splashLogo);
        TextView title = findViewById(R.id.splashTitle);

        int animResId = R.anim.zoom_in;
        if ("fade".equalsIgnoreCase(ANIMATION_TYPE)) {
            animResId = R.anim.fade_in;
        } else if ("pulse".equalsIgnoreCase(ANIMATION_TYPE)) {
            animResId = R.anim.pulse;
        } else if ("bounce".equalsIgnoreCase(ANIMATION_TYPE)) {
            animResId = R.anim.bounce;
        } else if ("slide".equalsIgnoreCase(ANIMATION_TYPE)) {
            animResId = R.anim.slide_up;
        }

        try {
            Animation anim = AnimationUtils.loadAnimation(this, animResId);
            container.startAnimation(anim);
        } catch (Exception e) {
            e.printStackTrace();
        }

        new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
            @Override
            public void run() {
                Intent intent = new Intent(SplashActivity.this, MainActivity.class);
                startActivity(intent);
                overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out);
                finish();
            }
        }, SPLASH_DURATION);
    }
}
