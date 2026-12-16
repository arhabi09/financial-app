package com.naufal.financialapp;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Arrays;

/** Mono PCM16, bounded to 20 seconds. No microphone audio is written to disk. */
final class VoiceClip {
    static final int RATE = 16000;
    static final int MAX_SAMPLES = RATE * 20;
    private final ByteBuffer buffer = ByteBuffer.allocate(44 + 2 * MAX_SAMPLES).order(ByteOrder.LITTLE_ENDIAN);
    // Evaluate 20 ms frames rather than relying on WebView timers or a single peak.
    private static final int FRAME = RATE / 50;
    private int frameSamples, speechFrames, quietSamples;
    private long energy;
    private double noiseFloor = 45;

    private void measure(int sample) {
        energy += (long) sample * sample;
        if (++frameSamples < FRAME) return;
        double rms = Math.sqrt((double) energy / FRAME);
        if (rms > Math.max(120, noiseFloor * 3)) {
            speechFrames++;
            quietSamples = 0;
        } else {
            noiseFloor = 0.9 * noiseFloor + 0.1 * Math.min(rms, 160);
            quietSamples += FRAME;
        }
        frameSamples = 0;
        energy = 0;
    }

    boolean finished() {
        return speechFrames >= 4 ? quietSamples >= RATE * 2 : samples() >= RATE * 5;
    }

    VoiceClip() { buffer.position(44); }
    int samples() { return (buffer.position() - 44) / 2; }

    double append(short[] chunk, int length) {
        int peak = 0;
        for (int i = 0; i < length && buffer.hasRemaining(); i++) {
            int value = Math.abs((int)chunk[i]);
            measure(value);
            peak = Math.max(peak, value);
            buffer.putShort(chunk[i]);
        }
        return Math.min(1, peak / 8000.0);
    }

    byte[] wav() {
        if (samples() < RATE / 3 || speechFrames < 4) return null;
        int size = samples() * 2;
        ByteBuffer header = buffer.duplicate().order(ByteOrder.LITTLE_ENDIAN);
        header.rewind();
        header.putInt(0x46464952).putInt(36 + size).putInt(0x45564157); // RIFF, WAVE
        header.putInt(0x20746d66).putInt(16).putShort((short)1).putShort((short)1);
        header.putInt(RATE).putInt(RATE * 2).putShort((short)2).putShort((short)16);
        header.putInt(0x61746164).putInt(size);
        return Arrays.copyOf(buffer.array(), size + 44);
    }

    void clear() { Arrays.fill(buffer.array(), (byte)0); }
}
