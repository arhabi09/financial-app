package com.naufal.financialapp;

import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.content.res.Configuration;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.*;

public class QuickWidget extends AppWidgetProvider {
    static void update(Context c, String date, String total, boolean english) {
        c.getSharedPreferences("widget",0).edit().putString("date",date).putString("total",total)
            .putBoolean("english",english).putLong("updated",System.currentTimeMillis()).apply();
        refresh(c);
    }
    private static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id: m.getAppWidgetIds(new ComponentName(c,QuickWidget.class))) render(c,m,id);
    }
    private static void render(Context c, AppWidgetManager m, int id) {
        SharedPreferences p = c.getSharedPreferences("widget",0);
        boolean en = p.getBoolean("english",false);
        RemoteViews views = new RemoteViews(c.getPackageName(),R.layout.quick_widget);
        int[] buttons = {R.id.expense,R.id.income,R.id.scan};
        String[] actions = {"expense","income","scan"};
        Configuration locale = new Configuration(c.getResources().getConfiguration());
        locale.setLocale(en ? Locale.ENGLISH : new Locale("id"));
        Context localized = c.createConfigurationContext(locale);
        int[] labels = {R.string.widget_expense, R.string.widget_income, R.string.quick_scan};
        for (int i=0;i<buttons.length;i++) {
            Intent intent = new Intent(c,MainActivity.class).setAction("kantong."+actions[i])
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            views.setTextViewText(buttons[i],localized.getString(labels[i]));
            views.setOnClickPendingIntent(buttons[i],PendingIntent.getActivity(c,i,intent,PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        }
        String today = new SimpleDateFormat("yyyy-MM-dd",Locale.US).format(new Date());
        String total = p.getString("total",null);
        boolean visible = total != null && today.equals(p.getString("date","")) &&
            m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)>=300;
        String time = new SimpleDateFormat("HH:mm",Locale.US).format(new Date(p.getLong("updated",0)));
        views.setTextViewText(R.id.total,visible ? (en?"Spent today ":"Keluar hari ini ")+total+"  ·  "+time : "");
        views.setViewVisibility(R.id.total,visible ? View.VISIBLE : View.GONE);
        m.updateAppWidget(id,views);
    }
    @Override public void onReceive(Context c, Intent intent) {
        super.onReceive(c,intent);
        if (Intent.ACTION_DATE_CHANGED.equals(intent.getAction()) || Intent.ACTION_TIMEZONE_CHANGED.equals(intent.getAction())) refresh(c);
    }
    @Override public void onUpdate(Context c, AppWidgetManager m,int[] ids) { for (int id: ids) render(c,m,id); }
    @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager m,int id,Bundle b) { render(c,m,id); }
}
