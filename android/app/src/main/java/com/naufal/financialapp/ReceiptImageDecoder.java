package com.naufal.financialapp;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ColorSpace;
import android.graphics.ImageDecoder;
import android.graphics.Matrix;
import android.os.Build;
import android.util.Size;
import androidx.annotation.RequiresApi;
import androidx.exifinterface.media.ExifInterface;
import java.io.File;
import java.io.IOException;

final class ReceiptImageDecoder {
    private static final int MAX_EDGE = 4096;
    private static final int MAX_PIXELS = 5_000_000;

    private ReceiptImageDecoder() {}

    static Bitmap decode(File file) throws IOException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return decodeWithImageDecoder(file);
        }

        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(file.getPath(), options);
        if (options.outWidth <= 0 || options.outHeight <= 0) {
            throw new IOException("Invalid receipt image dimensions.");
        }

        options.inJustDecodeBounds = false;
        options.inSampleSize = sampleSize(options.outWidth, options.outHeight);
        options.inPreferredConfig = Bitmap.Config.ARGB_8888;
        Bitmap bitmap = BitmapFactory.decodeFile(file.getPath(), options);
        if (bitmap == null) {
            throw new IOException("Could not decode the receipt image.");
        }

        try {
            Bitmap upright = applyExif(bitmap, file);
            if (upright != bitmap) {
                bitmap.recycle();
            }
            return upright;
        } catch (IOException | RuntimeException | OutOfMemoryError error) {
            bitmap.recycle();
            throw error;
        }
    }

    @RequiresApi(Build.VERSION_CODES.P)
    private static Bitmap decodeWithImageDecoder(File file) throws IOException {
        // ImageDecoder applies the encoded orientation, including mirrored EXIF orientations.
        return ImageDecoder.decodeBitmap(ImageDecoder.createSource(file), (decoder, info, source) -> {
            Size size = info.getSize();
            double scale = targetScale(size.getWidth(), size.getHeight());
            if (scale < 1) {
                int width = Math.max(1, (int) (size.getWidth() * scale));
                int height = Math.max(1, (int) (size.getHeight() * scale));
                decoder.setTargetSize(width, height);
            }
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB));
        });
    }

    private static Bitmap applyExif(Bitmap bitmap, File file) throws IOException {
        ExifInterface exif = new ExifInterface(file);
        int rotation = exif.getRotationDegrees();
        boolean flip = exif.isFlipped();
        if (rotation == 0 && !flip) {
            return bitmap;
        }

        Matrix transform = new Matrix();
        if (flip) {
            transform.setScale(-1, 1);
        }
        transform.postRotate(rotation);
        return Bitmap.createBitmap(bitmap, 0, 0, bitmap.getWidth(), bitmap.getHeight(), transform, true);
    }

    static double targetScale(int width, int height) {
        double edgeScale = (double) MAX_EDGE / Math.max(width, height);
        double pixelScale = Math.sqrt(MAX_PIXELS / ((double) width * height));
        return Math.min(1.0, Math.min(edgeScale, pixelScale));
    }

    static int sampleSize(int width, int height) {
        int sample = 1;
        while (targetScale(width, height) < 1) {
            sample *= 2;
            width = width / 2 + width % 2;
            height = height / 2 + height % 2;
        }
        return sample;
    }
}
