package com.tutorbridge.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.ApiException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.IllegalTransactionStateException;

/** ClassAccess.lockClass, for callers such as TX07 that count rows under the class lock (S1). */
class ClassAccessLockClassTest extends LessonLogTestSupport {
    @Autowired ClassAccess access;

    @Test void members_lock_their_class_only_inside_a_transaction_and_others_see_no_class() {
        var read=access.readClass(tutor,classId);
        ClassAccess.ClassInfo byTutor=tx.execute(s->access.lockClass(tutor,classId));
        ClassAccess.ClassInfo byParent=tx.execute(s->access.lockClass(parent,classId));
        assertThat(byTutor).isEqualTo(read);
        assertThat(byParent.classId()).isEqualTo(classId);
        assertThatThrownBy(()->access.lockClass(tutor,classId)).isInstanceOf(IllegalTransactionStateException.class);
        assertThatThrownBy(()->tx.execute(s->access.lockClass(newActor(Actor.Role.PARENT),classId)))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(()->tx.execute(s->access.lockClass(newActor(Actor.Role.TUTOR),classId)))
                .isInstanceOf(ApiException.class);
    }
}
