package com.tutorbridge.classes.internal;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import com.tutorbridge.platform.api.ApiException;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class ScheduleChangeWindowTest {
    @Test void AC_UC08_01_only_future_exact_agreement_duration_is_accepted() {
        Instant now=Instant.parse("2030-01-01T00:00:00Z");
        for (int minutes:new int[]{60,90,120}) {
            var valid=new MatchingRunService.Window(now.plusSeconds(1),now.plusSeconds(1+minutes*60L));
            assertThatCode(()->ScheduleChangeService.validateWindow(valid,minutes,now)).doesNotThrowAnyException();
            var shortWindow=new MatchingRunService.Window(valid.start(),valid.end().minusNanos(1));
            assertThatThrownBy(()->ScheduleChangeService.validateWindow(shortWindow,minutes,now)).isInstanceOf(ApiException.class);
        }
        for (var invalid:new MatchingRunService.Window[]{null,new MatchingRunService.Window(now,now.plusSeconds(5400)),
                new MatchingRunService.Window(now.minusSeconds(1),now.plusSeconds(5399)),
                new MatchingRunService.Window(now.plusSeconds(1),now),new MatchingRunService.Window(null,null)}) {
            assertThatThrownBy(()->ScheduleChangeService.validateWindow(invalid,90,now)).isInstanceOf(ApiException.class);
        }
    }
}
