package com.tutorbridge.materials.source.internal;

import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.materials.source.api.ExtractionSources;
import com.tutorbridge.platform.api.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.zip.*;
import javax.xml.parsers.DocumentBuilderFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.*;
import org.springframework.transaction.support.TransactionOperations;

/** Authored, synthetic DOCX/PDF only. No AI output and no direct writes to source states. */
@Component
@Profile("local")
@Order(40)
@ConditionalOnBooleanProperty("tutorbridge.demo-seed.enabled")
public class MaterialsDemoSeed implements LocalSeed {
    private final JdbcClient jdbc;
    private final ClassAccess classes;
    private final CommandReceipts receipts;
    private final TransactionOperations tx;
    private final ObjectStore store;
    private final MaterialReads reads;
    private final Outbox outbox;
    private final Clock clock;
    private final ExtractionSources extraction;
    private final SourceSegments segments;

    public MaterialsDemoSeed(JdbcClient jdbc, ClassAccess classes, CommandReceipts receipts,
            TransactionOperations tx, @MaterialStore ObjectStore store, MaterialReads reads,
            Outbox outbox, Clock clock, ExtractionSources extraction, SourceSegments segments) {
        this.jdbc=jdbc; this.classes=classes; this.receipts=receipts; this.tx=tx;
        this.store=store; this.reads=reads; this.outbox=outbox; this.clock=clock;
        this.extraction=extraction; this.segments=segments;
    }

    private static UUID id(String key) {
        return UUID.nameUUIDFromBytes(("tutorbridge-demo-v1:"+key).getBytes(StandardCharsets.UTF_8));
    }

    // RuntimeServices wraps LocalSeed in a TX. Suspend it before invoking upload/storage services.
    @Override @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public void seed() {
        seedSource("L1", "GS-1", "gs1");
        seedSource("L2", "GS-2", "gs2");
        seedSource("L1", "GS-1", "gs1-pdf");
    }

    private void seedSource(String classKey, String tutorKey, String sourceKey) {
        String prefix=classKey+"-material-"+sourceKey;
        boolean pdf=sourceKey.endsWith("-pdf");
        UUID versionId=id(prefix+":2");
        if (jdbc.sql("select exists(select 1 from material_versions where id=?)")
                .param(versionId).query(Boolean.class).single()) return;
        var sequence=new AtomicInteger();
        // Same production upload service, with stable IDs for this fixture only.
        var uploads=new MaterialUploads(jdbc,classes,receipts,tx,store,reads,outbox,clock,
                () -> id(prefix+":"+sequence.incrementAndGet()));
        var tutor=new Actor(id(tutorKey),Actor.Role.TUTOR,id(tutorKey+"-demo-material-session"));
        try {
            byte[] bytes=pdf?DemoPdf.document():document();
            String sha=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
            String media=pdf?"application/pdf":"application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            var ticket=uploads.create(tutor,id(classKey),key(prefix,"create"),new MaterialUploads.Input(
                    pdf?"demo-algebra.pdf":"demo-algebra.docx",media,bytes.length,sha,"[DEMO] "+tutorKey+" algebra practice"+(pdf?" (PDF)":""),
                    "[DEMO] Original synthetic text authored for local demonstration only"));
            if (!ticket.row().id().equals(versionId)) throw new IllegalStateException("Unexpected demo source ID");
            uploads.put(tutor,versionId,key(prefix,"bytes"),media,sha,new ByteArrayInputStream(bytes));
            uploads.complete(tutor,versionId,key(prefix,"complete"),1,sha);
            // Extract the actual uploaded document, never substitute text unrelated to its bytes.
            byte[] stored=extraction.file(versionId);
            String text=pdf?DemoPdf.extract(stored):extract(stored);
            tx.executeWithoutResult(s -> {
                var source=extraction.lock(versionId);
                if (!source.eligible() || !source.state().equals("PROCESSING"))
                    throw new IllegalStateException("Demo source cannot be extracted");
                extraction.extracted(versionId,pdf?"demo-pdf-literal-v1":"demo-docx-jdk-v1",pdf?1:null,text.codePointCount(0,text.length()),
                        List.of(),List.of(new ExtractionSources.Segment(1,pdf?"[DEMO] Page 1":"[DEMO] Paragraph 1",text)));
            });
            segments.ready(tutor,versionId,key(prefix,"ready"),reads.get(tutor,versionId).revision(),true,true);
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static IdempotencyKey key(String prefix,String step) {
        return new IdempotencyKey("demo-v1-"+prefix.replace("-material-","-")+"-material-"+step);
    }

    private static byte[] document() throws IOException {
        var output=new ByteArrayOutputStream();
        try (var zip=new ZipOutputStream(output,StandardCharsets.UTF_8)) {
            entry(zip,"[Content_Types].xml","""
                    <?xml version="1.0" encoding="UTF-8"?>
                    <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
                    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
                    <Default Extension="xml" ContentType="application/xml"/>
                    <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
                    </Types>""");
            entry(zip,"_rels/.rels","""
                    <?xml version="1.0" encoding="UTF-8"?>
                    <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
                    </Relationships>""");
            entry(zip,"word/document.xml","""
                    <?xml version="1.0" encoding="UTF-8"?>
                    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>[DEMO] Original algebra exercise: expand (x + 3)(x + 2). Multiply each term, then combine like terms. Explain why the coefficient of x is 5.</w:t></w:r></w:p></w:body></w:document>""");
        }
        return output.toByteArray();
    }

    private static void entry(ZipOutputStream zip,String name,String text) throws IOException {
        var entry=new ZipEntry(name);
        entry.setTime(0); // Repeatable bytes/hash, independent of the run date.
        zip.putNextEntry(entry);
        zip.write(text.getBytes(StandardCharsets.UTF_8));
        zip.closeEntry();
    }

    private static String extract(byte[] bytes) throws IOException {
        try (var zip=new ZipInputStream(new ByteArrayInputStream(bytes),StandardCharsets.UTF_8)) {
            ZipEntry entry;
            while ((entry=zip.getNextEntry())!=null) {
                if (!entry.getName().equals("word/document.xml")) continue;
                var factory=DocumentBuilderFactory.newInstance();
                factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl",true);
                factory.setXIncludeAware(false);
                factory.setExpandEntityReferences(false);
                return factory.newDocumentBuilder().parse(new ByteArrayInputStream(zip.readAllBytes()))
                        .getDocumentElement().getTextContent();
            }
        } catch (javax.xml.parsers.ParserConfigurationException | org.xml.sax.SAXException ex) {
            throw new IOException("Cannot extract authored demo document",ex);
        }
        throw new IOException("Demo document has no document.xml");
    }
}
