package com.tutorbridge.identity.internal;

import com.tutorbridge.platform.api.LocalSeed;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Explicit synthetic acceptance data. Never resets existing credentials, statuses or capabilities. */
@Component @Profile("local") @Order(10)
@ConditionalOnBooleanProperty("tutorbridge.demo-seed.enabled")
public class IdentityDemoSeed implements LocalSeed {
    private final JdbcClient jdbc;
    private final AccountSecrets secrets;
    private final String passwordHash;
    private final byte[] mfa;
    private final java.time.Clock clock;
    public IdentityDemoSeed(JdbcClient jdbc, AccountSecrets secrets, PasswordHasher hasher, java.time.Clock clock,
            @Value("${TB_DEMO_PASSWORD:}") String password, @Value("${TB_DEMO_MFA_BASE32:}") String base32) {
        if (!PasswordHasher.acceptableLength(password)) throw new IllegalArgumentException("TB_DEMO_PASSWORD requires 15-128 characters");
        this.clock=clock; this.jdbc=jdbc; this.secrets=secrets; this.passwordHash=hasher.hash(password);
        if (!base32.matches("[A-Z2-7]{32}")) throw new IllegalArgumentException("TB_DEMO_MFA_BASE32 requires 32 base32 characters");
        mfa=new byte[20]; int buffer=0,bits=0,index=0;
        for (char ch:base32.toCharArray()) {
            buffer=(buffer<<5)|"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(ch); bits+=5;
            if (bits>=8) { bits-=8; mfa[index++]=(byte)(buffer>>bits); }
        }
    }
    public static UUID id(String key) { return UUID.nameUUIDFromBytes(("tutorbridge-demo-v1:"+key).getBytes(StandardCharsets.UTF_8)); }
    @Override public void seed() {
        var names=Map.ofEntries(Map.entry("PH-A","Nguyễn Hoài An"),Map.entry("PH-B","Trần Thanh Hà"),
                Map.entry("GS-1","Lê Minh Khang"),Map.entry("GS-2","Phạm Thu Hương"),Map.entry("GS-3","Võ Quang Huy"),
                Map.entry("GS-4","Đặng Ngọc Lan"),Map.entry("QT-XM","Bùi Mai Phương"),Map.entry("QT-HT","Ngô Tuấn Kiệt"),
                Map.entry("QT-HT2","Đỗ Khánh Linh"),Map.entry("QT-QL","Phan Anh Thư"),Map.entry("QT-RT","Vũ Đức Thành"),
                Map.entry("QT-KT","Lý Thảo Nguyên"),Map.entry("QT-AI","Đinh Hải Nam"));
        for (String key:List.of("PH-A","PH-B","GS-1","GS-2","GS-3","GS-4","QT-XM","QT-HT","QT-HT2","QT-QL","QT-RT","QT-KT","QT-AI")) {
            String role=key.startsWith("PH") ? "PARENT" : key.startsWith("GS") ? "TUTOR" : "ADMIN";
            UUID account=id(key);
            String email=key.toLowerCase(java.util.Locale.ROOT)+"@demo.test";
            jdbc.sql("""
                    insert into accounts(id,role,status,email_digest,email_ciphertext,display_name,email_verified_at)
                    values (?,?,'ACTIVE',?,?,?,now()) on conflict(id) do nothing
                    """).params(account,role,secrets.emailDigest(email),secrets.encryptEmail(account,email),names.get(key)).update();
            jdbc.sql("insert into account_credentials(account_id,password_hash,hash_policy) values (?,?,?) on conflict do nothing")
                    .params(account,passwordHash,PasswordHasher.POLICY).update();
            if (role.equals("ADMIN")) jdbc.sql("insert into admin_mfa_enrollments(account_id,secret_handle,enrolled_at) values (?,?,now()) on conflict do nothing")
                    .params(account,secrets.encryptTotpSecret(account,mfa)).update();
        }
        Map.of("QT-XM","VERIFY","QT-HT","SUPPORT","QT-HT2","SUPPORT","QT-QL","MANAGE_SUPPORT","QT-RT","PRIVACY","QT-KT","AUDIT","QT-AI","CONFIGURE_AI")
                .forEach((key,cap)->jdbc.sql("insert into admin_assignments(account_id,capability,granted_by) values (?,?,?) on conflict do nothing")
                        .params(id(key),cap,id(key)).update());
        for (String key:List.of("A1","A2","B1")) {
            UUID parent=id(key.startsWith("A") ? "PH-A" : "PH-B");
            String name=switch(key) { case "A1" -> "Nguyễn Minh Anh"; case "A2" -> "Nguyễn Gia Bảo"; default -> "Trần Khánh Chi"; };
            String goal=key.equals("A2") ? "Ôn vững đại số lớp 8 để học tốt chương trình lớp 9" : "Nắm chắc phép nhân đa thức và các hằng đẳng thức";
            jdbc.sql("insert into students(id,parent_id,display_name,grade,short_goal) values (?,?,?,?,?) on conflict do nothing")
                    .params(id(key),parent,name,key.equals("A2") ? 9 : 8,goal).update();
            jdbc.sql("insert into student_goal_versions(student_id,revision,short_goal,changed_by) values (?,1,?,?) on conflict do nothing")
                    .params(id(key),goal,parent).update();
        }
        for (String key:List.of("GS-1","GS-2","GS-3","GS-4")) {
            jdbc.sql("""
                    insert into tutor_profiles(id,tutor_id,version,status,description,experience_months,rate_vnd_60,current)
                    values (?,?,1,?,?,?,100000,?) on conflict do nothing
                    """).params(id(key+"-profile"),id(key),key.equals("GS-4") ? "PENDING" : "APPROVED",
                            switch(key) {
                                case "GS-1" -> "Dạy Toán trực tuyến cho học sinh THCS trong hai năm, tập trung đại số lớp 8. Tôi hướng dẫn từng bước, dùng ví dụ gần gũi và cho học sinh tự giải thích cách làm. Sau mỗi buổi, phụ huynh nhận nội dung đã học và gợi ý luyện tập ngắn.";
                                case "GS-2" -> "Có hai năm kèm Toán THCS, đặc biệt là nhân đa thức và hằng đẳng thức. Tôi ưu tiên củng cố kiến thức nền, chia bài khó thành các bước nhỏ và điều chỉnh tốc độ theo từng học sinh.";
                                case "GS-3" -> "Nhận kèm Toán 8 trực tuyến, tập trung đại số và thói quen trình bày lời giải. Tôi chuẩn bị phiếu luyện tập theo chủ đề, khuyến khích học sinh đặt câu hỏi và cùng kiểm tra lỗi sai sau mỗi bài.";
                                default -> "Dạy Toán THCS bằng sơ đồ và ví dụ trực quan. Tôi dành thời gian tìm hiểu chỗ học sinh còn vướng, hướng dẫn cách kiểm tra kết quả và phối hợp với phụ huynh để duy trì việc luyện tập tại nhà.";
                            },key.equals("GS-3") ? 0 : 24,!key.equals("GS-4")).update();
            if (jdbc.sql("select count(*) from tutor_verifications where id=?").param(id(key+"-verification")).query(Integer.class).single()==0) jdbc.sql("""
                    insert into tutor_verifications(id,profile_id,scope,status,evidence_key,reviewed_by,reviewed_at,assigned_to,assigned_at)
                    values (?,?,'MATH8_ALGEBRA',?,'Hồ sơ chuyên môn Toán THCS',?,?,?,now()) on conflict do nothing
                    """).params(id(key+"-verification"),id(key+"-profile"),key.equals("GS-4") ? "PENDING" : "VERIFIED",
                            key.equals("GS-4") ? null : id("QT-XM"),key.equals("GS-4") ? null : clock.instant().atOffset(java.time.ZoneOffset.UTC),id("QT-XM")).update();
        }
    }
}
