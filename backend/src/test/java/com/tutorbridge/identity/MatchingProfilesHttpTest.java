package com.tutorbridge.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.platform.api.Actor;
import java.time.LocalDate;
import java.time.Clock;
import java.util.List;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

class MatchingProfilesHttpTest extends HttpTest {
    @Autowired Parties parties;
    @Autowired Clock clock;
    @Autowired com.tutorbridge.identity.api.IdentityPurgeErasure erasure;
    @Autowired com.tutorbridge.platform.api.CommandReceipts receipts;
    @Autowired org.springframework.transaction.support.TransactionTemplate tx;
    private static final String PATH = "/api/v1/me/tutor-profile";
    private static final String DESCRIPTION = "Dạy đại số lớp 8 theo từng bước, có bài tập về nhà mỗi buổi học.";

    private String body(String mode, String area) {
        return """
                {"description":"%s","experienceMonths":24,"rateVnd60":200000,"subject":"MATH8_ALGEBRA",
                 "teachingMode":"%s","baseWardCode":"00001","teachingArea":%s,
                 "genderSelfDeclared":"FEMALE","occupation":"SCHOOL_TEACHER",
                 "onlineTools":["CAMERA"],"learningGoalsTaught":["FOUNDATION"]}
                """.formatted(DESCRIPTION, mode, area);
    }

