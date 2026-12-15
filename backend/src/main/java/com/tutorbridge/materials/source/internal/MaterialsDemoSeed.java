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
        seedSource("L1", "GS-1", "gs1-identities");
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
            byte[] bytes=pdf?VietnamesePdf.document():document(sourceKey.endsWith("identities"));
            String sha=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
            String media=pdf?"application/pdf":"application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            var ticket=uploads.create(tutor,id(classKey),key(prefix,"create"),new MaterialUploads.Input(
                    pdf?"nhan-da-thuc.pdf":sourceKey.endsWith("identities")?"hang-dang-thuc.docx":"luyen-tap-dai-so.docx",
                    media,bytes.length,sha,sourceKey.endsWith("identities")?"Ba hằng đẳng thức đáng nhớ":"Nhân đa thức – Ví dụ và bài luyện tập"+(pdf?" (PDF)":""),
                    "Tài liệu tự biên soạn dành cho buổi học Toán 8, gồm kiến thức trọng tâm và bài luyện tập."));
            if (!ticket.row().id().equals(versionId)) throw new IllegalStateException("Unexpected demo source ID");
            uploads.put(tutor,versionId,key(prefix,"bytes"),media,sha,new ByteArrayInputStream(bytes));
            uploads.complete(tutor,versionId,key(prefix,"complete"),1,sha);
            // Extract the actual uploaded document, never substitute text unrelated to its bytes.
            byte[] stored=extraction.file(versionId);
            String text=pdf?VietnamesePdf.extract(stored):extract(stored);
            tx.executeWithoutResult(s -> {
                var source=extraction.lock(versionId);
                if (!source.eligible() || !source.state().equals("PROCESSING"))
                    throw new IllegalStateException("Demo source cannot be extracted");
                extraction.extracted(versionId,pdf?"authored-pdf-marked-text-v2":"authored-docx-jdk-v2",pdf?1:null,text.codePointCount(0,text.length()),
                        List.of(),List.of(new ExtractionSources.Segment(1,pdf?"Trang 1":"Mục 1",text)));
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

    private static byte[] document(boolean identities) throws IOException {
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
            String content=identities ? """
                    Toán 8 – Ba hằng đẳng thức đáng nhớ
                    1. Bình phương một tổng: (a + b)² = a² + 2ab + b².
                    2. Bình phương một hiệu: (a − b)² = a² − 2ab + b².
                    3. Hiệu hai bình phương: a² − b² = (a − b)(a + b).
                    Ví dụ: (x + 3)² = x² + 6x + 9; x² − 16 = (x − 4)(x + 4).
                    Lưu ý: (a + b)² không bằng a² + b² vì còn hạng tử 2ab.
                    Luyện tập: khai triển (2x − 1)²; phân tích 9x² − 25 thành nhân tử.
                    Tự kiểm tra: thay x = 2 vào hai vế để đối chiếu kết quả.
                    """ : """
                    Toán 8 – Nhân đa thức
                    Quy tắc: nhân từng hạng tử của đa thức thứ nhất với từng hạng tử của đa thức thứ hai.
                    Ví dụ: (x + 3)(x + 2) = x² + 2x + 3x + 6 = x² + 5x + 6.
                    Hệ số của x bằng 5 vì hai hạng tử đồng dạng 2x và 3x được cộng lại.
                    Luyện tập: khai triển (x + 4)(x − 1) và (2x − 3)(x + 2).
                    Gợi ý: viết đủ các tích trước, sau đó mới thu gọn; chú ý dấu âm.
                    Vận dụng: hình chữ nhật có hai cạnh x + 3 và x + 2; viết đa thức biểu diễn diện tích.
                    """;
            entry(zip,"word/document.xml","""
                    <?xml version="1.0" encoding="UTF-8"?>
                    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>"""
                    +content.lines().map(line->"<w:p><w:r><w:t>"+line+"</w:t></w:r></w:p>").collect(java.util.stream.Collectors.joining())
                    +"</w:body></w:document>");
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
                factory.setNamespaceAware(true);
                factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl",true);
                factory.setXIncludeAware(false);
                factory.setExpandEntityReferences(false);
                var paragraphs=factory.newDocumentBuilder().parse(new ByteArrayInputStream(zip.readAllBytes()))
                        .getElementsByTagNameNS("http://schemas.openxmlformats.org/wordprocessingml/2006/main","p");
                var text=new ArrayList<String>();
                for(int i=0;i<paragraphs.getLength();i++) text.add(paragraphs.item(i).getTextContent());
                return String.join("\n",text);
            }
        } catch (javax.xml.parsers.ParserConfigurationException | org.xml.sax.SAXException ex) {
            throw new IOException("Cannot extract authored demo document",ex);
        }
        throw new IOException("Demo document has no document.xml");
    }

    /** Outlined Type 3 glyphs keep Vietnamese readable without distributing a third-party font. */
    private static final class VietnamesePdf {
        private static final List<String> LINES=List.of(
                "Toán 8 – Nhân đa thức",
                "Quy tắc: nhân mỗi hạng tử với từng hạng tử của đa thức còn lại.",
                "Ví dụ: (x + 3)(x + 2) = x² + 2x + 3x + 6 = x² + 5x + 6.",
                "Hệ số của x bằng 5 vì 2x + 3x = 5x.",
                "Luyện tập 1: khai triển (x + 4)(x − 1).",
                "Luyện tập 2: khai triển (2x − 3)(x + 2).",
                "Gợi ý: viết đủ các tích, chú ý dấu âm rồi thu gọn.",
                "Vận dụng: viết diện tích hình chữ nhật có cạnh x + 3 và x + 2.");
        private static String hex(String text) { return HexFormat.of().withUpperCase().formatHex(text.getBytes(StandardCharsets.UTF_16BE)); }
        private static String number(double value) { return String.format(Locale.ROOT,"%.3f",value); }
        private static String stream(String body) {
            return "<< /Length "+body.getBytes(StandardCharsets.US_ASCII).length+" >>\nstream\n"+body+"endstream";
        }
        static byte[] document() throws IOException {
            var alphabet=new LinkedHashMap<Integer,Integer>();
            LINES.forEach(line->line.codePoints().forEach(c->alphabet.computeIfAbsent(c,k->alphabet.size()+1)));
            var font=new java.awt.Font("Serif",java.awt.Font.PLAIN,1000);
            var context=new java.awt.font.FontRenderContext(null,true,true);
            var objects=new ArrayList<String>();
            objects.add("<< /Type /Catalog /Pages 2 0 R >>");
            objects.add("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
            objects.add("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>");
            objects.add(""); objects.add(""); objects.add(""); // font, page stream, Unicode map
            var widths=new StringBuilder(); var encoding=new StringBuilder(); var procs=new StringBuilder();
            var unicode=new StringBuilder();
            for(var entry:alphabet.entrySet()) {
                int code=entry.getValue();
                var glyph=font.createGlyphVector(context,new String(Character.toChars(entry.getKey())));
                double width=glyph.getGlyphMetrics(0).getAdvanceX();
                widths.append(number(width)).append(' '); encoding.append("/g").append(code).append(' ');
                var body=new StringBuilder(number(width)+" 0 -1000 -1000 2000 2000 d1\n");
                var path=glyph.getOutline().getPathIterator(java.awt.geom.AffineTransform.getScaleInstance(1,-1),0.5);
                var coords=new double[6];
                while(!path.isDone()) {
                    int kind=path.currentSegment(coords);
                    if(kind==java.awt.geom.PathIterator.SEG_CLOSE) body.append("h\n");
                    else body.append(number(coords[0])).append(' ').append(number(coords[1]))
                            .append(kind==java.awt.geom.PathIterator.SEG_MOVETO?" m\n":" l\n");
                    path.next();
                }
                body.append("f\n");
                objects.add(stream(body.toString()));
                procs.append("/g").append(code).append(' ').append(objects.size()).append(" 0 R ");
                unicode.append(String.format(Locale.ROOT,"<%02X> <%s>\n",code,hex(new String(Character.toChars(entry.getKey())))));
            }
            objects.set(3,"<< /Type /Font /Subtype /Type3 /FontBBox [-1000 -1000 2000 2000] /FontMatrix [0.001 0 0 0.001 0 0]"
                    +" /CharProcs << "+procs+">> /Encoding << /Type /Encoding /Differences [1 "+encoding+"] >>"
                    +" /FirstChar 1 /LastChar "+alphabet.size()+" /Widths ["+widths+"] /Resources << >> /ToUnicode 6 0 R >>");
            var page=new StringBuilder("BT\n/F1 12 Tf\n50 780 Td\n");
            for(int i=0;i<LINES.size();i++) {
                String line=LINES.get(i);
                if(i>0) page.append("0 -24 Td\n");
                page.append("/Span << /ActualText <FEFF").append(hex(line)).append("> >> BDC\n<");
                line.codePoints().forEach(c->page.append(String.format(Locale.ROOT,"%02X",alphabet.get(c))));
                page.append("> Tj\nEMC\n");
            }
            page.append("ET\n"); objects.set(4,stream(page.toString()));
            objects.set(5,stream("/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n"
                    +"/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n"
                    +"/CMapName /Vietnamese def\n/CMapType 2 def\n1 begincodespacerange\n<00> <FF>\nendcodespacerange\n"
                    +alphabet.size()+" beginbfchar\n"+unicode+"endbfchar\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n"));
            var output=new ByteArrayOutputStream(); output.write("%PDF-1.4\n".getBytes(StandardCharsets.US_ASCII));
            var offsets=new ArrayList<Integer>();
            for(int i=0;i<objects.size();i++) {
                offsets.add(output.size());
                output.write(((i+1)+" 0 obj\n"+objects.get(i)+"\nendobj\n").getBytes(StandardCharsets.US_ASCII));
            }
            int xref=output.size();
            output.write(("xref\n0 "+(objects.size()+1)+"\n0000000000 65535 f \n").getBytes(StandardCharsets.US_ASCII));
            for(int offset:offsets) output.write(String.format(Locale.ROOT,"%010d 00000 n \n",offset).getBytes(StandardCharsets.US_ASCII));
            output.write(("trailer\n<< /Size "+(objects.size()+1)+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n").getBytes(StandardCharsets.US_ASCII));
            return output.toByteArray();
        }
        // Read the actual stored PDF's marked text, rather than substituting fixture text after upload.
        static String extract(byte[] bytes) throws IOException {
            var matches=java.util.regex.Pattern.compile("/ActualText <FEFF([0-9A-F]+)>")
                    .matcher(new String(bytes,StandardCharsets.US_ASCII));
            var lines=new ArrayList<String>();
            while(matches.find()) lines.add(new String(HexFormat.of().parseHex(matches.group(1)),StandardCharsets.UTF_16BE));
            if(lines.size()!=LINES.size()) throw new IOException("Invalid authored PDF");
            return String.join("\n",lines);
        }
    }
}
