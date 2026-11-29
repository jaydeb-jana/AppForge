package com.weptonative.app;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.util.AttributeSet;
import android.util.DisplayMetrics;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.animation.DecelerateInterpolator;
import android.webkit.WebView;

public class PullToRefreshView extends ViewGroup {

    public interface OnRefreshListener {
        void onRefresh();
    }

    private View targetView;
    private RefreshSpinnerView spinnerView;
    private OnRefreshListener refreshListener;

    private int touchSlop;
    private float initialDownY;
    private float lastMotionY;
    private boolean isBeingDragged = false;
    private boolean isRefreshing = false;
    private boolean isEnabled = true;

    private float currentDragDistance = 0;
    private final float maxDragDistance;
    private final float triggerDistance;

    public PullToRefreshView(Context context) {
        this(context, null);
    }

    public PullToRefreshView(Context context, AttributeSet attrs) {
        super(context, attrs);
        touchSlop = ViewConfiguration.get(context).getScaledTouchSlop();
        DisplayMetrics dm = getResources().getDisplayMetrics();
        triggerDistance = 72 * dm.density;
        maxDragDistance = 140 * dm.density;

        spinnerView = new RefreshSpinnerView(context);
        addView(spinnerView, new LayoutParams((int)(44 * dm.density), (int)(44 * dm.density)));
    }

    public void setOnRefreshListener(OnRefreshListener listener) {
        this.refreshListener = listener;
    }

    public void setPullToRefreshEnabled(boolean enabled) {
        this.isEnabled = enabled;
    }

    public void setRefreshing(boolean refreshing) {
        if (this.isRefreshing == refreshing) return;
        this.isRefreshing = refreshing;
        if (isRefreshing) {
            animateToDistance(triggerDistance);
            spinnerView.startSpin();
        } else {
            spinnerView.stopSpin();
            animateToDistance(0);
        }
    }

    private void ensureTarget() {
        if (targetView == null) {
            for (int i = 0; i < getChildCount(); i++) {
                View child = getChildAt(i);
                if (child != spinnerView) {
                    targetView = child;
                    break;
                }
            }
        }
    }

    @Override
    protected void onLayout(boolean changed, int l, int t, int r, int b) {
        int width = getMeasuredWidth();
        int height = getMeasuredHeight();
        ensureTarget();
        if (targetView == null) return;

        targetView.layout(0, (int) (currentDragDistance * 0.4f), width, height + (int) (currentDragDistance * 0.4f));

        int spinnerWidth = spinnerView.getMeasuredWidth();
        int spinnerHeight = spinnerView.getMeasuredHeight();
        int spinnerLeft = (width - spinnerWidth) / 2;
        int spinnerTop = (int) (currentDragDistance - spinnerHeight) / 2;
        spinnerView.layout(spinnerLeft, spinnerTop, spinnerLeft + spinnerWidth, spinnerTop + spinnerHeight);
    }

    @Override
    protected void onMeasure(int widthMeasureSpec, int heightMeasureSpec) {
        super.onMeasure(widthMeasureSpec, heightMeasureSpec);
        ensureTarget();
        if (targetView != null) {
            targetView.measure(
                MeasureSpec.makeMeasureSpec(getMeasuredWidth() - getPaddingLeft() - getPaddingRight(), MeasureSpec.EXACTLY),
                MeasureSpec.makeMeasureSpec(getMeasuredHeight() - getPaddingTop() - getPaddingBottom(), MeasureSpec.EXACTLY)
            );
        }
        spinnerView.measure(
            MeasureSpec.makeMeasureSpec(spinnerView.getLayoutParams().width, MeasureSpec.EXACTLY),
            MeasureSpec.makeMeasureSpec(spinnerView.getLayoutParams().height, MeasureSpec.EXACTLY)
        );
    }

    private boolean canChildScrollUp() {
        if (targetView instanceof WebView) {
            return targetView.getScrollY() > 0;
        }
        return targetView != null && targetView.canScrollVertically(-1);
    }

    @Override
    public boolean onInterceptTouchEvent(MotionEvent ev) {
        if (!isEnabled || isRefreshing || canChildScrollUp()) {
            return false;
        }

        final int action = ev.getAction();
        switch (action) {
            case MotionEvent.ACTION_DOWN:
                initialDownY = ev.getY();
                lastMotionY = initialDownY;
                isBeingDragged = false;
                break;

            case MotionEvent.ACTION_MOVE:
                float y = ev.getY();
                float yDiff = y - initialDownY;
                if (yDiff > touchSlop && !isBeingDragged) {
                    isBeingDragged = true;
                    lastMotionY = y;
                }
                break;

            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL:
                isBeingDragged = false;
                break;
        }

        return isBeingDragged;
    }

