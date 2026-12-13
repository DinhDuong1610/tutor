package com.tutorbridge.materials.source.internal;
import com.tutorbridge.identity.api.ErasureObjectStore;
import com.tutorbridge.platform.api.ObjectStore;
import java.nio.file.Path;
import org.springframework.context.annotation.*;
import org.springframework.beans.factory.annotation.*;
@Configuration(proxyBeanMethods=false)
class MaterialObjectErasure {
    @Bean @Primary @MaterialStore ObjectStore materialErasureObjectStore(
            @Qualifier("materialObjectStore") ObjectStore original,
            @Value("${tutorbridge.materials.storage.dir:./var/materials}") String directory) {
        return new ErasureObjectStore(original,Path.of(directory));
    }
}
