package com.tutorbridge.classes.internal;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionOperations;

/** Local resource only. Import once per catalog version, serialized across API instances. */
@Component
class DivisionCatalogLoader implements ApplicationRunner {
    private final JdbcClient jdbc;
    private final TransactionOperations transactions;
    private final String version;

    DivisionCatalogLoader(JdbcClient jdbc, TransactionOperations transactions,
            @Value("${tutorbridge.divisions.catalog-version:demo-1}") String version) {
        this.jdbc = jdbc;
        this.transactions = transactions;
        this.version = version;
    }

    @Override
    public void run(ApplicationArguments args) throws Exception {
        if (!version.matches("[a-zA-Z0-9_-]{1,100}")) throw new IllegalArgumentException("Invalid catalog version");
        List<String[]> rows;
        try (var reader = new BufferedReader(new InputStreamReader(
                new ClassPathResource("divisions/" + version + ".csv").getInputStream(), StandardCharsets.UTF_8))) {
            if (!"code,name,level,province_code,latitude,longitude".equals(reader.readLine())) {
                throw new IllegalArgumentException("Invalid division CSV header");
            }
            rows = reader.lines().filter(line -> !line.isBlank())
                    .map(line -> line.split(",", -1)).toList();
        }
        transactions.executeWithoutResult(status -> {
            jdbc.sql("select pg_advisory_xact_lock(hashtextextended('classes:division-catalog',0))")
                    .query((rs, n) -> true).single();
            for (String[] row : rows) {
                if (row.length != 6) throw new IllegalArgumentException("Invalid division CSV row");
                jdbc.sql("""
                        insert into admin_divisions(code,name,level,province_code,latitude,longitude,catalog_version)
                        values (?,?,?,nullif(?,''),cast(nullif(?,'') as float8),cast(nullif(?,'') as float8),?)
                        on conflict(code) do update set name=excluded.name,level=excluded.level,
                            province_code=excluded.province_code,latitude=excluded.latitude,
                            longitude=excluded.longitude,catalog_version=excluded.catalog_version
                        where admin_divisions.catalog_version<>excluded.catalog_version
                        """).params(row[0],row[1],row[2],row[3],row[4],row[5],version).update();
            }
        });
    }

}
