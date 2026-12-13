package com.tutorbridge.privacy.internal;

import com.tutorbridge.identity.api.IdentityErasure;
import com.tutorbridge.materials.source.api.SourceErasure;
import java.util.UUID;
import org.springframework.transaction.support.TransactionTemplate;

/** Rebuilds tombstones using only the external ledger, never privacy tables from the restored snapshot. */
public final class ErasureRestore {
    private final IdentityErasure identity;
    private final SourceErasure sources;
    private final TransactionTemplate transactions;
    private final com.tutorbridge.classes.api.ClassesErasure classes;
    private volatile boolean ready;
    public ErasureRestore(IdentityErasure identity, SourceErasure sources, TransactionTemplate transactions) {
        this(identity,sources,null,transactions);
    }
    public ErasureRestore(IdentityErasure identity,SourceErasure sources,
            com.tutorbridge.classes.api.ClassesErasure classes,TransactionTemplate transactions) {
        this.identity=identity; this.sources=sources; this.transactions=transactions; this.classes=classes;
    }
    public boolean ready() { return ready; }
    public synchronized void apply(ErasureLedger ledger) {
        ready=false;
        var entries=ledger.read();
        // Verify the entire file before any DB write. Resolve HMAC subjects by bounded module-owned scans.
        for (var entry : entries) {
            UUID after=null;
            while (true) {
                var page=entry.type().equals("ACCOUNT") ? identity.accountIds(after,200) : sources.versionIds(after,200);
                for (UUID id : page) {
                    if (!ledger.digest(entry.type(),id).equals(entry.subjectDigest())) continue;
                    if (entry.type().equals("ACCOUNT") && classes!=null) {
                        restoreAccount(id,entry);
                        continue;
                    }
                    transactions.executeWithoutResult(s -> {
                        if (entry.type().equals("ACCOUNT")) identity.reapplyAccountBlock(id);
                        else sources.reapplySourceBlock(id,1);
                    });
                }
                if (page.size()<200) break;
                after=page.getLast();
            }
        }
        ready=true;
    }
    private void restoreAccount(UUID account,ErasureLedger.Entry entry) {
        var ids=new java.util.ArrayList<UUID>(); UUID after=null;
        for (;;) {
            var page=classes.accountClasses(account,after,200); ids.addAll(page);
            if (page.size()<200) break;
            after=page.getLast();
        }
        ids.sort(java.util.Comparator.naturalOrder());
        transactions.executeWithoutResult(s -> {
            for (var id:ids) classes.lock(id).orElseThrow();
            classes.prepareEnd(ids);
            UUID command=UUID.nameUUIDFromBytes(("restore:"+entry.hash()).getBytes(java.nio.charset.StandardCharsets.UTF_8));
            for (var id:ids) classes.endForErasure(id,account,command,entry.occurredAt());
            identity.reapplyAccountBlock(account);
        });
    }
}
