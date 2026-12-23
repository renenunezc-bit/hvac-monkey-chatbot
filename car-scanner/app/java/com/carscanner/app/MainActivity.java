package com.carscanner.app;

import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebView;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Shows the screens (in assets/) and passes text between them and the Bluetooth adapter. */
public class MainActivity extends Activity implements Link.Listener {
    private static final int ASK_PERMISSION = 1;
    private static final int ASK_BLUETOOTH_ON = 2;
    private static final long SCAN_MS = 12000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView web;
    private BluetoothAdapter bluetooth;
    private BluetoothLeScanner scanner;
    private boolean receiverOn;
    private boolean locationOff;
    private Link link;
    private Speaker speaker;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        bluetooth = ((BluetoothManager) getSystemService(Context.BLUETOOTH_SERVICE)).getAdapter();
        setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);
        speaker = new Speaker(this, new Speaker.Listener() {
            @Override public void onSpeaker(final String type, final String data) {
                main.post(new Runnable() { @Override public void run() { tell(type, data); } });
            }
        });
        web = new WebView(this);
        web.setBackgroundColor(0xFF14181C);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true); // remembers your redline
        web.addJavascriptInterface(new Bridge(), "Native");
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onDestroy() {
        stopSearch();
        closeLink();
        speaker.stop();
        web.destroy();
        web = null;
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.onBack()", new ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) moveTaskToBack(true);
            }
        });
    }

    /** What the screens are allowed to ask the phone to do. */
    private class Bridge {
        @JavascriptInterface public void search() {
            main.post(new Runnable() { @Override public void run() { startSearch(); } });
        }
        @JavascriptInterface public void connect(final String address) {
            main.post(new Runnable() { @Override public void run() { openLink(address); } });
        }
        @JavascriptInterface public void write(final String text) {
            main.post(new Runnable() { @Override public void run() { if (link != null) link.write(text); } });
        }
        @JavascriptInterface public void disconnect() {
            main.post(new Runnable() { @Override public void run() { closeLink(); } });
        }
        @JavascriptInterface public boolean androidAuto() { return speaker.androidAuto(); }
        @JavascriptInterface public void soundStart(boolean carPath, int rate) { speaker.start(carPath, rate); }
        @JavascriptInterface public void soundData(String base64) { speaker.write(base64); }
        @JavascriptInterface public void soundStop() { speaker.stop(); }
        @JavascriptInterface public void share(final String text) {
            main.post(new Runnable() { @Override public void run() {
                Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(send, "Share"));
            } });
        }
    }

    private void tell(String type, String data) {
        if (web != null) web.evaluateJavascript("window.onNative(" + JSONObject.quote(type) + "," + JSONObject.quote(data) + ")", null);
    }

    // ---- finding the adapter ----

    private String[] missingPermissions() {
        String[] wanted = Build.VERSION.SDK_INT >= 31
                ? new String[] {"android.permission.BLUETOOTH_SCAN", "android.permission.BLUETOOTH_CONNECT"}
                : new String[] {"android.permission.ACCESS_FINE_LOCATION"};
        List<String> missing = new ArrayList<String>();
        for (String p : wanted) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
        return missing.toArray(new String[0]);
    }

    private void startSearch() {
        if (bluetooth == null) { tell("status", "This phone has no Bluetooth."); return; }
        String[] missing = missingPermissions();
        if (missing.length > 0) { requestPermissions(missing, ASK_PERMISSION); return; }
        if (!bluetooth.isEnabled()) {
            startActivityForResult(new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), ASK_BLUETOOTH_ON);
            return;
        }
        stopSearch();
        // Before Android 12, searching finds nothing new while Location is off (common on car stereos).
        locationOff = Build.VERSION.SDK_INT < 31 && Settings.Secure.getInt(getContentResolver(), Settings.Secure.LOCATION_MODE, 0) == 0;
        tell("status", locationOff ? "Turn on Location in Settings, then search again. Showing paired devices only." : "Searching…");
        for (BluetoothDevice d : bluetooth.getBondedDevices()) found(d, d.getName());
        IntentFilter filter = new IntentFilter(BluetoothDevice.ACTION_FOUND);
        registerReceiver(classicFound, filter);
        receiverOn = true;
        bluetooth.startDiscovery();
        scanner = bluetooth.getBluetoothLeScanner();
        if (scanner != null) {
            scanner.startScan(null, new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(), leFound);
        }
        main.postDelayed(searchOver, SCAN_MS);
    }

    private final Runnable searchOver = new Runnable() {
        @Override public void run() { stopSearch(); if (!locationOff) tell("status", "Search finished. Tap your adapter, or search again."); }
    };

    private void stopSearch() {
        main.removeCallbacks(searchOver);
        if (receiverOn) { unregisterReceiver(classicFound); receiverOn = false; }
        if (bluetooth == null || missingPermissions().length > 0) return;
        if (bluetooth.isDiscovering()) bluetooth.cancelDiscovery();
        if (scanner != null && bluetooth.isEnabled()) scanner.stopScan(leFound);
        scanner = null;
    }

    private final BroadcastReceiver classicFound = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            BluetoothDevice d = i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
            if (d != null) found(d, i.getStringExtra(BluetoothDevice.EXTRA_NAME));
        }
    };

    private final ScanCallback leFound = new ScanCallback() {
        @Override public void onScanResult(int type, ScanResult r) {
            String name = r.getScanRecord() == null ? null : r.getScanRecord().getDeviceName();
            found(r.getDevice(), name != null ? name : r.getDevice().getName());
        }
        @Override public void onScanFailed(int code) { tell("log", "Bluetooth LE search failed, code " + code); }
    };

    private void found(BluetoothDevice d, String name) {
        try {
            tell("device", new JSONObject().put("name", name == null ? "" : name).put("address", d.getAddress())
                    .put("paired", d.getBondState() == BluetoothDevice.BOND_BONDED).toString());
        } catch (JSONException e) { throw new IllegalStateException(e); }
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] names, int[] results) {
        if (request != ASK_PERMISSION) return;
        if (missingPermissions().length == 0) startSearch();
        else tell("status", "The app needs that permission to find the adapter. If it no longer asks, allow it in the phone's Settings, Apps, Car Scanner.");
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request != ASK_BLUETOOTH_ON) return;
        if (result == RESULT_OK) startSearch(); else tell("status", "Turn Bluetooth on to find the adapter.");
    }

    // ---- the connection ----

    private void openLink(String address) {
        stopSearch();
        closeLink();
        if (missingPermissions().length > 0 || !bluetooth.isEnabled()) { tell("closed", "Turn Bluetooth on and search again."); return; }
        link = new Link(this, bluetooth.getRemoteDevice(address), this);
        link.open();
    }

    private void closeLink() {
        if (link != null) { link.close(); link = null; }
    }

    /** Called from Bluetooth threads. News from an old connection is ignored. */
    @Override
    public void onLink(final Link from, final String type, final String data) {
        main.post(new Runnable() { @Override public void run() {
            if (from != link) return;
            if ("closed".equals(type)) closeLink();
            tell(type, data);
        } });
    }
}