    @Override
    public boolean onTouchEvent(MotionEvent ev) {
        if (!isEnabled || isRefreshing || canChildScrollUp()) {
            return super.onTouchEvent(ev);
        }

        final int action = ev.getAction();
        switch (action) {
            case MotionEvent.ACTION_MOVE:
                float y = ev.getY();
                float deltaY = y - lastMotionY;
                lastMotionY = y;

                if (deltaY > 0 || currentDragDistance > 0) {
                    currentDragDistance += deltaY * 0.5f; // Friction
                    if (currentDragDistance < 0) currentDragDistance = 0;
                    if (currentDragDistance > maxDragDistance) currentDragDistance = maxDragDistance;

                    spinnerView.setPullProgress(currentDragDistance / triggerDistance);
                    requestLayout();
                    return true;
                }
                break;

            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL:
                if (currentDragDistance >= triggerDistance) {
                    setRefreshing(true);
                    if (refreshListener != null) {
                        refreshListener.onRefresh();
                    }
                } else {
                    animateToDistance(0);
                }
                isBeingDragged = false;
                return true;
        }

        return super.onTouchEvent(ev);
    }

    private void animateToDistance(float target) {
        ValueAnimator anim = ValueAnimator.ofFloat(currentDragDistance, target);
        anim.setDuration(250);
        anim.setInterpolator(new DecelerateInterpolator());
        anim.addUpdateListener(new ValueAnimator.AnimatorUpdateListener() {
            @Override
            public void onAnimationUpdate(ValueAnimator animation) {
                currentDragDistance = (float) animation.getAnimatedValue();
                requestLayout();
            }
        });
        anim.start();
    }

    // Material circular spinner
    public static class RefreshSpinnerView extends View {
        private Paint paint;
        private Paint bgPaint;
        private RectF bounds = new RectF();
        private float angle = 0;
        private float sweepAngle = 270;
        private boolean spinning = false;
        private ValueAnimator spinAnimator;

        public RefreshSpinnerView(Context context) {
            super(context);
            init();
        }

        private void init() {
            bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            bgPaint.setColor(Color.WHITE);
            bgPaint.setStyle(Paint.Style.FILL);
            bgPaint.setShadowLayer(6, 0, 3, 0x33000000);
            setLayerType(LAYER_TYPE_SOFTWARE, bgPaint);

            paint = new Paint(Paint.ANTI_ALIAS_FLAG);
            paint.setColor(0xFF2563EB); // Modern accent
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(getResources().getDisplayMetrics().density * 3f);
            paint.setStrokeCap(Paint.Cap.ROUND);
        }

        public void setPullProgress(float progress) {
            if (spinning) return;
            sweepAngle = Math.min(progress, 1.0f) * 280;
            angle = progress * 180;
            invalidate();
        }

        public void startSpin() {
            spinning = true;
            sweepAngle = 180;
            if (spinAnimator != null) spinAnimator.cancel();
            spinAnimator = ValueAnimator.ofFloat(0, 360);
            spinAnimator.setDuration(800);
            spinAnimator.setRepeatCount(ValueAnimator.INFINITE);
            spinAnimator.setInterpolator(null);
            spinAnimator.addUpdateListener(new ValueAnimator.AnimatorUpdateListener() {
                @Override
                public void onAnimationUpdate(ValueAnimator animation) {
                    angle = (float) animation.getAnimatedValue();
                    invalidate();
                }
            });
            spinAnimator.start();
        }

        public void stopSpin() {
            spinning = false;
            if (spinAnimator != null) {
                spinAnimator.cancel();
                spinAnimator = null;
            }
            invalidate();
        }

        @Override
        protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            float cx = getWidth() / 2f;
            float cy = getHeight() / 2f;
            float r = Math.min(cx, cy) - (paint.getStrokeWidth() * 1.5f);

            // Draw shadow circular background
            canvas.drawCircle(cx, cy, r + 2, bgPaint);

            // Draw arc
            bounds.set(cx - r + 4, cy - r + 4, cx + r - 4, cy + r - 4);
            canvas.drawArc(bounds, angle, sweepAngle, false, paint);
        }
    }
}
