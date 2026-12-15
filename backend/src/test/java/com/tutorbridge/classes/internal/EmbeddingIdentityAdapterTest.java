package com.tutorbridge.classes.internal;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.tutorbridge.identity.api.Parties;
import java.util.*;
import org.junit.jupiter.api.Test;

class EmbeddingIdentityAdapterTest {
    @Test void M13_adapter_fails_closed_and_uses_identity_tutor_cursor_and_structured_profile() {
        var parties=mock(Parties.class);
        var adapter=new EmbeddingIdentityAdapter(parties);
        UUID tutor=UUID.randomUUID(),profile=UUID.randomUUID(),student=UUID.randomUUID();
        when(parties.familyDisplayNames(student)).thenReturn(List.of());
        assertThat(adapter.familyNames(student)).isEmpty();
        var p=new Parties.EmbeddingProfile(tutor,profile,"Nguyễn An dạy đại số",List.of("FOUNDATION"),List.of("CANH_DIEU"),List.of("PATIENT_EXPLAINING"),"Nguyễn An");
        when(parties.embeddingProfiles(tutor,100)).thenReturn(List.of(p));
        when(parties.embeddingProfile(profile)).thenReturn(Optional.of(p));
        var page=adapter.profiles(tutor,100);
        assertThat(page).containsExactly(adapter.profile(profile).orElseThrow());
        assertThat(page.getFirst().tutorId()).isEqualTo(tutor);
        var text=EmbeddingText.build(page.getFirst());
        assertThat(text.text()).contains("FOUNDATION","CANH_DIEU","PATIENT_EXPLAINING").doesNotContain("Nguyễn","An");
        when(parties.supportsTeachingMode(profile,"IN_PERSON")).thenReturn(true);
        assertThat(adapter.supports(profile,"IN_PERSON")).isTrue();
        verify(parties).embeddingProfiles(tutor,100);
        when(parties.familyDisplayNames(student)).thenThrow(new org.springframework.dao.QueryTimeoutException("timeout"));
        assertThatThrownBy(() -> adapter.familyNames(student))
                .isInstanceOfSatisfying(com.tutorbridge.platform.api.ApiException.class, ex -> {
                    assertThat(ex.status()).isEqualTo(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE);
                    assertThat(ex.code()).isEqualTo("EMBEDDING_IDENTITY_UNAVAILABLE");
                });
    }
}
