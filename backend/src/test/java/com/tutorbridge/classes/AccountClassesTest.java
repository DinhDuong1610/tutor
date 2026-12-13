package com.tutorbridge.classes;

import static org.assertj.core.api.Assertions.assertThat;

import com.tutorbridge.IntegrationTest;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.classes.api.AccountClasses;
import com.tutorbridge.classes.api.AccountClasses.Counterpart;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/** AC-UC14-02: trusted class facts remain available after either account is locked. */
@Transactional
class AccountClassesTest extends IntegrationTest {
    @Autowired AccountClasses classes;
    @Autowired AcceptOffer accept;
    @Autowired TransactionTemplate tx;
    private OfferFixture fixture;

    @BeforeEach
    void setUp() { fixture = new OfferFixture(jdbc, tx); }

    @Test
    void AC_UC14_02_counts_waiting_and_active_for_both_sides_even_when_locked() {
        var student = fixture.student();
        var tutor = fixture.tutor();
        classroom(student, tutor, 16);
        UUID active = classroom(fixture.student(student.parentId()), tutor, 18);
        jdbc.sql("update classes set status='ACTIVE' where id=?").param(active).update();
        UUID ended = classroom(fixture.student(student.parentId()), tutor, 20);
        end(ended);
        classroom(fixture.student(), fixture.tutor(), 18);

        assertThat(classes.activeClassCount(student.parentId())).isEqualTo(2);
        assertThat(classes.activeClassCount(tutor.id())).isEqualTo(2);
        lock(student.parentId());
        lock(tutor.id());
        assertThat(classes.activeClassCount(student.parentId())).isEqualTo(2);
        assertThat(classes.activeClassCount(tutor.id())).isEqualTo(2);
        assertThat(classes.activeClassCount(student.id())).isZero();
        assertThat(classes.activeClassCount(UUID.randomUUID())).isZero();
        assertThat(classes.activeClassCount(newAccount())).isZero();
    }

    @Test
    void AC_UC14_02_shared_class_is_symmetric_including_class_history_and_locked_accounts() {
        var student = fixture.student();
        var tutor = fixture.tutor();
        UUID id = classroom(student, tutor, 18);
        assertThat(classes.shareClass(student.parentId(), tutor.id())).isTrue();
        assertThat(classes.shareClass(tutor.id(), student.parentId())).isTrue();
        end(id);
        lock(student.parentId());
        lock(tutor.id());
        assertThat(classes.shareClass(student.parentId(), tutor.id())).isTrue();
        assertThat(classes.shareClass(tutor.id(), student.parentId())).isTrue();
        assertThat(classes.shareClass(student.parentId(), student.parentId())).isFalse();
        assertThat(classes.shareClass(student.parentId(), UUID.randomUUID())).isFalse();
        assertThat(classes.shareClass(student.id(), tutor.id())).isFalse();
        assertThat(classes.shareClass(fixture.student().parentId(), tutor.id())).isFalse();
        assertThat(classes.shareClass(fixture.tutor().id(), tutor.id())).isFalse();
    }

    @Test
    void AC_UC14_02_counterparts_are_unique_active_other_accounts_in_uuid_keyset_order() {
        var student = fixture.student();
        var first = fixture.tutor();
        var second = fixture.tutor();
        classroom(student, first, 16);
        classroom(fixture.student(student.parentId()), first, 18);
        UUID active = classroom(student, second, 20);
        jdbc.sql("update classes set status='ACTIVE' where id=?").param(active).update();
        var historical = fixture.tutor();
        end(classroom(fixture.student(student.parentId()), historical, 18));
        classroom(fixture.student(), fixture.tutor(), 18);
        lock(student.parentId());
        lock(first.id());
        var expected = List.of(first.id(), second.id()).stream()
                .sorted(Comparator.comparing(UUID::toString)).map(Counterpart::new).toList();

        assertThat(classes.counterparts(student.parentId(), null, 200)).containsExactlyElementsOf(expected);
        assertThat(classes.counterparts(student.parentId(), null, 1)).containsExactly(expected.getFirst());
        assertThat(classes.counterparts(student.parentId(), expected.getFirst().accountId(), 1))
                .containsExactly(expected.getLast());
        assertThat(classes.counterparts(student.parentId(), expected.getLast().accountId(), 200)).isEmpty();
        assertThat(classes.counterparts(first.id(), null, 200)).containsExactly(new Counterpart(student.parentId()));
        assertThat(classes.counterparts(historical.id(), null, 200)).isEmpty();
        assertThat(classes.counterparts(UUID.randomUUID(), null, 200)).isEmpty();
    }

