package com.tutorbridge.identity.api;
import java.util.UUID;
/** Physical identity stores for a previously blocked account. Call outside a transaction. */
public interface IdentityPurgeErasure {
    String purge(UUID accountId,String store) throws java.io.IOException;
}
