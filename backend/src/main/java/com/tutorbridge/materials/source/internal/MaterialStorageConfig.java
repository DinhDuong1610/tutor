package com.tutorbridge.materials.source.internal;

import com.tutorbridge.platform.api.ObjectStore;
import java.nio.file.Path;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods=false)
class MaterialStorageConfig {
    @Bean @MaterialStore ObjectStore materialObjectStore(
            @Value("${tutorbridge.materials.storage.dir:./var/materials}") String directory) {
        return ObjectStore.local(Path.of(directory),"tutorbridge.materials.storage.dir");
    }
}
