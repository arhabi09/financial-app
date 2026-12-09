package com.naufal.financialapp;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Log;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.PickVisualMediaRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.common.moduleinstall.ModuleInstall;
import com.google.android.gms.common.moduleinstall.ModuleInstallClient;
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanner;
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.TimeUnit;

@CapacitorPlugin(name = "ReceiptScanner")
public class ReceiptScannerPlugin extends Plugin {
    private static final String TAG = "ReceiptScanner";
    private static final String CAMERA_FILENAME = "receiptCameraFilename";
    private static final int CAMERA_GRANTS =
        Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    private static final long MAX_IMAGE_BYTES = 32L * 1024 * 1024;

    // Accessed on the main thread together with Capacitor's activity callbacks.
    private boolean scanInProgress;
    private boolean awaitingResult;
    private File cameraFile;
    private ActivityResultLauncher<IntentSenderRequest> documentLauncher;
    private String documentCallId;

    @Override
    public void load() {
        // Register while the activity is being created, as the Activity Result API requires.
        documentLauncher = getActivity().registerForActivityResult(
            new ActivityResultContracts.StartIntentSenderForResult(),
            this::onDocumentResult
        );
    }

    @PluginMethod
    public void scan(PluginCall call) {
        String source = call.getString("source");
        if (!"camera".equals(source) && !"gallery".equals(source)) {
            call.reject("Receipt source must be camera or gallery.", "INVALID_SOURCE");
            return;
        }

        getBridge().executeOnMainThread(() -> launchScan(call, "camera".equals(source)));
    }

    private void launchScan(PluginCall call, boolean useCamera) {
        if (scanInProgress) {
            call.reject("A receipt scan is already in progress.", "SCAN_IN_PROGRESS");
            return;
        }

        scanInProgress = true;
        removeStaleImages(cameraDirectory());
        removeStaleImages(galleryDirectory());
        if (useCamera && documentLauncher != null) {
            launchDocumentScanner(call);
        } else {
            launchPicker(call, useCamera);
        }
    }

    /**
     * Google's document scanner finds the receipt's edges, straightens it and removes shadows,
     * which reads far better than a raw photo. Play services downloads the scanner on first use;
     * until it is installed, or without Play services, the camera app takes the photo instead.
     */
    private void launchDocumentScanner(PluginCall call) {
        GmsDocumentScannerOptions options = new GmsDocumentScannerOptions.Builder()
            .setGalleryImportAllowed(false)
            .setPageLimit(1)
            .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
            .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
            .build();
        getBridge().saveCall(call);
        documentCallId = call.getCallbackId();
        try {
            GmsDocumentScanner scanner = GmsDocumentScanning.getClient(options);
            ModuleInstallClient modules = ModuleInstall.getClient(getContext());
            modules.areModulesAvailable(scanner)
                .addOnSuccessListener(availability -> {
                    if (availability.areModulesAvailable()) {
                        startDocumentScanner(call, scanner);
                        return;
                    }
                    // Its own screen would only report an error, so download it for the next scan.
                    modules.installModules(ModuleInstallRequest.newBuilder().addApi(scanner).build());
                    fallBackToCamera(call, null);
                })
                .addOnFailureListener(error -> fallBackToCamera(call, error));
        } catch (RuntimeException error) {
            fallBackToCamera(call, error);
        }
    }

    private void startDocumentScanner(PluginCall call, GmsDocumentScanner scanner) {
        scanner.getStartScanIntent(getActivity())
            .addOnSuccessListener(sender -> {
                try {
                    awaitingResult = true;
                    documentLauncher.launch(new IntentSenderRequest.Builder(sender).build());
                } catch (RuntimeException error) {
                    fallBackToCamera(call, error);
                }
            })
            .addOnFailureListener(error -> fallBackToCamera(call, error));
    }

    private void fallBackToCamera(PluginCall call, Exception error) {
        Log.w(TAG, "Document scanner unavailable; using the camera app.", error);
        awaitingResult = false;
        documentCallId = null;
        getBridge().releaseCall(call);
        launchPicker(call, true);
    }

    private void onDocumentResult(ActivityResult result) {
        awaitingResult = false;
        PluginCall call = documentCallId == null ? null : getBridge().getSavedCall(documentCallId);
        documentCallId = null;
        if (call == null) {
            scanInProgress = false;
            return;
        }
        getBridge().releaseCall(call);

        GmsDocumentScanningResult scan = result.getResultCode() == Activity.RESULT_OK
            ? GmsDocumentScanningResult.fromActivityResultIntent(result.getData())
            : null;
        List<GmsDocumentScanningResult.Page> pages = scan == null ? null : scan.getPages();
        if (pages == null || pages.isEmpty()) {
            scanInProgress = false;
            JSObject response = new JSObject();
            response.put("cancelled", true);
            call.resolve(response);
            return;
        }
        Uri page = pages.get(0).getImageUri();
        getBridge().execute(() -> readAndRecognize(call, false, null, page));
    }

