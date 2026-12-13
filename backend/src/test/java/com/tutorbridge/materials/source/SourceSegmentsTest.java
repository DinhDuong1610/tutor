package com.tutorbridge.materials.source;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

import com.tutorbridge.IntegrationTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.materials.source.api.SourceSegments;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

class SourceSegmentsTest extends IntegrationTest {
    @Autowired SourceSegments segments;
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    UUID classId;
    UUID ownerId;
    UUID versionId;

    @BeforeEach void setUp() {
        var f = new OfferFixture(jdbc, tx);
        var need = f.need(f.student());
        var tutor = f.tutor();
        ownerId = tutor.id();
        classId = accept.accept(ownerId, f.offer(need, tutor), 1, UUID.randomUUID().toString()).id();
        versionId = version();
    }

    @Test void TX11_returns_only_usable_segments_of_requested_version_in_ordinal_order() {
        UUID third = segment(versionId, 3, "Third", true);
        segment(versionId, 2, "Excluded", false);
        UUID first = segment(versionId, 1, "First", true);
        segment(version(), 1, "Other version", true);

        assertThat(segments.usable(versionId, 7, 200)).containsExactly(
                new SourceSegments.Segment(first, "Section 1", "First"),
                new SourceSegments.Segment(third, "Section 3", "Third"));
        assertThat(segments.usable(versionId, 7, 1))
                .containsExactly(new SourceSegments.Segment(first, "Section 1", "First"));
        // No actor or grant is required here: access/planning owns permission checks.
        assertThat(jdbc.sql("select count(*) from material_grants where material_version_id=?")
                .param(versionId).query(Integer.class).single()).isZero();
    }

    @ParameterizedTest
    @ValueSource(strings = {"UPLOADING", "PROCESSING", "REVIEW", "FAILED", "REVOKED", "DELETED"})
    void TX11_non_READY_versions_return_empty_even_with_usable_segments(String state) {
        segment(versionId, 1, "Must not escape", true);
        assertThat(segments.usable(versionId, 7, 1)).hasSize(1);
        jdbc.sql("update material_versions set state=? where id=?").params(state, versionId).update();
        assertThat(segments.usable(versionId, 7, 1)).isEmpty();
    }

    @Test void TX11_epoch_mismatch_and_missing_version_return_empty() {
        segment(versionId, 1, "Current source", true);
        assertThat(segments.usable(versionId, 6, 200)).isEmpty();
        assertThat(segments.usable(versionId, 8, 200)).isEmpty();
        assertThat(segments.usable(UUID.randomUUID(), 7, 200)).isEmpty();
        assertThat(segments.usable(versionId, 7, 200)).hasSize(1);
        jdbc.sql("update material_versions set access_epoch=8 where id=?").param(versionId).update();
        assertThat(segments.usable(versionId, 7, 200)).isEmpty();
        assertThat(segments.usable(versionId, 8, 200)).hasSize(1);
    }

    @Test void TX11_empty_version_and_all_unusable_return_empty() {
        assertThat(segments.usable(versionId, 7, 200)).isEmpty();
        segment(versionId, 1, "Not usable", false);
        assertThat(segments.usable(versionId, 7, 200)).isEmpty();
    }

    @Test void TX11_text_is_capped_at_20000_Unicode_code_points_without_changing_storage() {
        String exact = "a".repeat(20000);
        String unicode = "\uD83D\uDE00".repeat(20000);
        segment(versionId, 1, exact, true);
        UUID longId = segment(versionId, 2, unicode + "tail", true);
        var found = segments.usable(versionId, 7, 200);
        assertThat(found).extracting(SourceSegments.Segment::text).containsExactly(exact, unicode);
        assertThat(found.get(1).text().codePointCount(0, found.get(1).text().length())).isEqualTo(20000);
        assertThat(jdbc.sql("select text_content from source_segments where id=?")
                .param(longId).query(String.class).single()).isEqualTo(unicode + "tail");
    }

    @Test void TX11_limit_200_caps_results_after_filtering_in_ordinal_order() {
        jdbc.sql("""
                insert into source_segments(id,material_version_id,class_id,ordinal,locator,text_content,usable)
                select gen_random_uuid(),?,?,n,'Section '||n,'Fixture '||n,n>1
                from generate_series(1,202) n
                """).params(versionId, classId).update();
        var found = segments.usable(versionId, 7, 200);
        assertThat(found).hasSize(200);
        assertThat(found.getFirst().locator()).isEqualTo("Section 2");
        assertThat(found.getLast().locator()).isEqualTo("Section 201");
    }

    @ParameterizedTest
    @ValueSource(ints = {Integer.MIN_VALUE, -1, 0, 201, Integer.MAX_VALUE})
    void TX11_invalid_limit_is_rejected(int limit) {
        assertThatIllegalArgumentException().isThrownBy(() -> segments.usable(versionId, 7, limit));
    }

    private UUID version() {
        UUID materialId = UUID.randomUUID();
        UUID id = UUID.randomUUID();
        jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,'TX11 test fixture')")
                .params(materialId, classId, ownerId).update();
        jdbc.sql("""
                insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,
                  sha256,state,access_epoch,extracted_characters,pdf_pages,teacher_reviewed_at,
                  created_at,expires_at,filename,permission_basis)
                values (?,?,?,1,?,'application/pdf',10,repeat('0',64),'READY',7,100,1,now(),
                  now(),now()+interval '60 seconds','fixture.pdf','Synthetic test fixture')
                """).params(id, materialId, classId, UUID.randomUUID().toString()).update();
        return id;
    }

    private UUID segment(UUID version, int ordinal, String text, boolean usable) {
        UUID id = UUID.randomUUID();
        jdbc.sql("""
                insert into source_segments(id,material_version_id,class_id,ordinal,locator,text_content,usable)
                values (?,?,?,?,?,?,?)
                """).params(id, version, classId, ordinal, "Section " + ordinal, text, usable).update();
        return id;
    }
}
