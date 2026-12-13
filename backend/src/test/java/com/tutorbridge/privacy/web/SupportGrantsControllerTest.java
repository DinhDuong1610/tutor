package com.tutorbridge.privacy.web;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.tutorbridge.materials.access.api.SupportOriginals;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.privacy.internal.SupportGrantsService;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.StaticListableBeanFactory;

class SupportGrantsControllerTest {
    final SupportGrantsService grants = mock(SupportGrantsService.class);
    final Actor support = new Actor(UUID.randomUUID(), Actor.Role.ADMIN, UUID.randomUUID());
    final UUID grantId = UUID.randomUUID(), versionId = UUID.randomUUID();

    static class Bytes extends ByteArrayInputStream {
        boolean closed;
        Bytes() { super(new byte[]{1, 2, 3}); }
        @Override public void close() throws IOException { closed = true; super.close(); }
    }

    SupportGrantsController controller(SupportOriginals storage) {
        var beans = new StaticListableBeanFactory();
        if (storage != null) beans.addBean("originals", storage);
        when(grants.original(eq(support), eq(grantId), anyBoolean()))
                .thenReturn(new SupportGrantsService.OriginalScope(versionId));
        return new SupportGrantsController(grants, beans.getBeanProvider(SupportOriginals.class));
    }

    @Test void AC_UC14_01_only_pdf_and_text_stream_inline_after_two_authorization_checks() throws Exception {
        for (String mediaType : new String[]{"application/pdf", "text/plain"}) {
            reset(grants);
            var bytes = new Bytes();
            SupportOriginals storage = mock(SupportOriginals.class);
            when(storage.open(versionId)).thenReturn(Optional.of(new SupportOriginals.Original(mediaType, 3, bytes)));
            var response = controller(storage).original(support, grantId);
            assertThat(response.getHeaders().getContentType().toString()).isEqualTo(mediaType);
            assertThat(response.getHeaders().getFirst("Content-Disposition")).isEqualTo("inline");
            assertThat(response.getHeaders().getFirst("X-Content-Type-Options")).isEqualTo("nosniff");
            assertThat(response.getHeaders().getContentLength()).isEqualTo(3);
            var order = inOrder(grants, storage);
            order.verify(grants).original(support, grantId, false);
            order.verify(storage).open(versionId);
            order.verify(grants).original(support, grantId, true);
            try (var stream = response.getBody().getInputStream()) {
                assertThat(stream.readAllBytes()).containsExactly((byte) 1, (byte) 2, (byte) 3);
            }
            assertThat(bytes.closed).isTrue();
        }
    }

    @Test void AC_UC14_01_other_media_are_rejected_and_the_opened_stream_is_closed() {
        for (String mediaType : new String[]{"application/octet-stream", "text/html", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}) {
            reset(grants);
            var bytes = new Bytes();
            var controller = controller(id -> Optional.of(new SupportOriginals.Original(mediaType, 3, bytes)));
            assertThatThrownBy(() -> controller.original(support, grantId))
                    .isInstanceOf(com.tutorbridge.platform.api.ApiException.class);
            assertThat(bytes.closed).isTrue();
            verify(grants, never()).original(support, grantId, true);
        }
    }

    @Test void INV_22_43_revocation_during_storage_open_blocks_response_and_closes_stream() {
        var bytes = new Bytes();
        var controller = controller(id -> Optional.of(new SupportOriginals.Original("application/pdf", 3, bytes)));
        when(grants.original(support, grantId, true)).thenThrow(SupportGrantsService.unavailable());
        assertThatThrownBy(() -> controller.original(support, grantId))
                .isInstanceOf(com.tutorbridge.platform.api.ApiException.class);
        assertThat(bytes.closed).isTrue();
    }

    @Test void AC_UC14_01_missing_provider_or_purged_bytes_fail_closed_without_read_audit() {
        assertThatThrownBy(() -> controller(null).original(support, grantId))
                .isInstanceOf(com.tutorbridge.platform.api.ApiException.class);
        assertThatThrownBy(() -> controller(id -> Optional.empty()).original(support, grantId))
                .isInstanceOf(com.tutorbridge.platform.api.ApiException.class);
        verify(grants, never()).original(support, grantId, true);
    }
}