    private void launchPicker(PluginCall call, boolean useCamera) {
        try {
            Intent intent;
            if (useCamera) {
                cameraFile = createTempImage(cameraDirectory());
                Uri output = cameraUri(cameraFile);
                intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                intent.putExtra(MediaStore.EXTRA_OUTPUT, output);
                intent.setClipData(ClipData.newRawUri("Receipt photo", output));
                intent.addFlags(CAMERA_GRANTS);
            } else {
                PickVisualMediaRequest request = new PickVisualMediaRequest.Builder()
                    .setMediaType(ActivityResultContracts.PickVisualMedia.ImageOnly.INSTANCE)
                    .build();
                intent = new ActivityResultContracts.PickVisualMedia().createIntent(getContext(), request);
            }
            awaitingResult = true;
            startActivityForResult(call, intent, "onScanResult");
        } catch (ActivityNotFoundException error) {
            failLaunch(
                call,
                useCamera ? "No camera app is available." : "No photo picker is available.",
                useCamera ? "CAMERA_UNAVAILABLE" : "GALLERY_UNAVAILABLE"
            );
        } catch (IOException | RuntimeException error) {
            failLaunch(call, "Could not start the receipt scan.", "SCAN_LAUNCH_FAILED");
        }
    }

    @ActivityCallback
    private void onScanResult(PluginCall call, ActivityResult result) {
        awaitingResult = false;
        File captured = releaseCameraFile();

        if (call == null || result.getResultCode() != Activity.RESULT_OK) {
            deleteImage(captured);
            scanInProgress = false;
            if (call != null) {
                JSObject response = new JSObject();
                response.put("cancelled", true);
                call.resolve(response);
            }
            return;
        }

        Intent data = result.getData();
        Uri selected = data == null ? null : data.getData();
        boolean useCamera = "camera".equals(call.getString("source"));
        getBridge().execute(() -> readAndRecognize(call, useCamera, captured, selected));
    }

    private void readAndRecognize(PluginCall call, boolean useCamera, File captured, Uri selected) {
        try {
            recognize(call, readImage(useCamera, captured, selected));
        } catch (ImageTooLargeException error) {
            getBridge().executeOnMainThread(
                () -> rejectScan(call, "Receipt images must be 32 MiB or smaller.", "IMAGE_TOO_LARGE")
            );
        } catch (IOException | RuntimeException | OutOfMemoryError error) {
            getBridge().executeOnMainThread(
                () -> rejectScan(call, "Could not read the receipt image.", "IMAGE_READ_FAILED")
            );
        }
    }

    private Bitmap readImage(boolean useCamera, File captured, Uri selected) throws IOException {
        File file = captured;
        try {
            if (!useCamera) {
                String scheme = selected == null ? null : selected.getScheme();
                if (!ContentResolver.SCHEME_CONTENT.equals(scheme) && !isOwnCacheFile(selected)) {
                    throw new IOException("The picker did not return an image URI.");
                }
                file = createTempImage(galleryDirectory());
                copyImage(selected, file);
                if (ContentResolver.SCHEME_FILE.equals(scheme)) {
                    deleteImage(new File(selected.getPath()));
                }
            }

            long size = file == null ? 0 : file.length();
            if (size > MAX_IMAGE_BYTES) {
                throw new ImageTooLargeException();
            }
            if (size == 0) {
                throw new IOException("Missing receipt image.");
            }
            return ReceiptImageDecoder.decode(file);
        } finally {
            deleteImage(file);
        }
    }

    private void recognize(PluginCall call, Bitmap bitmap) {
        TextRecognizer recognizer;
        try {
            recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        } catch (RuntimeException | OutOfMemoryError error) {
            bitmap.recycle();
            getBridge().executeOnMainThread(
                () -> rejectScan(call, "Could not recognize receipt text.", "OCR_FAILED")
            );
            return;
        }

        try {
            recognizer.process(InputImage.fromBitmap(bitmap, 0)).addOnCompleteListener(task -> {
                recognizer.close();
                bitmap.recycle();
                if (task.isSuccessful()) {
                    scanInProgress = false;
                    JSObject response = new JSObject();
                    response.put("text", readVisualRows(task.getResult()));
                    call.resolve(response);
                } else {
                    rejectScan(call, "Could not recognize receipt text.", "OCR_FAILED");
                }
            });
        } catch (RuntimeException | OutOfMemoryError error) {
            recognizer.close();
            bitmap.recycle();
            getBridge().executeOnMainThread(
                () -> rejectScan(call, "Could not recognize receipt text.", "OCR_FAILED")
            );
        }
    }

