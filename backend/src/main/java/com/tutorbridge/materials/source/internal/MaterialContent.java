package com.tutorbridge.materials.source.internal;

import com.tutorbridge.platform.api.ApiException;
import com.tutorbridge.platform.api.ObjectStore;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.NoSuchFileException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.InvalidMediaTypeException;
import org.springframework.http.MediaType;

/**
 * Byte checks shared by TX07 PUT and complete. Runs outside database transactions (INV-18).
 * The caller checks ownership and ticket arrival before staging, then closes the returned stage even
 * when authorization or state changes prevent committing it. Format safety belongs to TX08: matching
 * these declarations never makes a source READY or safe to serve as an original.
 */
final class MaterialContent {

    private final ObjectStore store;

    MaterialContent(ObjectStore store) {
        this.store = store;
    }

    /** Does not replace stored bytes until the caller explicitly commits the validated stage. */
    ObjectStore.Staged stage(String mediaType, int sizeBytes, String sha256, String contentType,
            String headerSha256, InputStream body) throws IOException {
        if (!sameType(mediaType, contentType) || !sha256.equals(headerSha256)) {
            throw invalid();
        }
        ObjectStore.Staged staged = store.stage(body, sizeBytes);
        try {
            if (staged.size() != sizeBytes || !staged.sha256().equals(sha256)) {
                throw invalid();
            }
            return staged;
        } catch (RuntimeException failure) {
            try {
                staged.close();
            } catch (IOException cleanup) {
                failure.addSuppressed(cleanup);
            }
            throw failure;
        }
    }

    /** Re-reads the committed object, bounded at the declared size plus one byte. */
    void verify(String objectKey, int sizeBytes, String sha256) throws IOException {
        try (InputStream bytes = store.open(objectKey)) {
            MessageDigest digest = digest();
            byte[] buffer = new byte[64 * 1024];
            long size = 0;
            long bound = (long) sizeBytes + 1;
            int read;
            while (size < bound
                    && (read = bytes.read(buffer, 0, (int) Math.min(buffer.length, bound - size))) != -1) {
                size += read;
                digest.update(buffer, 0, read);
            }
            if (size != sizeBytes || !HexFormat.of().formatHex(digest.digest()).equals(sha256)) {
                throw new ApiException(HttpStatus.CONFLICT, "MATERIAL_CONTENT_MISMATCH",
                        "Tệp đã lưu không khớp với thông tin đã khai. Vui lòng tải lại.");
            }
        } catch (NoSuchFileException missing) {
            throw new ApiException(HttpStatus.CONFLICT, "MATERIAL_CONTENT_MISSING",
                    "Chưa có nội dung tệp. Vui lòng tải tệp trước khi hoàn tất.");
        }
    }

    private static boolean sameType(String declared, String received) {
        if (received == null) {
            return false;
        }
        try {
            return MediaType.parseMediaType(declared).equalsTypeAndSubtype(MediaType.parseMediaType(received));
        } catch (InvalidMediaTypeException invalid) {
            return false;
        }
    }

    private static MessageDigest digest() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private static ApiException invalid() {
        return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "VALIDATION_FAILED",
                "Loại tệp, kích thước hoặc mã SHA-256 không khớp với thông tin đã khai.");
    }
}
