package com.tutorbridge.materials.source.internal;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/** Fixed, authored one-page fixture; not an extractor for user-uploaded PDFs (TX08). */
final class DemoPdf {
    private DemoPdf() {}

    static byte[] document() throws IOException {
        String content="""
                BT
                /F1 12 Tf
                50 780 Td
                ([DEMO] Original algebra exercise: multiply x + 3 by x + 2.) Tj
                0 -20 Td
                (Multiply each term, then combine like terms.) Tj
                0 -20 Td
                (Explain why the coefficient of x is 5.) Tj
                ET
                """;
        var objects=List.of(
                "<< /Type /Catalog /Pages 2 0 R >>",
                "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
                "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
                "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
                "<< /Length "+content.getBytes(StandardCharsets.US_ASCII).length+" >>\nstream\n"+content+"endstream");
        var output=new ByteArrayOutputStream();
        output.write("%PDF-1.4\n".getBytes(StandardCharsets.US_ASCII));
        var offsets=new int[objects.size()];
        for (int index=0;index<objects.size();index++) {
            offsets[index]=output.size();
            output.write(((index+1)+" 0 obj\n"+objects.get(index)+"\nendobj\n").getBytes(StandardCharsets.US_ASCII));
        }
        int xref=output.size();
        output.write(("xref\n0 6\n0000000000 65535 f \n").getBytes(StandardCharsets.US_ASCII));
        for (int offset:offsets) {
            output.write(String.format(Locale.ROOT,"%010d 00000 n \n",offset).getBytes(StandardCharsets.US_ASCII));
        }
        output.write(("trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n").getBytes(StandardCharsets.US_ASCII));
        return output.toByteArray();
    }

    // Only this fixture's uncompressed, unescaped ASCII text literals are supported.
    static String extract(byte[] stored) throws IOException {
        var matcher=Pattern.compile("(?m)^\\(([^()\\\\]*)\\) Tj$")
                .matcher(new String(stored,StandardCharsets.US_ASCII));
        var lines=new java.util.ArrayList<String>();
        while (matcher.find()) lines.add(matcher.group(1));
        if (lines.size()!=3) throw new IOException("Unexpected authored demo PDF text");
        return String.join("\n",lines);
    }
}
