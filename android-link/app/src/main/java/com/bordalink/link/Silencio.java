package com.bordalink.link;

import android.content.Context;
import android.media.AudioManager;

/** Silencia el sonido de sistema (el "bip" del reconocedor) mientras Link escucha. */
final class Silencio {
    private static boolean muted = false;

    static void mute(Context c, boolean on) {
        if (muted == on) return;
        try {
            AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            am.adjustStreamVolume(AudioManager.STREAM_SYSTEM,
                    on ? AudioManager.ADJUST_MUTE : AudioManager.ADJUST_UNMUTE, 0);
            muted = on;
        } catch (Exception ignored) {
        }
    }

    private Silencio() {}
}
