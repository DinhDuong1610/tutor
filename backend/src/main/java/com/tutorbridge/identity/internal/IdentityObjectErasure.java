package com.tutorbridge.identity.internal;
import com.tutorbridge.identity.api.ErasureObjectStore;
import com.tutorbridge.platform.api.ObjectStore;
import org.springframework.context.annotation.*;
import org.springframework.beans.factory.annotation.Qualifier;
@Configuration(proxyBeanMethods=false)
class IdentityObjectErasure {
    @Bean @Primary @EvidenceStore ObjectStore evidenceErasureObjectStore(
            @Qualifier("evidenceObjectStore") ObjectStore original,EvidenceStoreProperties properties) {
        return new ErasureObjectStore(original,properties.root());
    }
}
