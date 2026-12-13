package com.tutorbridge.privacy.internal;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** Independent of the application database. No raw subject IDs or credentials reach the file. */
public final class ErasureLedger {
    public record Entry(String subjectDigest, String type, Instant occurredAt, String hash) {}
    private static final String GENESIS="0".repeat(64);
    private final Path file;
    private final SecretKeySpec key;

    public ErasureLedger(Path directory, String base64Key) {
        byte[] bytes;
        try { bytes=Base64.getDecoder().decode(base64Key); }
        catch (IllegalArgumentException e) { throw new IllegalStateException("Erasure ledger key is invalid"); }
        if (bytes.length!=32) throw new IllegalStateException("Erasure ledger key must contain 32 random bytes");
        key=new SecretKeySpec(bytes,"HmacSHA256");
        file=directory.toAbsolutePath().normalize().resolve("ledger.v1");
    }

    public String digest(String type, UUID subject) {
        validateType(type);
        return hmac(type+":"+subject);
    }

    /** Receipt is returned only after force(true). A crash before DB commit leaves a safe tombstone. */
    public String append(String type, UUID subject, Instant at) {
        outsideTransaction();
        for (int attempt=0;;attempt++) {
            try { return appendLocked(type,subject,at); }
            catch (java.nio.channels.OverlappingFileLockException e) {
                if (attempt>=500) throw new IllegalStateException("Erasure ledger is busy");
                try { Thread.sleep(10); }
                catch (InterruptedException interrupted) { Thread.currentThread().interrupt(); throw invalid(); }
            }
        }
    }

    private String appendLocked(String type,UUID subject,Instant at) {
        try {
            Files.createDirectories(file.getParent());
            try (var channel=FileChannel.open(file,StandardOpenOption.CREATE,StandardOpenOption.READ,StandardOpenOption.WRITE);
                    var lock=channel.lock()) {
                if (!lock.isValid()) throw new IOException("Ledger lock unavailable");
                var entries=read(channel);
                String digest=digest(type,subject);
                var previousEntry=entries.stream().filter(e -> e.type().equals(type) && e.subjectDigest().equals(digest)).findFirst();
                if (previousEntry.isPresent()) {
                    channel.force(true);
                    return previousEntry.get().hash();
                }
                String previous=entries.isEmpty() ? GENESIS : entries.getLast().hash();
                String payload=digest+"\t"+type+"\t"+at+"\t"+previous;
                String hash=hmac(payload);
                byte[] bytes=(payload+"\t"+hash+"\n").getBytes(StandardCharsets.UTF_8);
                channel.position(channel.size());
                var buffer=ByteBuffer.wrap(bytes);
                while (buffer.hasRemaining()) channel.write(buffer);
                channel.force(true);
                return hash;
            }
        } catch (IOException e) { throw new IllegalStateException("Erasure ledger is unavailable"); }
    }

    /** A partial final line, wrong key, or changed chain keeps restoration closed. */
    public List<Entry> read() {
        outsideTransaction();
        try {
            if (!Files.exists(file)) return List.of();
            try (var channel=FileChannel.open(file,StandardOpenOption.READ)) { return read(channel); }
        } catch (IOException e) { throw invalid(); }
    }

    private List<Entry> read(FileChannel channel) throws IOException {
        try {
            channel.position(0);
            var entries=new ArrayList<Entry>();
            String previous=GENESIS;
            // Use the locked handle itself: Windows mandatory locks reject a second file handle.
            var reader=new java.io.BufferedReader(java.nio.channels.Channels.newReader(channel,StandardCharsets.UTF_8));
            String line;
            while ((line=reader.readLine())!=null) {
                if (line.length()>400) throw invalid();
                String[] parts=line.split("\t",-1);
                if (parts.length!=5 || !parts[0].matches("[0-9a-f]{64}") || !parts[3].equals(previous)) throw invalid();
                validateType(parts[1]);
                String payload=String.join("\t",parts[0],parts[1],parts[2],parts[3]);
                if (!MessageDigest.isEqual(hmac(payload).getBytes(StandardCharsets.US_ASCII),
                        parts[4].getBytes(StandardCharsets.US_ASCII))) throw invalid();
                entries.add(new Entry(parts[0],parts[1],Instant.parse(parts[2]),parts[4]));
                previous=parts[4];
            }
            if (channel.size()>0) {
                var last=ByteBuffer.allocate(1); channel.read(last,channel.size()-1);
                if (last.array()[0]!='\n') throw invalid();
            }
            return List.copyOf(entries);
        } catch (java.time.format.DateTimeParseException e) { throw invalid(); }
    }

    private static void validateType(String type) {
        if (!Set.of("ACCOUNT","MATERIAL_VERSION").contains(type)) throw invalid();
    }
    private String hmac(String value) {
        try {
            Mac mac=Mac.getInstance("HmacSHA256"); mac.init(key);
            return HexFormat.of().formatHex(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) { throw new IllegalStateException("HMAC unavailable",e); }
    }
    private static void outsideTransaction() {
        if (TransactionSynchronizationManager.isActualTransactionActive())
            throw new IllegalStateException("Ledger file I/O must run outside database transactions");
    }
    private static IllegalStateException invalid() { return new IllegalStateException("Erasure ledger verification failed"); }
}
