package com.tutorbridge.classes.internal;

import com.tutorbridge.platform.api.ApiException;
import com.tutorbridge.platform.api.Page;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** Versioned public administrative names; no coordinates leave this service. */
@Service
public class AdminDivisions {
    public record Division(String code, String name, String level, String provinceCode) {}
    public record DivisionPage(String catalogVersion, List<Division> items, String nextCursor) {}
    private final JdbcClient jdbc;
    private final String version;

    AdminDivisions(JdbcClient jdbc, @Value("${tutorbridge.divisions.catalog-version:demo-1}") String version) {
        this.jdbc = jdbc;
        this.version = version;
    }

    public DivisionPage list(String provinceCode, String cursor, Integer limit) {
        return list(provinceCode,cursor,limit,null);
    }

    public DivisionPage list(String provinceCode, String cursor, Integer limit, List<String> codes) {
        int size = Page.limit(limit);
        if (provinceCode != null && codes != null) {
            throw invalid("Không truyền đồng thời mã tỉnh và danh sách mã.");
        }
        if (codes!=null && (codes.isEmpty() || codes.size()>50 || codes.stream().distinct().count()!=codes.size() || codes.stream().anyMatch(c -> !c.matches("[0-9]{2}|[0-9]{5}")))) {
            throw invalid("Danh sách mã địa giới không hợp lệ.");
        }
        String scope=version+"|"+(provinceCode==null?"":provinceCode)+"|"+(codes==null?"":codes.stream().sorted().distinct().toList())+"|";
        if (provinceCode != null && !provinceCode.matches("[0-9]{2}")) {
            throw invalid("Mã tỉnh không hợp lệ.");
        }
        if (provinceCode != null && !jdbc.sql("""
                select exists(select 1 from admin_divisions
                where code=? and level='PROVINCE' and catalog_version=?)
                """).params(provinceCode, version).query(Boolean.class).single()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "DIVISION_NOT_FOUND", "Không tìm thấy tỉnh, thành phố.");
        }
        String after = "";
        if (cursor != null) {
            try {
                String raw = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8);
                String prefix = scope;
                if (!raw.startsWith(prefix)) throw new IllegalArgumentException();
                after = raw.substring(prefix.length());
                if (!after.matches(codes!=null ? "[0-9]{2}|[0-9]{5}" : provinceCode == null ? "[0-9]{2}" : "[0-9]{5}")) {
                    throw new IllegalArgumentException();
                }
            } catch (IllegalArgumentException e) {
                throw invalid("Vị trí trang không hợp lệ.");
            }
        }
        String filter=provinceCode==null ? (codes==null?"level='PROVINCE'":"true") : "level='WARD' and province_code=:province";
        var query=jdbc.sql("select code,name,level,province_code from admin_divisions "
                +"where catalog_version=:version and code>:after and "+filter
                +(codes==null?"":" and code=any(:codes)")+" order by code limit :limit")
                .param("version",version).param("after",after).param("limit",size+1);
        if (provinceCode != null) query = query.param("province", provinceCode);
        if (codes!=null) query=query.param("codes",codes.toArray(String[]::new));
        List<Division> rows = query.query(Division.class).list();
        List<Division> items = rows.subList(0, Math.min(size, rows.size()));
        String next = rows.size() <= size ? null : Base64.getUrlEncoder().withoutPadding().encodeToString(
                (scope + items.getLast().code())
                        .getBytes(StandardCharsets.UTF_8));
        return new DivisionPage(version, items, next);
    }

    void bindActiveCatalog() {
        jdbc.sql("select set_config('tutorbridge.division_catalog',?,true)").param(version).query(String.class).single();
    }

    boolean isWard(String code) {
        return code != null && jdbc.sql("""
                select exists(select 1 from admin_divisions where code=? and level='WARD' and catalog_version=?)
                """).params(code, version).query(Boolean.class).single();
    }

    private static ApiException invalid(String message) {
        return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "VALIDATION_FAILED", message);
    }
}
