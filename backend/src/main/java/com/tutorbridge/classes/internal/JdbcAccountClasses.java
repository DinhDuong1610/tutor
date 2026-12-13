package com.tutorbridge.classes.internal;

import com.tutorbridge.classes.api.AccountClasses;
import com.tutorbridge.identity.api.Parties;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeSet;
import java.util.UUID;
import java.util.function.Predicate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class JdbcAccountClasses implements AccountClasses {
    private static final int BATCH_SIZE = 200;
    // UUID.compareTo uses signed longs, unlike PostgreSQL's unsigned UUID byte order.
    private static final Comparator<UUID> UUID_ORDER = Comparator.comparing(UUID::toString);
    private final JdbcClient jdbc;
    private final Parties parties;

    JdbcAccountClasses(JdbcClient jdbc, Parties parties) {
        this.jdbc = jdbc;
        this.parties = parties;
    }

    @Override
    public int activeClassCount(UUID accountId) {
        int[] count = {0};
        scan(true, null, row -> {
            if (row.tutorId().equals(accountId) || row.parentId().equals(Optional.of(accountId))) {
                count[0] = Math.incrementExact(count[0]);
            }
            return false;
        });
        return count[0];
    }

    @Override
    public boolean shareClass(UUID accountA, UUID accountB) {
        if (accountA.equals(accountB)) return false;
        return scan(false, new UUID[] {accountA, accountB}, row ->
                (row.tutorId().equals(accountA) && row.parentId().equals(Optional.of(accountB)))
                || (row.tutorId().equals(accountB) && row.parentId().equals(Optional.of(accountA))));
    }

    @Override
    public List<Counterpart> counterparts(UUID accountId, UUID afterId, int limit) {
        int pageSize = Math.clamp(limit, 1, BATCH_SIZE);
        var ids = new TreeSet<>(UUID_ORDER);
        scan(true, null, row -> {
            UUID other = row.tutorId().equals(accountId) ? row.parentId().orElse(null)
                    : row.parentId().equals(Optional.of(accountId)) ? row.tutorId() : null;
            if (other != null && !other.equals(accountId)
                    && (afterId == null || UUID_ORDER.compare(other, afterId) > 0)) {
                ids.add(other);
                if (ids.size() > pageSize) ids.pollLast();
            }
            return false;
        });
        return ids.stream().map(Counterpart::new).toList();
    }

    private record Row(UUID tutorId, Optional<UUID> parentId) {}
    private record ClassRow(UUID id, UUID studentId, UUID tutorId) {}

    /**
     * Identity's existing ownStudentIds excludes LOCKED parents. Resolve current parents through
     * parentOf instead, with bounded class pages and a page-local cache. No identity-table SQL here.
     * A new transaction uses repeatable read; an existing caller transaction is joined as usual.
     */
    private boolean scan(boolean activeOnly, UUID[] tutors, Predicate<Row> matches) {
        UUID after = null;
        while (true) {
            List<ClassRow> rows = jdbc.sql("""
                    select id, student_id, tutor_id from classes
                    where (not :activeOnly or status in ('WAITING','ACTIVE'))
                      and (cast(:tutors as uuid[]) is null or tutor_id = any(:tutors))
                      and (cast(:after as uuid) is null or id > :after)
                    order by id limit :limit
                    """).param("activeOnly", activeOnly).param("tutors", tutors)
                    .param("after", after).param("limit", BATCH_SIZE).query(ClassRow.class).list();
            Map<UUID, Optional<UUID>> parents = new HashMap<>();
            for (ClassRow row : rows) {
                if (matches.test(new Row(row.tutorId(), parents.computeIfAbsent(row.studentId(), parties::parentOf)))) {
                    return true;
                }
            }
            if (rows.size() < BATCH_SIZE) return false;
            after = rows.getLast().id();
        }
    }
}
