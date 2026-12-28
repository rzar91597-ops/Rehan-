package com.jarvis.personalai;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.widget.RemoteViews;

public class JarvisWidgetProvider extends AppWidgetProvider {

    public static final String EXTRA_JARVIS_ACTION = "com.jarvis.personalai.EXTRA_JARVIS_ACTION";

    private static PendingIntent buildActionIntent(Context context, String action, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction("com.jarvis.personalai.WIDGET_" + action.toUpperCase());
        intent.putExtra(EXTRA_JARVIS_ACTION, action);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }

    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.jarvis_widget);
        views.setOnClickPendingIntent(R.id.btn_widget_voice, buildActionIntent(context, "voice", 201));
        views.setOnClickPendingIntent(R.id.btn_widget_hisab, buildActionIntent(context, "hisab", 202));
        views.setOnClickPendingIntent(R.id.btn_widget_torch, buildActionIntent(context, "torch", 203));
        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (appWidgetIds == null) {
            return;
        }
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }
}