    private static String readVisualRows(Text recognized) {
        List<Text.Line> lines = new ArrayList<>();
        for (Text.TextBlock block : recognized.getTextBlocks()) {
            for (Text.Line line : block.getLines()) {
                if (line.getBoundingBox() != null) lines.add(line);
            }
        }
        if (lines.isEmpty()) return recognized.getText();
        lines.sort(Comparator.comparingInt(line -> line.getBoundingBox().centerY()));

        // ML Kit groups columns into different blocks. Join fragments by their physical row.
        StringBuilder result = new StringBuilder();
        List<Text.Line> row = new ArrayList<>();
        Rect first = null;
        for (Text.Line line : lines) {
            Rect box = line.getBoundingBox();
            if (first != null && box.centerY() - first.centerY()
                > Math.max(3, Math.min(first.height(), box.height()) * 0.75f)) {
                appendRow(result, row);
                row.clear();
                first = null;
            }
            if (first == null) first = box;
            row.add(line);
        }
        appendRow(result, row);
        return result.toString();
    }

    private static void appendRow(StringBuilder result, List<Text.Line> row) {
        row.sort(Comparator.comparingInt(line -> line.getBoundingBox().left));
        if (result.length() > 0) result.append('\n');
        for (int index = 0; index < row.size(); index++) {
            if (index > 0) result.append(' ');
            result.append(row.get(index).getText());
        }
    }

    /** The document scanner hands back a file in this app's cache; accept no other file URI. */
    private boolean isOwnCacheFile(Uri uri) {
        if (uri == null || !ContentResolver.SCHEME_FILE.equals(uri.getScheme()) || uri.getPath() == null) {
            return false;
        }
        try {
            String cache = getContext().getCacheDir().getCanonicalPath() + File.separator;
            return new File(uri.getPath()).getCanonicalPath().startsWith(cache);
        } catch (IOException error) {
            return false;
        }
    }

    private void copyImage(Uri uri, File destination) throws IOException {
        try (
            InputStream input = getContext().getContentResolver().openInputStream(uri);
            FileOutputStream output = new FileOutputStream(destination)
        ) {
            if (input == null) {
                throw new IOException("The receipt image is unavailable.");
            }
            byte[] buffer = new byte[32 * 1024];
            long total = 0;
            int count;
            while ((count = input.read(buffer)) != -1) {
                total += count;
                if (total > MAX_IMAGE_BYTES) {
                    throw new ImageTooLargeException();
                }
                output.write(buffer, 0, count);
            }
        }
    }

    private static final class ImageTooLargeException extends IOException {}

    private File cameraDirectory() {
        return new File(getContext().getCacheDir(), "receipt-scanner/camera");
    }

    private File galleryDirectory() {
        return new File(getContext().getCacheDir(), "receipt-scanner/gallery");
    }

    private static File createTempImage(File directory) throws IOException {
        if (!directory.isDirectory() && !directory.mkdirs() && !directory.isDirectory()) {
            throw new IOException("Could not create the receipt cache directory.");
        }
        return File.createTempFile("receipt-", ".jpg", directory);
    }

    private Uri cameraUri(File file) {
        return FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".receipt-scanner", file);
    }

    private File releaseCameraFile() {
        File file = cameraFile;
        cameraFile = null;
        if (file != null) {
            try {
                getContext().revokeUriPermission(cameraUri(file), CAMERA_GRANTS);
            } catch (RuntimeException error) {
                Log.w(TAG, "Could not revoke the receipt capture URI.");
            }
        }
        return file;
    }

    private void failLaunch(PluginCall call, String message, String code) {
        awaitingResult = false;
        deleteImage(releaseCameraFile());
        rejectScan(call, message, code);
    }

    private void rejectScan(PluginCall call, String message, String code) {
        scanInProgress = false;
        call.reject(message, code);
    }

    private static void deleteImage(File file) {
        if (file != null && !file.delete() && file.exists()) {
            Log.w(TAG, "Could not delete a temporary receipt image.");
        }
    }

    private static void removeStaleImages(File directory) {
        // Recover files left behind when Android kills the process before it can receive a result.
        File[] images = directory.listFiles();
        if (images == null) {
            return;
        }
        long cutoff = System.currentTimeMillis() - TimeUnit.DAYS.toMillis(1);
        for (File image : images) {
            if (image.lastModified() < cutoff) {
                deleteImage(image);
            }
        }
    }

    @Override
    protected Bundle saveInstanceState() {
        if (!awaitingResult) {
            return null;
        }
        Bundle state = super.saveInstanceState();
        if (state != null && cameraFile != null) {
            state.putString(CAMERA_FILENAME, cameraFile.getName());
        }
        return state;
    }

    @Override
    protected void restoreState(Bundle state) {
        scanInProgress = true;
        awaitingResult = true;
        String filename = state.getString(CAMERA_FILENAME);
        if (filename != null && filename.matches("receipt-[0-9]+\\.jpg")) {
            cameraFile = new File(cameraDirectory(), filename);
        }
    }
}
