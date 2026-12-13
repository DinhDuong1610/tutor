package com.tutorbridge.identity.api;

import com.tutorbridge.platform.api.ObjectStore;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.channels.OverlappingFileLockException;
import java.nio.file.*;
import java.time.Instant;
import java.util.HexFormat;
import java.util.stream.Stream;

/** Shared-filesystem tombstones serialize deletion with late PUT commits, across JVMs. */
public final class ErasureObjectStore implements ObjectStore {
    private final ObjectStore delegate;
    private final Path markers;
    public ErasureObjectStore(ObjectStore delegate,Path directory) {
        this.delegate=delegate; this.markers=directory.toAbsolutePath().normalize().resolve("erasure-markers");
    }
    private interface Action { void run(FileChannel channel) throws IOException; }
    private void locked(String key,Action action) throws IOException {
        if (org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive())
            throw new IllegalStateException("Object I/O cannot run in a DB transaction");
        Files.createDirectories(markers);
        String name;
        try { name=HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256")
                .digest(key.getBytes(java.nio.charset.StandardCharsets.UTF_8))); }
        catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
        for (int attempt=0;;attempt++) {
            try (var channel=FileChannel.open(markers.resolve(name),StandardOpenOption.CREATE,StandardOpenOption.READ,StandardOpenOption.WRITE);
                    var lock=channel.lock()) {
                if (!lock.isValid()) throw new IOException("Object erasure lock unavailable");
                action.run(channel); return;
            } catch (OverlappingFileLockException e) {
                if (attempt>=500) throw new IOException("Object erasure lock busy");
                try { Thread.sleep(10); } catch (InterruptedException interrupted) { Thread.currentThread().interrupt(); throw new IOException("Interrupted"); }
            }
        }
    }
    @Override public Staged stage(InputStream body,long limit) throws IOException {
        var staged=delegate.stage(body,limit);
        return new Staged() {
            @Override public long size() { return staged.size(); }
            @Override public String sha256() { return staged.sha256(); }
            @Override public void commit(String key) throws IOException {
                locked(key,channel -> {
                    if (channel.size()>0) throw new IOException("Object was permanently erased");
                    staged.commit(key);
                });
            }
            @Override public void close() throws IOException { staged.close(); }
        };
    }
    @Override public void delete(String key) throws IOException {
        locked(key,channel -> {
            channel.position(0); var marker=ByteBuffer.wrap(new byte[]{1});
            while (marker.hasRemaining()) channel.write(marker);
            channel.force(true);
            delegate.delete(key);
        });
    }
    @Override public boolean exists(String key) throws IOException { return delegate.exists(key); }
    @Override public InputStream open(String key) throws IOException { return delegate.open(key); }
    @Override public Stream<String> keysWrittenBefore(Instant cutoff) throws IOException { return delegate.keysWrittenBefore(cutoff); }
    @Override public int deleteStagedBefore(Instant cutoff) throws IOException { return delegate.deleteStagedBefore(cutoff); }
}