    @ParameterizedTest
    @CsvSource({"IN_PERSON,false","BOTH,false","IN_PERSON,true","BOTH,true"})
    void CR017_submit_missing_ward_or_area_is_422_and_rolls_back(String mode,boolean missingWard) throws Exception {
        Actor tutor = newActor(Actor.Role.TUTOR);
        String input=body(mode,missingWard?"{\"kind\":\"RADIUS\",\"radiusKm\":10}":"null");
        if (missingWard) input=input.replace("\"baseWardCode\":\"00001\",", "");
        var result = mvc.perform(put(PATH).with(sessions().as(tutor)).header("Idempotency-Key", UUID.randomUUID())
                .header("If-None-Match", "*").contentType(MediaType.APPLICATION_JSON)
                .content(input)).andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.teachingMode").value(mode))
                .andExpect(jsonPath("$.travelBufferMinutes").value(30)).andReturn();
        UUID profile = jdbc.sql("select id from tutor_profiles where tutor_id=?").param(tutor.accountId())
                .query(UUID.class).single();
        mvc.perform(post(PATH + "/submit").with(sessions().as(tutor)).header("Idempotency-Key", UUID.randomUUID())
                .header("If-Match", result.getResponse().getHeader("ETag")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"profileVersionId\":\"" + profile + "\",\"evidenceUploadIds\":[\"" + UUID.randomUUID() + "\"]}"))
                .andExpect(status().isUnprocessableContent()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fields[0].path").value(missingWard?"baseWardCode":"teachingArea"));
        assertThat(jdbc.sql("select status from tutor_profiles where id=?").param(profile).query(String.class).single())
                .isEqualTo("DRAFT");
    }

    @Test
    void CR017_logistics_edit_creates_approved_version_without_verification_or_private_public_fields() throws Exception {
        Actor tutor = newActor(Actor.Role.TUTOR);
        Actor admin=verifier();
        jdbc.sql("update accounts set display_name='Gia su thu' where id=?").param(tutor.accountId()).update();
        UUID old = UUID.randomUUID();
        jdbc.sql("""
                insert into tutor_profiles(id,tutor_id,version,status,description,experience_months,rate_vnd_60,current,
                    gender_self_declared,occupation,online_tools,learning_goals_taught)
                values (?, ?, 1, 'APPROVED', ?,24,200000,true,'FEMALE','SCHOOL_TEACHER',array['CAMERA'],array['FOUNDATION'])
                """).params(old,tutor.accountId(),DESCRIPTION).update();
        UUID record=pending(old,admin);
        jdbc.sql("""
                update tutor_verifications set status='VERIFIED',reviewed_by=?,reviewed_at=now(),verified_kinds=array['DEGREE']
                where id=?
                """).params(admin.accountId(),record).update();
        String key=UUID.randomUUID().toString();
        mvc.perform(put(PATH).with(sessions().as(tutor)).header("Idempotency-Key", key)
                .header("If-Match", "\"1\"").contentType(MediaType.APPLICATION_JSON)
                .content(body("IN_PERSON", "{\"kind\":\"RADIUS\",\"radiusKm\":10}")))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.version").value(2)).andExpect(jsonPath("$.status").value("APPROVED"));
        assertThat(jdbc.sql("select count(*) from tutor_verifications where profile_id in (select id from tutor_profiles where tutor_id=?)")
                .param(tutor.accountId()).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select current from tutor_profiles where id=?").param(old).query(Boolean.class).single()).isFalse();
        mvc.perform(get("/api/v1/tutors/"+tutor.accountId()+"/public-profile").with(sessions().as(newActor(Actor.Role.PARENT))))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.teachingMode").value("IN_PERSON"))
                .andExpect(jsonPath("$.verifiedKinds[0]").value("DEGREE"))
                .andExpect(jsonPath("$.genderSelfDeclared").doesNotExist())
                .andExpect(jsonPath("$.baseWardCode").doesNotExist());
        // Same command replays its version; stale edits cannot overwrite the replacement.
        mvc.perform(put(PATH).with(sessions().as(tutor)).header("Idempotency-Key",key).header("If-Match","\"1\"")
                .contentType(MediaType.APPLICATION_JSON).content(body("IN_PERSON","{\"kind\":\"RADIUS\",\"radiusKm\":10}")))
                .andExpect(status().isOk()).andExpect(Contract.matches()).andExpect(jsonPath("$.version").value(2));
        mvc.perform(put(PATH).with(sessions().as(tutor)).header("Idempotency-Key",UUID.randomUUID()).header("If-Match","\"1\"")
                .contentType(MediaType.APPLICATION_JSON).content(body("BOTH","{\"kind\":\"RADIUS\",\"radiusKm\":10}")))
                .andExpect(status().isPreconditionFailed()).andExpect(Contract.matches());
        // Changing professional claims returns to the normal draft/verification flow.
        String changed=body("IN_PERSON","{\"kind\":\"RADIUS\",\"radiusKm\":10}")
                .replace(DESCRIPTION,DESCRIPTION+" Thêm phương pháp dạy mới.");
        mvc.perform(put(PATH).with(sessions().as(tutor)).header("Idempotency-Key",UUID.randomUUID()).header("If-Match","\"2\"")
                .contentType(MediaType.APPLICATION_JSON).content(changed))
                .andExpect(status().isOk()).andExpect(Contract.matches()).andExpect(jsonPath("$.status").value("DRAFT"));
        assertThat(parties.currentPublicTutor(tutor.accountId()).orElseThrow().description()).isEqualTo(DESCRIPTION);
    }
    private Actor verifier() {
        Actor admin=newActor(Actor.Role.ADMIN);
        jdbc.sql("insert into admin_assignments(account_id,capability,granted_by) values (?,'VERIFY',?)")
                .params(admin.accountId(),admin.accountId()).update();
        return admin;
    }
    private UUID profile(Actor tutor,String mode,String gender,int rate,String state) {
        jdbc.sql("update accounts set display_name='Tutor for matching' where id=?").param(tutor.accountId()).update();
        UUID id=UUID.randomUUID();
        jdbc.sql("""
                insert into tutor_profiles(id,tutor_id,version,status,description,experience_months,rate_vnd_60,current,
                    teaching_mode,base_ward_code,teaching_area_kind,radius_km,gender_self_declared)
                values (?,?,1,?,?,24,?,?,?,'00001','RADIUS',10,?)
                """).params(id,tutor.accountId(),state,DESCRIPTION,rate,"APPROVED".equals(state),mode,gender).update();
        return id;
    }
    private UUID pending(UUID profile,Actor admin) {
        UUID id=UUID.randomUUID();
        jdbc.sql("""
                insert into tutor_verifications(id,profile_id,status,scope,evidence_key,assigned_to)
                values (?,?,'PENDING','MATH8_ALGEBRA',?,?)
                """).params(id,profile,"0".repeat(64),admin.accountId()).update();
        return id;
    }
    private String decision(UUID profile,String kinds,LocalDate issued) {
        return """
                {"profileVersionId":"%s","result":"VERIFIED","scope":"Toán 8","reason":"Đã đối chiếu",
                 "verifiedKinds":%s,"criminalRecordIssuedOn":%s}
                """.formatted(profile,kinds,issued==null?"null":"\""+issued+"\"");
    }
    private org.springframework.test.web.servlet.ResultActions decide(Actor admin,UUID record,String key,String body) throws Exception {
        return mvc.perform(post("/api/v1/admin/verifications/"+record+"/decision").with(sessions().as(admin))
                .header("If-Match","\"1\"").header("Idempotency-Key",key).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(Contract.matches());
    }
    private List<Parties.MatchableTutor> all(Parties.TutorFilter filter) {
        var result=new java.util.ArrayList<Parties.MatchableTutor>();
        UUID after=null;
        for (;;) {
            var page=parties.matchableTutors(filter,after,200); result.addAll(page);
            if (page.size()<200) return result;
            after=page.getLast().tutor().tutorId();
        }
    }
    @ParameterizedTest
    @CsvSource({"ONLINE,ONLINE,true","ONLINE,IN_PERSON,false","ONLINE,BOTH,true",
            "IN_PERSON,ONLINE,false","IN_PERSON,IN_PERSON,true","IN_PERSON,BOTH,true",
            "BOTH,ONLINE,true","BOTH,IN_PERSON,true","BOTH,BOTH,true"})
    void CR017_each_mode_pair_is_filtered_before_pagination(String need,String mode,boolean expected) {
        Actor tutor=newActor(Actor.Role.TUTOR);
        profile(tutor,mode,"FEMALE",200000,"APPROVED");
        var ids=all(new Parties.TutorFilter(need,null,false,200000)).stream().map(t->t.tutor().tutorId()).toList();
        assertThat(ids.contains(tutor.accountId())).isEqualTo(expected);
    }
    @Test
    void CR017_gender_price_and_missing_gender_fail_closed_only_when_filter_enabled() {
        Actor female=newActor(Actor.Role.TUTOR),male=newActor(Actor.Role.TUTOR),unknown=newActor(Actor.Role.TUTOR);
        profile(female,"ONLINE","FEMALE",200000,"APPROVED");
        profile(male,"ONLINE","MALE",200000,"APPROVED");
        profile(unknown,"ONLINE",null,200000,"APPROVED");
        var filtered=all(new Parties.TutorFilter("ONLINE","FEMALE",false,200000)).stream().map(t->t.tutor().tutorId()).toList();
        assertThat(filtered).contains(female.accountId()).doesNotContain(male.accountId(),unknown.accountId());
        var without=all(new Parties.TutorFilter("ONLINE",null,false,200000)).stream().map(t->t.tutor().tutorId()).toList();
        assertThat(without).contains(female.accountId(),male.accountId(),unknown.accountId());
        assertThat(all(new Parties.TutorFilter("ONLINE",null,false,199999)).stream().map(t->t.tutor().tutorId()))
                .doesNotContain(female.accountId(),male.accountId(),unknown.accountId());
    }
    @Test
    void CR017_structured_decision_requires_issue_date_replays_and_expires_at_twelve_months() throws Exception {
        Actor admin=verifier(),tutor=newActor(Actor.Role.TUTOR);
        UUID profile=profile(tutor,"ONLINE",null,200000,"PENDING"), record=pending(profile,admin);
        String kinds="[\"DEGREE\",\"EXPERIENCE\",\"CRIMINAL_RECORD\"]";
        decide(admin,record,UUID.randomUUID().toString(),decision(profile,kinds,null))
                .andExpect(status().isUnprocessableContent());
        decide(admin,record,UUID.randomUUID().toString(),decision(profile,kinds,LocalDate.now(clock).plusDays(1)))
                .andExpect(status().isUnprocessableContent());
        String key=UUID.randomUUID().toString(),body=decision(profile,kinds,LocalDate.now(clock).minusMonths(12).plusDays(1));
        decide(admin,record,key,body).andExpect(status().isOk()).andExpect(jsonPath("$.verifiedKinds.length()").value(3));
        decide(admin,record,key,body).andExpect(status().isOk()).andExpect(jsonPath("$.verifiedKinds.length()").value(3));
        mvc.perform(get("/api/v1/admin/verifications/"+record).with(sessions().as(admin)))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.verification.verifiedKinds.length()").value(3))
                .andExpect(jsonPath("$.verification.criminalRecordIssuedOn").value(LocalDate.now(clock).minusMonths(12).plusDays(1).toString()));
        assertThat(parties.currentPublicTutor(tutor.accountId()).orElseThrow().verifiedKinds())
                .containsExactlyInAnyOrder("DEGREE","EXPERIENCE","CRIMINAL_RECORD");
        assertThat(all(new Parties.TutorFilter("ONLINE",null,true,200000))).anySatisfy(t -> {
            assertThat(t.tutor().tutorId()).isEqualTo(tutor.accountId()); assertThat(t.v()).isEqualTo(1.0);
        });
        // Exact anniversary: no longer valid, even though the decision remains VERIFIED.
        jdbc.sql("update tutor_verifications set criminal_record_issued_on=? where id=?")
                .params(LocalDate.now(clock).minusMonths(12),record).update();
        mvc.perform(get("/api/v1/tutors/"+tutor.accountId()+"/public-profile").with(sessions().as(newActor(Actor.Role.PARENT))))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.verifiedKinds.length()").value(2));
        assertThat(parties.currentPublicTutor(tutor.accountId()).orElseThrow().verifiedKinds()).doesNotContain("CRIMINAL_RECORD");
        assertThat(all(new Parties.TutorFilter("ONLINE",null,true,200000)).stream().map(t->t.tutor().tutorId()))
                .doesNotContain(tutor.accountId());
        decide(admin,record,key,decision(profile,"[\"DEGREE\"]",null)).andExpect(status().isConflict());
    }
    @Test
    void CR017_embedding_pages_ignore_rate_ceiling_and_exclude_unapproved_or_locked_accounts() {
        Actor expensive=newActor(Actor.Role.TUTOR),draft=newActor(Actor.Role.TUTOR),locked=newActor(Actor.Role.TUTOR);
        UUID approved=profile(expensive,"ONLINE",null,Integer.MAX_VALUE,"APPROVED");
        profile(draft,"ONLINE",null,200000,"DRAFT"); profile(locked,"ONLINE",null,200000,"APPROVED");
        jdbc.sql("update accounts set status='LOCKED' where id=?").param(locked.accountId()).update();
        var result=new java.util.ArrayList<Parties.EmbeddingProfile>(); UUID after=null;
        for (;;) {
            var page=parties.embeddingProfiles(after,1); if (page.isEmpty()) break;
            result.addAll(page); after=page.getLast().tutorId();
        }
        assertThat(result.stream().map(Parties.EmbeddingProfile::profileVersionId)).contains(approved);
        assertThat(result.stream().map(Parties.EmbeddingProfile::tutorId)).doesNotContain(draft.accountId(),locked.accountId()).doesNotHaveDuplicates();
        org.assertj.core.api.Assertions.assertThatThrownBy(()->parties.embeddingProfiles(null,201)).isInstanceOf(IllegalArgumentException.class);
    }
    @Test
    void CR017_PII_names_include_only_the_students_own_family() {
        Actor parent=newActor(Actor.Role.PARENT),other=newActor(Actor.Role.PARENT);
        jdbc.sql("update accounts set display_name='Parent synthetic' where id=?").param(parent.accountId()).update();
        UUID student=UUID.randomUUID();
        jdbc.sql("insert into students(id,parent_id,display_name) values (?,?,'First synthetic'),(?,?,'Sibling synthetic'),(?,?,'Other family')")
                .params(student,parent.accountId(),UUID.randomUUID(),parent.accountId(),UUID.randomUUID(),other.accountId()).update();
        assertThat(parties.familyDisplayNames(student)).containsExactlyInAnyOrder("Parent synthetic","First synthetic","Sibling synthetic");
        assertThat(parties.familyDisplayNames(UUID.randomUUID())).isEmpty();
    }

    @ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={
            "\"baseWardCode\":\"01\"", "\"teachingMode\":\"INVALID\"", "\"travelBufferMinutes\":121",
            "\"maxActiveClasses\":0", "\"genderSelfDeclared\":\"INVALID\"", "\"occupation\":\"INVALID\"",
            "\"learningGoalsTaught\":[\"FOUNDATION\",\"FOUNDATION\"]", "\"onlineTools\":[null]",
            "\"teachingArea\":{\"kind\":\"RADIUS\",\"radiusKm\":31}",
            "\"teachingArea\":{\"kind\":\"LIST\",\"divisionCodes\":[\"bad\"]}"})
    void CR017_invalid_attributes_are_422_and_leave_no_profile(String field) throws Exception {
        Actor tutor=newActor(Actor.Role.TUTOR);
        String body="{\"description\":\""+DESCRIPTION+"\",\"experienceMonths\":24,\"rateVnd60\":200000,\"subject\":\"MATH8_ALGEBRA\","+field+"}";
        mvc.perform(put(PATH).with(sessions().as(tutor)).header("Idempotency-Key",UUID.randomUUID()).header("If-None-Match","*")
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isUnprocessableContent()).andExpect(Contract.matches());
        assertThat(jdbc.sql("select count(*) from tutor_profiles where tutor_id=?").param(tutor.accountId()).query(Integer.class).single()).isZero();
    }
    @Test
    void CR017_new_private_fields_are_erased_even_after_the_original_verifier_is_revoked() throws Exception {
        Actor tutor=newActor(Actor.Role.TUTOR),admin=verifier();
        UUID profile=profile(tutor,"IN_PERSON","FEMALE",200000,"PENDING"),record=pending(profile,admin);
        decide(admin,record,UUID.randomUUID().toString(),decision(profile,"[\"CRIMINAL_RECORD\"]",LocalDate.now(clock)))
                .andExpect(status().isOk());
        jdbc.sql("update admin_assignments set revoked_at=now() where account_id=?").param(admin.accountId()).update();
        jdbc.sql("update accounts set status='DELETED' where id=?").param(tutor.accountId()).update();
        erasure.purge(tutor.accountId(),"DB_CONTENT");
        assertThat(jdbc.sql("select base_ward_code from tutor_profiles where id=?").param(profile).query(String.class).optional()).isEmpty();
        assertThat(jdbc.sql("select gender_self_declared from tutor_profiles where id=?").param(profile).query(String.class).optional()).isEmpty();
        assertThat(jdbc.sql("select cardinality(verified_kinds) from tutor_verifications where id=?").param(record).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select criminal_record_issued_on from tutor_verifications where id=?").param(record).query(LocalDate.class).optional()).isEmpty();
    }

    @Test
    void CR017_all_private_attributes_roundtrip_and_matching_returns_the_complete_projection() throws Exception {
        Actor tutor=newActor(Actor.Role.TUTOR);
        String body=body("BOTH","{\"kind\":\"LIST\",\"divisionCodes\":[\"01\",\"00001\"]}").stripTrailing();
        body=body.substring(0,body.lastIndexOf('}'))+",\"travelBufferMinutes\":45,\"curricula\":[\"CANH_DIEU\"],"
                +"\"teachingStyles\":[\"PATIENT_EXPLAINING\"],\"availableUntil\":\"2027-12-31\",\"maxActiveClasses\":3}";
        mvc.perform(put(PATH).with(sessions().as(tutor)).header("Idempotency-Key",UUID.randomUUID()).header("If-None-Match","*")
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk()).andExpect(Contract.matches());
        mvc.perform(get(PATH).with(sessions().as(tutor))).andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.teachingArea.divisionCodes[1]").value("00001"))
                .andExpect(jsonPath("$.genderSelfDeclared").value("FEMALE"))
                .andExpect(jsonPath("$.curricula[0]").value("CANH_DIEU"))
                .andExpect(jsonPath("$.availableUntil").value("2027-12-31"))
                .andExpect(jsonPath("$.maxActiveClasses").value(3));
        jdbc.sql("update accounts set display_name='Tutor projection' where id=?").param(tutor.accountId()).update();
        jdbc.sql("update tutor_profiles set status='APPROVED',current=true where tutor_id=?").param(tutor.accountId()).update();
        var projection=all(new Parties.TutorFilter("IN_PERSON","FEMALE",false,200000)).stream()
                .filter(t->t.tutor().tutorId().equals(tutor.accountId())).findFirst().orElseThrow();
        assertThat(projection.baseWardCode()).isEqualTo("00001");
        assertThat(projection.teachingArea().divisionCodes()).containsExactly("01","00001");
        assertThat(projection.travelBufferMinutes()).isEqualTo(45);
        assertThat(projection.maxActiveClasses()).isEqualTo(3);
        assertThat(projection.availableUntil()).isEqualTo(LocalDate.of(2027,12,31));
        assertThat(projection.learningGoalsTaught()).containsExactly("FOUNDATION");
        assertThat(projection.curricula()).containsExactly("CANH_DIEU");
        assertThat(projection.teachingStyles()).containsExactly("PATIENT_EXPLAINING");
        assertThat(projection.v()).isZero();
    }

    @Test
    void CR017_legacy_save_receipts_remain_replayable_after_upgrade() throws Exception {
        Actor tutor=newActor(Actor.Role.TUTOR);
        UUID profile=profile(tutor,"ONLINE",null,200000,"DRAFT");
        String key=UUID.randomUUID().toString();
        tx.executeWithoutResult(status -> {
            var receipt=receipts.begin(tutor.accountId(),"SAVE_TUTOR_PROFILE",key,java.util.Map.of(
                    "precondition","*","description",DESCRIPTION,"experienceMonths",24,"rateVnd60",200000,"subject","MATH8_ALGEBRA"));
            receipts.succeed(receipt.id(),"TUTOR_PROFILE",profile);
        });
        String input="{\"description\":\""+DESCRIPTION+"\",\"experienceMonths\":24,\"rateVnd60\":200000,\"subject\":\"MATH8_ALGEBRA\"}";
        mvc.perform(put(PATH).with(sessions().as(tutor)).header("Idempotency-Key",key).header("If-None-Match","*")
                .contentType(MediaType.APPLICATION_JSON).content(input)).andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.id").value(profile.toString()));
    }

    @Test void M13_gender_availability_and_capacity_changes_inherit_approval_but_subject_change_is_422() throws Exception {
        Actor tutor=newActor(Actor.Role.TUTOR);
        profile(tutor,"ONLINE","FEMALE",200000,"APPROVED");
        String input="{\"description\":\""+DESCRIPTION+"\",\"experienceMonths\":24,\"rateVnd60\":200000,\"subject\":\"MATH8_ALGEBRA\","
                +"\"genderSelfDeclared\":\"MALE\",\"availableUntil\":\"2027-12-31\",\"maxActiveClasses\":4,\"baseWardCode\":\"00001\",\"teachingArea\":{\"kind\":\"RADIUS\",\"radiusKm\":10}}";
        mvc.perform(put(PATH).with(sessions().as(tutor)).header("Idempotency-Key",UUID.randomUUID()).header("If-Match","\"1\"")
                .contentType(MediaType.APPLICATION_JSON).content(input)).andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.status").value("APPROVED")).andExpect(jsonPath("$.genderSelfDeclared").value("MALE"))
                .andExpect(jsonPath("$.availableUntil").value("2027-12-31")).andExpect(jsonPath("$.maxActiveClasses").value(4));
        mvc.perform(put(PATH).with(sessions().as(tutor)).header("Idempotency-Key",UUID.randomUUID()).header("If-Match","\"2\"")
                .contentType(MediaType.APPLICATION_JSON).content(input.replace("MATH8_ALGEBRA","OTHER")))
                .andExpect(status().isUnprocessableContent()).andExpect(Contract.matches());
        assertThat(jdbc.sql("select count(*) from tutor_profiles where tutor_id=?").param(tutor.accountId()).query(Integer.class).single()).isEqualTo(2);
    }
    @Test void M13_needs_info_resubmission_preserves_omitted_attributes_and_explicit_null_clears() throws Exception {
        var tutor=newActor(Actor.Role.TUTOR); var admin=verifier();
        UUID old=profile(tutor,"BOTH","FEMALE",200000,"PENDING"), record=pending(old,admin);
        jdbc.sql("update tutor_profiles set curricula=array['CANH_DIEU'],travel_buffer_minutes=45,max_active_classes=3 where id=?").param(old).update();
        jdbc.sql("update tutor_verifications set reason='Bổ sung minh chứng' where id=?").param(record).update();
        String input="{\"description\":\""+DESCRIPTION+"\",\"experienceMonths\":24,\"rateVnd60\":200000,\"subject\":\"MATH8_ALGEBRA\"}";
        String key=UUID.randomUUID().toString();
        for(int i=0;i<2;i++) mvc.perform(put(PATH).with(sessions().as(tutor)).header("Idempotency-Key",key).header("If-Match","\"1\"")
                .contentType(MediaType.APPLICATION_JSON).content(input)).andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.version").value(2)).andExpect(jsonPath("$.teachingMode").value("BOTH"))
                .andExpect(jsonPath("$.genderSelfDeclared").value("FEMALE")).andExpect(jsonPath("$.travelBufferMinutes").value(45))
                .andExpect(jsonPath("$.curricula[0]").value("CANH_DIEU")).andExpect(jsonPath("$.maxActiveClasses").value(3));
        mvc.perform(put(PATH).with(sessions().as(tutor)).header("Idempotency-Key",UUID.randomUUID()).header("If-Match","\"2\"")
                .contentType(MediaType.APPLICATION_JSON).content(input.replace("}",",\"genderSelfDeclared\":null,\"curricula\":[]}")))
                .andExpect(status().isOk()).andExpect(Contract.matches()).andExpect(jsonPath("$.genderSelfDeclared").doesNotExist())
                .andExpect(jsonPath("$.curricula").isEmpty()).andExpect(jsonPath("$.teachingMode").value("BOTH"));
    }
    @Test void M13_embedding_profile_is_current_approved_with_name_and_family_overflow_is_controlled() {
        var tutor=newActor(Actor.Role.TUTOR);
        UUID id=profile(tutor,"ONLINE",null,200000,"APPROVED");
        assertThat(parties.embeddingProfile(id).orElseThrow().displayName()).isEqualTo("Tutor for matching");
        jdbc.sql("update tutor_profiles set current=false where id=?").param(id).update();
        assertThat(parties.embeddingProfile(id)).isEmpty();
        UUID both=profile(newActor(Actor.Role.TUTOR),"BOTH",null,200000,"APPROVED");
        assertThat(parties.supportsTeachingMode(both,"IN_PERSON")).isTrue();
        assertThat(parties.supportsTeachingMode(both,"INVALID")).isFalse();
        var parent=newActor(Actor.Role.PARENT); UUID student=UUID.randomUUID();
        jdbc.sql("update accounts set display_name='Parent' where id=?").param(parent.accountId()).update();
        jdbc.sql("insert into students(id,parent_id,display_name) values (?,?,'Student')").params(student,parent.accountId()).update();
        for(int i=0;i<10;i++) jdbc.sql("insert into students(id,parent_id,display_name) values (?,?,'Sibling')")
                .params(UUID.randomUUID(),parent.accountId()).update();
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> parties.familyDisplayNames(student))
                .isInstanceOfSatisfying(com.tutorbridge.platform.api.ApiException.class,ex -> assertThat(ex.code()).isEqualTo("EMBEDDING_FAMILY_LIMIT"));
    }
}
