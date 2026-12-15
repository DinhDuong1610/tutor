package com.tutorbridge.classes.internal;

import static org.assertj.core.api.Assertions.assertThat;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;

class MatchingScoreTest {
    private static BigDecimal n(String s) { return new BigDecimal(s); }
    @Test void CR017_all_four_weight_rows_have_hand_calculated_totals() {
        // s=.8 e=.6 a=.4 d=.2 m=.7 v=.5
        assertThat(MatchingScore.total(true,false,n(".8"),n(".6"),n(".4"),null,n(".7"),n(".5")))
                .isEqualByComparingTo(".670000");
        assertThat(MatchingScore.total(true,true,n(".8"),n(".6"),n(".4"),n(".2"),n(".7"),n(".5")))
                .isEqualByComparingTo(".620000");
        assertThat(MatchingScore.total(false,false,null,n(".6"),n(".4"),null,n(".7"),n(".5")))
                .isEqualByComparingTo(".565000");
        assertThat(MatchingScore.total(false,true,null,n(".6"),n(".4"),n(".2"),n(".7"),n(".5")))
                .isEqualByComparingTo(".510000");
    }
    @Test void CR017_semantic_clamps_negative_cosine_and_rounds_to_six_places() {
        assertThat(MatchingScore.semantic(-1)).isEqualByComparingTo("0");
        assertThat(MatchingScore.semantic(0)).isEqualByComparingTo(".5");
        assertThat(MatchingScore.semantic(1.00001)).isEqualByComparingTo("1");
        assertThat(MatchingScore.semantic(-1.00001)).isEqualByComparingTo("0");
        assertThat(MatchingScore.semantic(.33333333)).isEqualByComparingTo(".666667");
    }
    @Test void CR017_preference_mean_uses_only_selected_fields_and_jaccard_includes_extra_styles() {
        assertThat(MatchingScore.preferences(List.of(),null,List.of(),List.of(),List.of(),List.of()))
                .isEqualByComparingTo(".5");
        // goals 1/2, curriculum 1, styles intersection 1 / union 3: (1/2+1+1/3)/3=11/18
        assertThat(MatchingScore.preferences(List.of("FOUNDATION","ADVANCED"),"CANH_DIEU",List.of("a","b"),
                List.of("FOUNDATION"),List.of("CANH_DIEU"),List.of("b","c")))
                .isEqualByComparingTo(".611111");
        assertThat(MatchingScore.preferences(List.of(),"CANH_DIEU",List.of(),List.of(),List.of(),List.of()))
                .isEqualByComparingTo("0");
    }
    @Test void CR017_distance_is_bounded_and_haversine_handles_same_point_and_antipodes() {
        assertThat(MatchingScore.distance(5,10)).isEqualByComparingTo(".5");
        assertThat(MatchingScore.distance(20,10)).isEqualByComparingTo("0");
        assertThat(MatchingScore.haversine(10,106,10,106)).isZero();
        assertThat(MatchingScore.haversine(0,0,0,180)).isBetween(20015.0,20016.0);
    }
}
