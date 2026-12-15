package com.naufal.financialapp;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Point;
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
import com.google.mlkit.vision.barcode.BarcodeScanner;
import com.google.mlkit.vision.barcode.BarcodeScannerOptions;
import com.google.mlkit.vision.barcode.BarcodeScanning;
import com.google.mlkit.vision.barcode.common.Barcode;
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
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "ReceiptScanner")
public class ReceiptScannerPlugin extends Plugin {
    private static final String TAG = "ReceiptScanner";
    private static final String CAMERA_FILENAME = "receiptCameraFilename";
    private static final int CAMERA_GRANTS =
        Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    private static final long MAX_IMAGE_BYTES = 32L * 1024 * 1024;

    // Review ownership and preview consent are confined to the main thread.
    private ReceiptReviewSession reviewSession;
    private volatile boolean destroyed;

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

    @PluginMethod
    public void redact(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            ReceiptReviewSession session = matchingReview(call);
            if (session == null) {
                rejectExpiredReview(call);
                return;
            }
            long version = session.consent.beginRedaction();
            getBridge().execute(() -> renderPreview(call, session, version));
        });
    }

    private void renderPreview(PluginCall call, ReceiptReviewSession session, long version) {
        try {
            JSONObject data = call.getData();
            ReceiptPreviewConsent.Encoded encoded = session.render(readPrivateWords(data));
            getBridge().executeOnMainThread(() -> {
                ReceiptPreviewConsent.Preview preview = session.consent.publish(
                    version, encoded, session.aiEligible && ReceiptAi.isAvailable()
                );
                if (preview == null) {
                    rejectExpiredReview(call);
                    return;
                }
                JSObject response = new JSObject();
                response.put("image", preview.image);
                if (preview.id != null) {
                    response.put("previewId", preview.id);
                }
                call.resolve(response);
            });
        } catch (JSONException | IllegalArgumentException error) {
            call.reject("Receipt redaction requires valid private words and image geometry.", "INVALID_REDACTION");
        } catch (IllegalStateException error) {
            rejectExpiredReview(call);
        } catch (ReceiptReviewSession.ImageTooLargeException error) {
            call.reject("The redacted receipt is too large to preview.", "REDACTION_TOO_LARGE");
        } catch (IOException | RuntimeException | OutOfMemoryError error) {
            call.reject("Could not render a redacted receipt.", "REDACTION_FAILED");
        }
    }

    @PluginMethod
    public void analyze(PluginCall call) {
        getBridge().executeOnMainThread(() -> analyzePreview(call));
    }

    private void analyzePreview(PluginCall call) {
        ReceiptReviewSession session = matchingReview(call);
        if (!ReceiptAi.isAvailable() || session == null || !session.aiEligible) {
            call.reject("Receipt AI is unavailable for this review.", "AI_UNAVAILABLE");
            return;
        }

        Set<String> fields;
        try {
            fields = readAiFields(call.getData());
        } catch (JSONException error) {
            call.reject("Receipt AI requires a non-empty list of supported fields.", "AI_FAILED");
            return;
        }

        String previewId = call.getString("previewId");
        if (session.consent.isAnalyzing(previewId)) {
            call.reject("Receipt analysis is already in progress.", "AI_FAILED");
            return;
        }
        Object request = new Object();
        byte[] jpeg = session.consent.beginAnalysis(previewId, request);
        if (jpeg == null) {
            call.reject("Receipt preview is unavailable or has expired.", "AI_UNAVAILABLE");
            return;
        }

        try {
            session.consent.setCancellation(ReceiptAi.analyze(jpeg, fields, call.getString("idToken"), (json, errorCode) -> {
                if (destroyed) {
                    return;
                }
                if (!session.consent.finishAnalysis(request)) {
                    call.reject("Receipt preview is unavailable or has expired.", "AI_UNAVAILABLE");
                } else if (errorCode != null) {
                    call.reject("Receipt analysis could not be completed.", errorCode);
                } else {
                    JSObject response = new JSObject();
                    response.put("json", json);
                    call.resolve(response);
                }
            }));
        } catch (RuntimeException error) {
            session.consent.finishAnalysis(request);
            call.reject("Receipt analysis could not be started.", "AI_FAILED");
        }
    }

    private ReceiptReviewSession matchingReview(PluginCall call) {
        ReceiptReviewSession session = reviewSession;
        return !destroyed && session != null && session.id.equals(call.getString("reviewId")) ? session : null;
    }

    private static Set<String> readAiFields(JSONObject data) throws JSONException {
        JSONArray fields = data.getJSONArray("fields");
        if (fields.length() == 0 || fields.length() > 3) {
            throw new JSONException("Unsupported receipt fields.");
        }
        Set<String> result = new LinkedHashSet<>();
        for (int index = 0; index < fields.length(); index++) {
            Object field = fields.get(index);
            if (!"amountIdr".equals(field) && !"merchant".equals(field) && !"items".equals(field)) {
                throw new JSONException("Unsupported receipt field.");
            }
            result.add((String) field);
        }
        return result;
    }

    @PluginMethod
    public void discard(PluginCall call) {
        String id = call.getString("reviewId");
        getBridge().executeOnMainThread(() -> {
            if (reviewSession != null && reviewSession.id.equals(id)) {
                releaseReview();
            }
            call.resolve();
        });
    }

    private void releaseReview() {
        ReceiptReviewSession session = reviewSession;
        reviewSession = null;
        if (session != null) {
            session.close();
        }
    }

    private static void rejectExpiredReview(PluginCall call) {
        call.reject("Receipt review is unavailable or has expired.", "REVIEW_UNAVAILABLE");
    }

    private static List<String> readPrivateWords(JSONObject data) throws JSONException {
        JSONArray words = data.getJSONArray("privateWords");
        List<String> result = new ArrayList<>(words.length());
        for (int index = 0; index < words.length(); index++) {
            Object word = words.get(index);
            if (!(word instanceof String)) {
                throw new JSONException("Private words must be strings.");
            }
            result.add((String) word);
        }
        return result;
    }

    private void launchScan(PluginCall call, boolean useCamera) {
        if (scanInProgress) {
            call.reject("A receipt scan is already in progress.", "SCAN_IN_PROGRESS");
            return;
        }

        if (destroyed) {
            call.reject("Receipt scanner is unavailable.", "SCANNER_UNAVAILABLE");
            return;
        }
        releaseReview();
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
     * which reads far better than a raw photo. Use it only when already installed.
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
                    if (destroyed) {
                        return;
                    }
                    if (availability.areModulesAvailable()) {
                        startDocumentScanner(call, scanner);
                        return;
                    }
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
                if (destroyed) {
                    return;
                }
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
        if (destroyed) {
            return;
        }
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
            if (destroyed) {
                deleteImage(captured);
                return;
            }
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
        if (destroyed) {
            bitmap.recycle();
            return;
        }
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
                if (destroyed || !task.isSuccessful()) {
                    bitmap.recycle();
                    if (!destroyed) {
                        rejectScan(call, "Could not recognize receipt text.", "OCR_FAILED");
                    }
                    return;
                }
                completeRecognition(call, bitmap, task.getResult());
            });
        } catch (RuntimeException | OutOfMemoryError error) {
            recognizer.close();
            bitmap.recycle();
            getBridge().executeOnMainThread(
                () -> rejectScan(call, "Could not recognize receipt text.", "OCR_FAILED")
            );
        }
    }

    private void completeRecognition(PluginCall call, Bitmap bitmap, Text recognized) {
        String text = recognized.getText();
        ReceiptReviewSession review = null;
        try {
            List<ReceiptRows.Line> lines = readLines(recognized);
            if (!lines.isEmpty() && lines.stream().allMatch(line -> line.hasGeometry)) {
                text = ReceiptRows.join(lines);
            }
            if (call.getBoolean("preparePrivacy", false)) {
                boolean aiEligible = ReceiptAi.isAvailable() && !text.trim().isEmpty()
                    && !ReceiptPaymentProof.matches(recognized.getText())
                    && !ReceiptPaymentProof.matches(text);
                review = new ReceiptReviewSession(bitmap, lines, aiEligible);
            }
        } catch (RuntimeException | OutOfMemoryError error) {
            Log.w(TAG, "Receipt geometry or privacy review unavailable.");
        } finally {
            if (review == null) {
                bitmap.recycle();
            }
        }

        if (review == null) {
            resolveScan(call, text, null);
        } else {
            findBarcodeBounds(call, text, bitmap, review);
        }
    }

    private void findBarcodeBounds(PluginCall call, String text, Bitmap bitmap, ReceiptReviewSession review) {
        BarcodeScanner scanner;
        try {
            scanner = BarcodeScanning.getClient(new BarcodeScannerOptions.Builder()
                .enableAllPotentialBarcodes()
                .build());
        } catch (RuntimeException | OutOfMemoryError error) {
            review.close();
            resolveScan(call, text, null);
            return;
        }

        try {
            scanner.process(InputImage.fromBitmap(bitmap, 0)).addOnCompleteListener(task -> {
                scanner.close();
                if (task.isSuccessful() && !destroyed) {
                    try {
                        List<Rect> bounds = new ArrayList<>();
                        for (Barcode barcode : task.getResult()) {
                            bounds.add(barcode.getBoundingBox());
                        }
                        review.setBarcodeBounds(bounds);
                        resolveScan(call, text, review);
                        return;
                    } catch (RuntimeException | OutOfMemoryError error) {
                        Log.w(TAG, "Barcode geometry unavailable for receipt privacy review.");
                    }
                }
                review.close();
                resolveScan(call, text, null);
            });
        } catch (RuntimeException | OutOfMemoryError error) {
            scanner.close();
            review.close();
            resolveScan(call, text, null);
        }
    }

    private void resolveScan(PluginCall call, String text, ReceiptReviewSession review) {
        if (destroyed) {
            if (review != null) review.close();
            return;
        }
        reviewSession = review;
        scanInProgress = false;
        JSObject response = new JSObject();
        response.put("text", text);
        if (review != null) {
            response.put("reviewId", review.id);
        }
        call.resolve(response);
    }

    private static List<ReceiptRows.Line> readLines(Text recognized) {
        List<ReceiptRows.Line> lines = new ArrayList<>();
        for (Text.TextBlock block : recognized.getTextBlocks()) {
            for (Text.Line line : block.getLines()) {
                if (!line.getText().trim().isEmpty()) {
                    lines.add(readLine(line));
                }
            }
        }
        return lines;
    }

    private static ReceiptRows.Line readLine(Text.Line line) {
        String text = line.getText();
        Point[] corners = line.getCornerPoints();
        if (corners != null && corners.length == 4) {
            double[] xs = { corners[0].x, corners[1].x, corners[2].x, corners[3].x };
            double[] ys = { corners[0].y, corners[1].y, corners[2].y, corners[3].y };
            ReceiptRows.Line located = new ReceiptRows.Line(text, xs, ys);
            if (located.hasGeometry) {
                return located;
            }
        }
        Rect box = line.getBoundingBox();
        if (box != null && !box.isEmpty()) {
            return new ReceiptRows.Line(text, new double[] { box.left, box.right, box.right, box.left },
                new double[] { box.top, box.top, box.bottom, box.bottom });
        }
        return new ReceiptRows.Line(text);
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
    protected void handleOnDestroy() {
        destroyed = true;
        releaseReview();
        if (documentCallId != null) {
            PluginCall call = getBridge().getSavedCall(documentCallId);
            if (call != null) {
                getBridge().releaseCall(call);
            }
            documentCallId = null;
        }
        if (!getActivity().isChangingConfigurations()) {
            deleteImage(releaseCameraFile());
        }
        super.handleOnDestroy();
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
