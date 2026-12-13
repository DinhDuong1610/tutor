package com.tutorbridge.materials.access.internal;

import com.tutorbridge.materials.access.api.SupportOriginals;
import com.tutorbridge.materials.source.api.SourceVersions;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class MaterialSupportOriginals implements SupportOriginals {
    private final SourceVersions sources;
    public MaterialSupportOriginals(SourceVersions sources) { this.sources=sources; }
    @Override public Optional<Original> open(UUID id) {
        return sources.supportFile(id).map(file->new Original(file.mediaType(),file.sizeBytes(),file.bytes()));
    }
}
