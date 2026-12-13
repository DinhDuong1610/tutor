package com.tutorbridge.materials.source.internal;

import com.tutorbridge.platform.api.*;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class MaterialCommandResults implements CommandResults {
    private final MaterialReads reads;
    MaterialCommandResults(MaterialReads reads) { this.reads=reads; }
    @Override public Set<String> resultTypes() { return Set.of("MATERIAL_VERSION"); }
    @Override public boolean visibleTo(Actor actor,String type,UUID id) {
        try { reads.get(actor,id); return true; } catch(ApiException ex) { return false; }
    }
}
