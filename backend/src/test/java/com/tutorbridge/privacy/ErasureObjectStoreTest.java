package com.tutorbridge.privacy;
import static org.assertj.core.api.Assertions.*;
import com.tutorbridge.identity.api.ErasureObjectStore;
import com.tutorbridge.platform.api.ObjectStore;
import java.io.*;
import java.nio.file.Path;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
class ErasureObjectStoreTest {
    @TempDir Path directory;
    @Test void AC_UC16_04_a_staged_put_cannot_resurrect_bytes_after_another_instance_erases_them() throws Exception {
        var base=ObjectStore.local(directory,"test-store");
        var first=new ErasureObjectStore(base,directory);
        var second=new ErasureObjectStore(ObjectStore.local(directory,"test-store"),directory);
        String key=UUID.randomUUID().toString();
        try(var early=first.stage(new ByteArrayInputStream(new byte[]{1,2,3}),3);
                var late=second.stage(new ByteArrayInputStream(new byte[]{1,2,3}),3)) {
            early.commit(key); assertThat(base.exists(key)).isTrue();
            first.delete(key); assertThat(base.exists(key)).isFalse();
            assertThatThrownBy(() -> late.commit(key)).isInstanceOf(IOException.class);
            assertThat(base.exists(key)).isFalse();
        }
        var restarted=new ErasureObjectStore(base,directory);
        try(var later=restarted.stage(new ByteArrayInputStream(new byte[]{9}),1)) {
            assertThatThrownBy(() -> later.commit(key)).isInstanceOf(IOException.class);
        }
    }
}
