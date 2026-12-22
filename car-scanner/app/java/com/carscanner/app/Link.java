package com.carscanner.app;

import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.UUID;

/**
 * One connection to one adapter. These adapters come in two kinds, Bluetooth LE
 * and older "classic" Bluetooth, and the box rarely says which, so this tries
 * LE first and falls back to classic.
 * open(), write() and close() must be called on the main thread.
 */
class Link {
    interface Listener { void onLink(Link from, String type, String data); }

    private static final UUID SERIAL = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final UUID NOTIFY_SWITCH = UUID.fromString("00002902-0000-1000-8000-00805F9B34FB");
    // {service, notify, write} used by common adapters. Others are detected by what they offer.
    private static final String[][] KNOWN = {
            {"fff0", "fff1", "fff2"}, {"ffe0", "ffe1", "ffe1"}, {"18f0", "2af0", "2af1"}
    };
    private static final int CHUNK = 20;
    private static final long LE_TIMEOUT_MS = 12000;

    private final Context context;
    private final BluetoothDevice device;
    private final Listener listener;
    private final Handler main = new Handler(Looper.getMainLooper());

    private volatile boolean closed;
    private volatile boolean ready;
    private BluetoothGatt gatt;
    private BluetoothGattCharacteristic out;
    private final ArrayDeque<byte[]> queue = new ArrayDeque<byte[]>();
    private boolean writing;
    private volatile BluetoothSocket socket;

    Link(Context context, BluetoothDevice device, Listener listener) {
        this.context = context; this.device = device; this.listener = listener;
    }

    void open() {
        if (device.getType() == BluetoothDevice.DEVICE_TYPE_CLASSIC) openClassic(); else openLe();
    }

    void close() {
        closed = true;
        main.removeCallbacks(leTimeout);
        dropGatt();
        closeSocket(socket);
    }

    void write(String text) {
        if (closed || !ready) return;
        byte[] bytes = text.getBytes(StandardCharsets.US_ASCII);
        if (out == null) { writeClassic(bytes); return; }
        for (int i = 0; i < bytes.length; i += CHUNK) {
            byte[] piece = new byte[Math.min(CHUNK, bytes.length - i)];
            System.arraycopy(bytes, i, piece, 0, piece.length);
            queue.add(piece);
        }
        nextPiece();
    }

    private void say(String type, String data) { if (!closed) listener.onLink(this, type, data); }

    // ---- Bluetooth LE ----

    private final Runnable leTimeout = new Runnable() {
        @Override public void run() { leFailed("no answer in time"); }
    };

    private void openLe() {
        say("log", "Trying Bluetooth LE");
        main.postDelayed(leTimeout, LE_TIMEOUT_MS);
        gatt = device.connectGatt(context, false, callback, BluetoothDevice.TRANSPORT_LE);
        if (gatt == null) leFailed("could not start");
    }

    private void dropGatt() {
        if (gatt != null) { gatt.disconnect(); gatt.close(); gatt = null; }
        out = null; queue.clear(); writing = false;
    }

    private void leFailed(String why) {
        if (closed || ready) return;
        main.removeCallbacks(leTimeout);
        dropGatt();
        say("log", "Bluetooth LE did not work: " + why);
        if (device.getType() == BluetoothDevice.DEVICE_TYPE_LE) {
            say("closed", "Couldn't connect. Close any other scanner app, unplug the adapter and plug it back in, then try again.");
        } else openClassic();
    }

    /** Runs on the main thread, and only while g is still the connection in use. */
    private void onMain(final BluetoothGatt g, final Runnable work) {
        main.post(new Runnable() { @Override public void run() { if (!closed && g == gatt) work.run(); } });
    }

    private final BluetoothGattCallback callback = new BluetoothGattCallback() {
        @Override public void onConnectionStateChange(final BluetoothGatt g, final int status, final int state) {
            onMain(g, new Runnable() { @Override public void run() {
                if (state == BluetoothProfile.STATE_CONNECTED && status == BluetoothGatt.GATT_SUCCESS) {
                    if (!g.discoverServices()) leFailed("could not list services");
                } else if (state == BluetoothProfile.STATE_DISCONNECTED) {
                    if (ready) say("closed", "The adapter disconnected."); else leFailed("status " + status);
                }
            } });
        }
        @Override public void onServicesDiscovered(final BluetoothGatt g, final int status) {
            onMain(g, new Runnable() { @Override public void run() { startLe(g, status); } });
        }
        @Override public void onDescriptorWrite(final BluetoothGatt g, BluetoothGattDescriptor d, final int status) {
            onMain(g, new Runnable() { @Override public void run() {
                if (status == BluetoothGatt.GATT_SUCCESS) leReady(); else leFailed("notify status " + status);
            } });
        }
        @Override public void onCharacteristicChanged(final BluetoothGatt g, BluetoothGattCharacteristic c) {
            final String text = new String(c.getValue(), StandardCharsets.ISO_8859_1);
            onMain(g, new Runnable() { @Override public void run() { say("data", text); } });
        }
        @Override public void onCharacteristicWrite(final BluetoothGatt g, BluetoothGattCharacteristic c, final int status) {
            onMain(g, new Runnable() { @Override public void run() {
                writing = false;
                if (status != BluetoothGatt.GATT_SUCCESS) say("log", "Bluetooth write status " + status);
                nextPiece();
            } });
        }
    };

