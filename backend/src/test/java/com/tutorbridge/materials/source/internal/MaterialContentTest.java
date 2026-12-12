package com.tutorbridge.materials.source.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tutorbridge.platform.api.ApiException;
import com.tutorbridge.platform.api.ObjectStore;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class MaterialContentTest {

    private static final byte[] BYTES = "%PDF-1.7 synthetic upload".getBytes(StandardCharsets.US_ASCII);
    private static final String PDF = "application/pdf";
    private final String objectKey = UUID.randomUUID().toString();

    @TempDir
    Path dir;
    private ObjectStore store;
    private MaterialContent content;

    @BeforeEach
    void setUp() {
        store = ObjectStore.local(dir, "test.materials.dir");
        content = new MaterialContent(store);
    }

    private static String sha(byte[] bytes) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
    }

    @Test
    void AC_UC10_02_staged_bytes_are_private_until_committed_and_verified_again_on_complete() throws Exception {
        try (ObjectStore.Staged staged = content.stage(PDF, BYTES.length, sha(BYTES), PDF, sha(BYTES),
                new ByteArrayInputStream(BYTES))) {
            assertThat(store.exists(objectKey)).isFalse();
            staged.commit(objectKey);
        }
        content.verify(objectKey, BYTES.length, sha(BYTES));
        assertThat(Files.readAllBytes(dir.resolve("objects").resolve(objectKey))).isEqualTo(BYTES);
        // Complete must check the actual stored object, even after an accepted PUT.
        Files.write(dir.resolve("objects").resolve(objectKey), new byte[BYTES.length]);
        assertThatThrownBy(() -> content.verify(objectKey, BYTES.length, sha(BYTES)))
                .isInstanceOf(ApiException.class).hasMessage("MATERIAL_CONTENT_MISMATCH");
    }

    @Test
    void AC_UC10_02_wrong_declared_headers_are_rejected_before_reading_the_body() throws Exception {
        var body = new ByteArrayInputStream(BYTES);
        for (String type : new String[] {"image/png", "invalid", ""}) {
            assertThatThrownBy(() -> content.stage(PDF, BYTES.length, sha(BYTES), type, sha(BYTES), body))
                    .isInstanceOf(ApiException.class).hasMessage("VALIDATION_FAILED");
        }
        assertThatThrownBy(() -> content.stage(PDF, BYTES.length, sha(BYTES), PDF, "0".repeat(64), body))
                .isInstanceOf(ApiException.class).hasMessage("VALIDATION_FAILED");
        assertThat(body.available()).isEqualTo(BYTES.length);
    }

    @Test
    void AC_UC10_02_a_wrong_body_does_not_replace_accepted_bytes_or_leave_staging_files() throws Exception {
        try (ObjectStore.Staged staged = content.stage(PDF, BYTES.length, sha(BYTES), PDF, sha(BYTES),
                new ByteArrayInputStream(BYTES))) {
            staged.commit(objectKey);
        }
        assertThatThrownBy(() -> content.stage(PDF, BYTES.length, sha(BYTES), PDF, sha(BYTES),
                new ByteArrayInputStream(new byte[BYTES.length])))
                .isInstanceOf(ApiException.class).hasMessage("VALIDATION_FAILED");
        assertThat(Files.readAllBytes(dir.resolve("objects").resolve(objectKey))).isEqualTo(BYTES);
        try (var staged = Files.list(dir.resolve("tmp"))) {
            assertThat(staged).isEmpty();
        }
    }

    @Test
    void AC_UC10_02_oversized_body_is_bounded_and_short_body_is_rejected() throws Exception {
        var large = new ByteArrayInputStream(new byte[1000]);
        assertThatThrownBy(() -> content.stage(PDF, BYTES.length, sha(BYTES), PDF, sha(BYTES), large))
                .isInstanceOf(ApiException.class);
        assertThat(large.available()).isEqualTo(1000 - BYTES.length - 1);
        assertThatThrownBy(() -> content.stage(PDF, BYTES.length, sha(BYTES), PDF, sha(BYTES),
                new ByteArrayInputStream(new byte[1])))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void AC_UC10_02_complete_distinguishes_missing_and_truncated_stored_content() throws Exception {
        assertThatThrownBy(() -> content.verify(objectKey, BYTES.length, sha(BYTES)))
                .isInstanceOf(ApiException.class).hasMessage("MATERIAL_CONTENT_MISSING");
        try (ObjectStore.Staged staged = store.stage(new ByteArrayInputStream(new byte[1]), BYTES.length)) {
            staged.commit(objectKey);
        }
        assertThatThrownBy(() -> content.verify(objectKey, BYTES.length, sha(BYTES)))
                .isInstanceOf(ApiException.class).hasMessage("MATERIAL_CONTENT_MISMATCH");
    }
}
