package com.tutorbridge.platform.internal;

import com.tutorbridge.platform.api.AuditLog;
import com.tutorbridge.platform.api.Cursor;
import com.tutorbridge.platform.api.Page;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class JdbcAuditLog implements AuditLog {
    private final JdbcClient jdbc;

    JdbcAuditLog(JdbcClient jdbc) { this.jdbc = jdbc; }

    @Override
    @Transactional(propagation = Propagation.MANDATORY, readOnly = true)
    public Page<Entry> page(Filter filter, Cursor after, int limit) {
        if (limit < 1 || limit > 100) throw new IllegalArgumentException("Audit page limit must be 1..100");
        var sql = new StringBuilder("""
                select id,actor_id,event_type,object_type,object_id,outcome,trace_id,created_at
                from audit_events where true
                """);
        var params = new ArrayList<Object>();
        equal(sql,params,"actor_id",filter.actorId());
        equal(sql,params,"object_type",filter.objectType());
        equal(sql,params,"object_id",filter.objectId());
        equal(sql,params,"event_type",filter.eventType());
        equal(sql,params,"trace_id",filter.traceId());
        if (filter.from() != null) {
            sql.append(" and created_at>=?"); params.add(Timestamp.from(filter.from()));
        }
        if (filter.to() != null) {
            sql.append(" and created_at<=?"); params.add(Timestamp.from(filter.to()));
        }
        if (after != null) {
            sql.append(" and (created_at,id)<(?,?)");
            params.add(Timestamp.from(after.at())); params.add(after.id());
        }
        sql.append(" order by created_at desc,id desc limit ?"); params.add(limit+1);
        var rows = jdbc.sql(sql.toString()).params(params).query((rs,n) -> new Entry(
                rs.getObject("id",UUID.class),rs.getObject("actor_id",UUID.class),
                rs.getString("event_type"),rs.getString("object_type"),rs.getObject("object_id",UUID.class),
                null,null,rs.getString("outcome"),rs.getString("trace_id"),rs.getTimestamp("created_at").toInstant())).list();
        return Page.of(rows,limit,e -> new Cursor(e.createdAt(),e.id()));
    }

    private static void equal(StringBuilder sql,ArrayList<Object> params,String column,Object value) {
        if (value != null) { sql.append(" and ").append(column).append("=?"); params.add(value); }
    }
}