    private static String shortId(UUID id) { return id.toString().substring(4, 8); }

    private static boolean has(BluetoothGattCharacteristic c, int flags) { return (c.getProperties() & flags) != 0; }

    private void startLe(BluetoothGatt g, int status) {
        if (status != BluetoothGatt.GATT_SUCCESS) { leFailed("services status " + status); return; }
        final int listens = BluetoothGattCharacteristic.PROPERTY_NOTIFY | BluetoothGattCharacteristic.PROPERTY_INDICATE;
        final int writes = BluetoothGattCharacteristic.PROPERTY_WRITE | BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE;
        BluetoothGattCharacteristic in = null, to = null;
        for (BluetoothGattService s : g.getServices()) {
            StringBuilder line = new StringBuilder("Service " + s.getUuid() + ":");
            for (BluetoothGattCharacteristic c : s.getCharacteristics()) line.append(' ').append(shortId(c.getUuid())).append('/').append(c.getProperties());
            say("log", line.toString());
        }
        for (String[] k : KNOWN) {
            for (BluetoothGattService s : g.getServices()) {
                if (in != null || !shortId(s.getUuid()).equals(k[0])) continue;
                BluetoothGattCharacteristic a = null, b = null;
                for (BluetoothGattCharacteristic c : s.getCharacteristics()) {
                    if (shortId(c.getUuid()).equals(k[1]) && has(c, listens)) a = c;
                    if (shortId(c.getUuid()).equals(k[2]) && has(c, writes)) b = c;
                }
                if (a != null && b != null) { in = a; to = b; }
            }
        }
        for (BluetoothGattService s : g.getServices()) {
            String id = shortId(s.getUuid());
            if (in != null || id.equals("1800") || id.equals("1801") || id.equals("180a") || id.equals("180f")) continue;
            BluetoothGattCharacteristic a = null, b = null;
            for (BluetoothGattCharacteristic c : s.getCharacteristics()) {
                if (a == null && has(c, listens)) a = c;
                if (has(c, writes) && (b == null || b == a)) b = c;
            }
            if (a != null && b != null) { in = a; to = b; }
        }
        if (in == null) { leFailed("no serial channel found"); return; }
        out = to;
        out.setWriteType(has(out, BluetoothGattCharacteristic.PROPERTY_WRITE)
                ? BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT : BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE);
        say("log", "Using " + shortId(in.getUuid()) + " in, " + shortId(out.getUuid()) + " out");
        g.setCharacteristicNotification(in, true);
        BluetoothGattDescriptor d = in.getDescriptor(NOTIFY_SWITCH);
        if (d == null) { leReady(); return; }
        d.setValue(has(in, BluetoothGattCharacteristic.PROPERTY_NOTIFY)
                ? BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE : BluetoothGattDescriptor.ENABLE_INDICATION_VALUE);
        if (!g.writeDescriptor(d)) leFailed("could not turn on notifications");
    }

    private void leReady() {
        if (ready) return;
        main.removeCallbacks(leTimeout);
        ready = true;
        say("connected", "");
    }

    private void nextPiece() {
        if (writing || gatt == null || queue.isEmpty()) return;
        out.setValue(queue.poll());
        writing = gatt.writeCharacteristic(out);
        if (!writing) { queue.clear(); say("log", "Bluetooth write refused"); }
    }

    // ---- classic Bluetooth ----

    private void openClassic() {
        say("log", "Trying classic Bluetooth");
        say("status", "Connecting… if the phone asks for a PIN, try 1234 or 0000");
        new Thread(new Runnable() { @Override public void run() { runClassic(); } }, "adapter-read").start();
    }

    private void runClassic() {
        BluetoothSocket s = null;
        for (int attempt = 0; attempt < 2 && !closed; attempt++) {
            BluetoothSocket candidate = null;
            try {
                candidate = attempt == 0 ? device.createRfcommSocketToServiceRecord(SERIAL)
                        : device.createInsecureRfcommSocketToServiceRecord(SERIAL);
                socket = candidate; // so close() can interrupt connect()
                candidate.connect();
                s = candidate;
                break;
            } catch (IOException e) {
                say("log", "Classic attempt " + (attempt + 1) + " failed: " + e.getMessage());
                closeSocket(candidate);
            }
        }
        if (closed) { closeSocket(s); return; }
        if (s == null) {
            say("closed", "Couldn't connect. Close any other scanner app, unplug the adapter and plug it back in, then try again.");
            return;
        }
        ready = true;
        say("connected", "");
        byte[] buffer = new byte[1024];
        try {
            InputStream in = s.getInputStream();
            int n;
            while ((n = in.read(buffer)) >= 0) say("data", new String(buffer, 0, n, StandardCharsets.ISO_8859_1));
        } catch (IOException e) {
            say("log", "Connection ended: " + e.getMessage());
        }
        closeSocket(s);
        say("closed", "The adapter disconnected.");
    }

    private void writeClassic(byte[] bytes) {
        try { socket.getOutputStream().write(bytes); } catch (IOException e) {
            say("log", "Write failed: " + e.getMessage());
            say("closed", "The adapter disconnected.");
        }
    }

    private static void closeSocket(BluetoothSocket s) {
        if (s != null) try { s.close(); } catch (IOException ignored) { /* already gone */ }
    }
}
