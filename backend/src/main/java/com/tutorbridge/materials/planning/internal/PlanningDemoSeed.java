package com.tutorbridge.materials.planning.internal;

import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.IdempotencyKey;
import com.tutorbridge.platform.api.LocalSeed;
import com.tutorbridge.platform.api.WritePrecondition;
import java.nio.charset.StandardCharsets;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/** Local, self-authored business fixtures; never AI output or evaluation observations. */
@Component @Profile("local") @Order(60)
@ConditionalOnBooleanProperty("tutorbridge.demo-seed.enabled")
public class PlanningDemoSeed implements LocalSeed {
    private final PlanVersions plans;
    private final PlanPublications publications;

    public PlanningDemoSeed(PlanVersions plans, PlanPublications publications) {
        this.plans=plans;
        this.publications=publications;
    }

    private static UUID id(String key) {
        return UUID.nameUUIDFromBytes(("tutorbridge-demo-v1:"+key).getBytes(StandardCharsets.UTF_8));
    }

    @Override public void seed() {
        plans.tx.executeWithoutResult(status->{
            UUID classroom=id("L1"), session=id("L1-session-7"), plan=id("L1-session-7-manual-plan"),
                    version=id("L1-session-7-manual-version");
            var tutor=new Actor(id("GS-1"),Actor.Role.TUTOR,id("GS-1-seed-session"));
            plans.contexts.tutor(tutor,classroom,true);
            plans.contexts.session(tutor,classroom,session);
            // Never replace an existing plan or resurrect a publication changed by a demo user.
            if(plans.jdbc.sql("select exists(select 1 from lesson_plans where session_id=?)")
                    .param(session).query(Boolean.class).single()) return;
            var at=plans.clock.instant().atOffset(ZoneOffset.UTC);
            plans.jdbc.sql("insert into lesson_plans(id,class_id,session_id) values (?,?,?)")
                    .params(plan,classroom,session).update();
            // Seed an explicitly reviewed MANUAL fixture. Calling the interactive create/approve
            // commands would emit fake evaluation.plan.* observations for the demo corpus.
            plans.jdbc.sql("""
                    insert into plan_versions(id,plan_id,class_id,version,origin,status,title,goal,homework,
                        warnings_resolved,created_by,created_at,approved_by,approved_at)
                    values (?,?,?,1,'MANUAL','DRAFT',?,?,?,true,?,?,?,?)
                    """).params(version,plan,classroom,"Vận dụng hằng đẳng thức đáng nhớ",
                            "Nhận biết bình phương một tổng, bình phương một hiệu và hiệu hai bình phương; vận dụng để tính nhanh và phân tích nhân tử.",
                            "Khai triển (x + 4)², (2x − 3)²; phân tích x² − 25; tính nhanh 49² và giải thích cách làm.",
                            tutor.accountId(),at,tutor.accountId(),at).update();
            var activities=List.of(
                    new PlanVersions.Activity(1,"REVIEW","Ôn quy tắc nhân hai đa thức qua (x + 2)(x + 3). Nhắc cách nhóm hạng tử đồng dạng và kiểm tra dấu.",10),
                    new PlanVersions.Activity(2,"DISCOVERY","Tự khai triển (a + b)(a + b), (a − b)(a − b) và (a − b)(a + b). Rút ra ba hằng đẳng thức, giải thích vì sao có hạng tử 2ab.",20),
                    new PlanVersions.Activity(3,"PRACTICE","Khai triển (x + 3)² = x² + 6x + 9 và (2x − 1)² = 4x² − 4x + 1. Phân tích 9x² − 16 = (3x − 4)(3x + 4). Học sinh làm từng bước rồi thế x = 2 để kiểm tra.",30),
                    new PlanVersions.Activity(4,"APPLICATION","Tính nhanh 99² = (100 − 1)² = 9801 và 51 × 49 = (50 + 1)(50 − 1) = 2499. Yêu cầu học sinh giải thích lựa chọn hằng đẳng thức.",20),
                    new PlanVersions.Activity(5,"SUMMARY","Tóm tắt ba công thức, phân biệt (a − b)² với a² − b². Học sinh tự nêu một lỗi thường gặp và cách kiểm tra kết quả.",10));
            for(var activity:activities) plans.jdbc.sql("""
                    insert into plan_activities(id,plan_version_id,class_id,ordinal,kind,content,minutes) values (?,?,?,?,?,?,?)
                    """).params(id("L1-session-7-manual-activity-"+activity.ordinal()),version,classroom,
                            activity.ordinal(),activity.kind(),activity.content(),activity.minutes()).update();
            plans.jdbc.sql("insert into private_plan_answers(plan_version_id,class_id,answer_text) values (?,?,?)")
                    .params(version,classroom,"(x + 4)² = x² + 8x + 16; (2x − 3)² = 4x² − 12x + 9; x² − 25 = (x − 5)(x + 5); 49² = 2401.").update();
            // The DB approval guard validates the completed content before making it immutable.
            plans.jdbc.sql("update plan_versions set status='APPROVED',revision=revision+1 where id=?")
                    .param(version).update();
            // Uses the same state, duration, version and access checks, receipt and outbox as TX14.
            publications.publish(tutor,classroom,session,new IdempotencyKey("seed-manual-publication:"+session),
                    new WritePrecondition.Expected(1),new PlanPublications.Publish(version));
        });
    }
}