    @Test
    void AC_UC14_02_tutor_counterparts_include_multiple_parents_without_linking_their_families() {
        var first = fixture.student();
        var second = fixture.student();
        var tutor = fixture.tutor();
        classroom(first, tutor, 16);
        classroom(second, tutor, 18);
        classroom(fixture.student(first.parentId()), tutor, 20);
        lock(second.parentId());
        var expected = List.of(first.parentId(), second.parentId()).stream()
                .sorted(Comparator.comparing(UUID::toString)).map(Counterpart::new).toList();
        assertThat(classes.counterparts(tutor.id(), null, 200)).containsExactlyElementsOf(expected);
        assertThat(classes.activeClassCount(tutor.id())).isEqualTo(3);
        assertThat(classes.shareClass(first.parentId(), second.parentId())).isFalse();
        assertThat(classes.counterparts(first.parentId(), null, 200)).containsExactly(new Counterpart(tutor.id()));
    }

    @Test
    void AC_UC14_02_scan_crosses_batches_and_caps_counterpart_pages_at_200() {
        var student = fixture.student();
        var templateTutor = fixture.tutor();
        UUID template = classroom(student, templateTutor, 18);
        // Isolated synthetic class rows without bookings: this test exercises the read port only.
        List<UUID> tutors = new ArrayList<>();
        tutors.add(templateTutor.id());
        for (int i = 0; i < 201; i++) {
            var party = fixture.tutor();
            UUID tutor = party.id();
            var need = fixture.need(student);
            UUID offer = fixture.offer(need, party);
            jdbc.sql("""
                    insert into classes(id,originating_need_id,accepted_offer_id,student_id,tutor_id,
                                        status,duration_minutes,price_vnd_session)
                    values (?,?,?,?,?,'WAITING',90,150000)
                    """).params(UUID.randomUUID(), need.id(), offer, student.id(), tutor).update();
            tutors.add(tutor);
            lock(tutor);
        }
        lock(student.parentId());
        var expected = tutors.stream().sorted(Comparator.comparing(UUID::toString)).map(Counterpart::new).toList();
        var first = classes.counterparts(student.parentId(), null, Integer.MAX_VALUE);
        assertThat(first).containsExactlyElementsOf(expected.subList(0, 200));
        assertThat(classes.counterparts(student.parentId(), first.getLast().accountId(), 200))
                .containsExactlyElementsOf(expected.subList(200, 202));
        assertThat(classes.activeClassCount(student.parentId())).isEqualTo(202);
        assertThat(classes.shareClass(student.parentId(), expected.getLast().accountId())).isTrue();
        assertThat(classes.counterparts(student.parentId(), null, 0)).hasSize(1);
        assertThat(classes.counterparts(student.parentId(), null, -1)).hasSize(1);
        end(template);
        assertThat(classes.activeClassCount(student.parentId())).isEqualTo(201);
    }

    private UUID classroom(OfferFixture.Student student, OfferFixture.Tutor tutor, int hour) {
        UUID offer = fixture.offer(fixture.need(student), tutor, fixture.sessionStart(hour, 0));
        return accept.accept(tutor.id(), offer, 1, UUID.randomUUID().toString()).id();
    }

    private void lock(UUID id) {
        jdbc.sql("update accounts set status='LOCKED' where id=?").param(id).update();
    }

    private void end(UUID id) {
        jdbc.sql("update classes set status='ENDED',ended_at=now() where id=?").param(id).update();
    }
}
