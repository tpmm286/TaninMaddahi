// SPDX-License-Identifier: GPL-3.0-or-later
package ir.tanin.asr;

import android.content.Intent;
import android.os.Build;
import android.util.Base64;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.util.concurrent.*;
import java.util.zip.GZIPInputStream;

@CapacitorPlugin(name = "NativeAsr")
public class AsrPlugin extends Plugin {
    private static final int THREADS = Math.max(1, Math.min(4, Runtime.getRuntime().availableProcessors() - 2));
    private final ExecutorService thread = Executors.newFixedThreadPool(THREADS);
    private long handle;
    private static native long nStart(byte[] asr, byte[] vad);
    private static native String nRun(long h, byte[] pcm);
    private static native void nStop(long h);

    private byte[] asset(String name) throws IOException {
        try (InputStream in = new GZIPInputStream(getContext().getAssets().open("public/asr/" + name))) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[65536];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            return out.toByteArray();
        }
    }
    private void service(boolean on) {
        Intent i = new Intent(getContext(), AsrService.class);
        if (!on) getContext().stopService(i);
        else if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(i);
        else getContext().startService(i);
    }
    @Override protected void handleOnDestroy() {
        service(false);
        getContext().stopService(new Intent(getContext(), PlayService.class));
    }
    @PluginMethod public void playing(PluginCall call) {
        Intent i = new Intent(getContext(), PlayService.class);
        try {
            if (!call.getBoolean("on", false)) getContext().stopService(i);
            else if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(i);
            else getContext().startService(i);
            call.resolve();
        } catch (Exception e) { call.reject(String.valueOf(e)); }
    }
    private void release() { if (handle != 0) { nStop(handle); handle = 0; } }

    @PluginMethod public void start(PluginCall call) {
        service(true);
        thread.execute(() -> {
            try {
                System.loadLibrary("tanin_asr");
                release();
                handle = nStart(asset("model.bin"), asset("vad.bin"));
                if (handle == 0) { service(false); call.reject("model load failed"); } else call.resolve(new JSObject().put("threads", THREADS));
            } catch (Throwable e) { service(false); call.reject(String.valueOf(e)); }
        });
    }
    @PluginMethod public void run(PluginCall call) {
        thread.execute(() -> {
            String words = handle == 0 ? null : nRun(handle, Base64.decode(call.getString("pcm", ""), Base64.DEFAULT));
            if (words == null) call.reject("recognition failed");
            else call.resolve(new JSObject().put("words", words));
        });
    }
    @PluginMethod public void stop(PluginCall call) {
        thread.execute(() -> { release(); service(false); call.resolve(); });
    }
}
