package com.tutorbridge.materials.source.api;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

/** Source side of TX08. Lock joins caller TX, taking class then version; worker locks its task after. */
public interface ExtractionSources {
    record Source(UUID id,boolean eligible,String state,long epoch,String mediaType,int sizeBytes,String sha256) {}
    record Segment(int ordinal,String locator,String text) {}
    Source lock(UUID id);
    void extracted(UUID id,String extractionVersion,Integer pdfPages,int characters,List<Integer> lowTextPages,List<Segment> segments);
    void failed(UUID id,String code,String extractionVersion);
    /** Storage I/O, outside any DB transaction. Caller rechecks task/source before returning bytes. */
    byte[] file(UUID id) throws IOException;
}
