package com.naufal.financialapp;

import static org.junit.Assert.*;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Arrays;
import org.junit.Test;

public class VoiceClipTest {
    @Test public void rejectsSilenceAndShortNoise() {
        VoiceClip clip = new VoiceClip();
        short[] samples = new short[1600];
        Arrays.fill(samples, (short)2000);
        clip.append(samples, samples.length);
        assertNull(clip.wav());
        VoiceClip silent = new VoiceClip();
        silent.append(new short[16000], 16000);
        assertNull(silent.wav());
    }

    @Test public void emitsBoundedMonoWav() {
        VoiceClip clip = new VoiceClip();
        short[] samples = new short[16000];
        Arrays.fill(samples, (short)-1234);
        for (int n = 0; n < 24; n++) clip.append(samples, samples.length);
        assertEquals(320000, clip.samples());
        ByteBuffer wav = ByteBuffer.wrap(clip.wav()).order(ByteOrder.LITTLE_ENDIAN);
        assertEquals(640044, wav.capacity());
        assertEquals(640036, wav.getInt(4));
        assertEquals(1, wav.getShort(22));
        assertEquals(16000, wav.getInt(24));
        assertEquals(16, wav.getShort(34));
        assertEquals(640000, wav.getInt(40));
        assertEquals(-1234, wav.getShort(44));
    }
}
