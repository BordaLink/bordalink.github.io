package com.bordalink.link;

import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Locale;

/** Micrófono y voz nativos de Android, expuestos a la página como window.LinkAndroid. */
public class LinkBridge {
    private final MainActivity act;
    private final WebView web;
    private final Handler h = new Handler(Looper.getMainLooper());

    private SpeechRecognizer sr;
    private boolean want = false;
    private boolean active = false;
    private String lang = "es-MX";
    private boolean interim = true;
    private int gen = 0;

    private TextToSpeech tts;
    private boolean ttsReady = false;

    LinkBridge(MainActivity a, WebView w) {
        act = a;
        web = w;
        tts = new TextToSpeech(a.getApplicationContext(), status -> {
            if (status == TextToSpeech.SUCCESS) {
                int r = tts.setLanguage(new Locale("es", "MX"));
                if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
                    tts.setLanguage(new Locale("es"));
                }
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) { js("__linkTTS(" + JSONObject.quote(id) + ",'start')"); }
                    @Override public void onDone(String id) { js("__linkTTS(" + JSONObject.quote(id) + ",'end')"); }
                    @Override public void onError(String id) { js("__linkTTS(" + JSONObject.quote(id) + ",'end')"); }
                    @Override public void onStop(String id, boolean interrupted) { js("__linkTTS(" + JSONObject.quote(id) + ",'end')"); }
                });
                ttsReady = true;
            }
        });
    }

    /* ---------------- oído ---------------- */

    @JavascriptInterface
    public void listen(String l, boolean i) {
        h.post(() -> {
            if (l != null && !l.isEmpty()) lang = l;
            interim = i;
            want = true;
            act.ensureListening();
            if (!active) begin();
        });
    }

    @JavascriptInterface
    public void stopListen() {
        h.post(() -> {
            want = false;
            gen++;
            active = false;
            if (sr != null) {
                try { sr.cancel(); } catch (Exception ignored) {}
            }
        });
    }

    private void begin() {
        if (!want || active) return;
        if (!SpeechRecognizer.isRecognitionAvailable(act)) {
            js("__linkSRerr('service-not-allowed')");
            want = false;
            return;
        }
        if (sr == null) {
            sr = SpeechRecognizer.createSpeechRecognizer(act);
            sr.setRecognitionListener(new Oyente());
        }
        final int myGen = ++gen;
        Intent it = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        it.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        it.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        it.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
        it.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, interim);
        it.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        it.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, act.getPackageName());
        it.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L);
        it.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1000L);
        active = true;
        Silencio.mute(act, true);
        try {
            sr.startListening(it);
        } catch (Exception e) {
            active = false;
            restart(myGen, 1000, true);
        }
    }

    private void restart(int myGen, long delay, boolean recreate) {
        if (recreate && sr != null) {
            try { sr.destroy(); } catch (Exception ignored) {}
            sr = null;
        }
        h.postDelayed(() -> {
            if (myGen == gen || recreate) begin();
        }, delay);
    }

    private class Oyente implements RecognitionListener {
        @Override public void onReadyForSpeech(Bundle b) {}
        @Override public void onBeginningOfSpeech() {}
        @Override public void onRmsChanged(float v) {}
        @Override public void onBufferReceived(byte[] bytes) {}
        @Override public void onEndOfSpeech() {}
        @Override public void onEvent(int t, Bundle b) {}

        @Override public void onPartialResults(Bundle b) {
            String t = first(b);
            if (t != null && !t.isEmpty()) js("__linkSRres(" + JSONObject.quote(t) + ",false)");
        }

        @Override public void onResults(Bundle b) {
            active = false;
            String t = first(b);
            if (t != null && !t.trim().isEmpty()) js("__linkSRres(" + JSONObject.quote(t.trim()) + ",true)");
            final int g = gen;
            h.postDelayed(() -> { if (g == gen) begin(); }, 120);
        }

        @Override public void onError(int e) {
            active = false;
            if (e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                want = false;
                js("__linkSRerr('not-allowed')");
                return;
            }
            if (!want) return;
            boolean recreate = (e == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || e == SpeechRecognizer.ERROR_CLIENT
                    || e == SpeechRecognizer.ERROR_SERVER || e == SpeechRecognizer.ERROR_SERVER_DISCONNECTED);
            long delay = recreate ? 700 : (e == SpeechRecognizer.ERROR_NETWORK || e == SpeechRecognizer.ERROR_NETWORK_TIMEOUT) ? 2500 : 150;
            restart(gen, delay, recreate);
        }
    }

    private static String first(Bundle b) {
        if (b == null) return null;
        ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return (r == null || r.isEmpty()) ? null : r.get(0);
    }

    /* ---------------- voz ---------------- */

    @JavascriptInterface
    public void speak(String text, float rate, String id) {
        h.post(() -> {
            if (!ttsReady || text == null || text.trim().isEmpty()) {
                js("__linkTTS(" + JSONObject.quote(id) + ",'end')");
                return;
            }
            tts.setSpeechRate(rate > 0 ? rate : 1f);
            tts.speak(text, TextToSpeech.QUEUE_ADD, null, id);
        });
    }

    @JavascriptInterface
    public void stopSpeaking() {
        h.post(() -> { if (tts != null) tts.stop(); });
    }

    @JavascriptInterface
    public boolean isApp() { return true; }

    /* ---------------- util ---------------- */

    void js(String code) {
        h.post(() -> web.evaluateJavascript("try{" + code + "}catch(e){}", null));
    }

    void shutdown() {
        want = false;
        gen++;
        if (sr != null) { try { sr.destroy(); } catch (Exception ignored) {} sr = null; }
        Silencio.mute(act, false);
        if (tts != null) { tts.shutdown(); tts = null; }
    }
}
