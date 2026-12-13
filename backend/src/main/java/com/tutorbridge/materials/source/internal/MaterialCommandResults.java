package com.tutorbridge.materials.source.internal;

import com.tutorbridge.platform.api.*;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class MaterialCommandResults implements CommandResults {
    private final MaterialReads reads;
    private final SourceSegments segments;
    MaterialCommandResults(MaterialReads reads,SourceSegments segments) { this.reads=reads; this.segments=segments; }
    @Override public Set<String> resultTypes() { return Set.of("MATERIAL_VERSION","SOURCE_SEGMENT"); }
    @Override public boolean visibleTo(Actor actor,String type,UUID id) {
        try {
            if(type.equals("SOURCE_SEGMENT")) segments.get(actor,id); else reads.get(actor,id);
            return true;
        } catch(ApiException ex) { return false; }
    }
}
