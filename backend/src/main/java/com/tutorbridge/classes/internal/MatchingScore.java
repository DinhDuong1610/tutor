package com.tutorbridge.classes.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.HashSet;
import java.util.List;

/** CR-017 formula v2. Decimal rounding is part of the versioned algorithm. */
final class MatchingScore {
    private MatchingScore() {}

    static BigDecimal rounded(double value) {
        if (!Double.isFinite(value)) throw new IllegalArgumentException("Non-finite matching component");
        return BigDecimal.valueOf(Math.clamp(value, 0, 1)).setScale(6, RoundingMode.HALF_UP);
    }

    static BigDecimal semantic(double cosine) { return rounded((cosine + 1) / 2); }

    static BigDecimal distance(double km, double radius) { return rounded(1 - Math.min(km, radius) / radius); }

    static BigDecimal preferences(List<String> goals, String curriculum, List<String> styles,
            List<String> taughtGoals, List<String> curricula, List<String> taughtStyles) {
        double sum = 0;
        int count = 0;
        if (!goals.isEmpty()) {
            sum += goals.stream().filter(taughtGoals::contains).count() / (double) goals.size();
            count++;
        }
        if (curriculum != null) { sum += curricula.contains(curriculum) ? 1 : 0; count++; }
        if (!styles.isEmpty()) {
            var union = new HashSet<>(styles);
            union.addAll(taughtStyles);
            sum += styles.stream().filter(taughtStyles::contains).count() / (double) union.size();
            count++;
        }
        return rounded(count == 0 ? .5 : sum / count);
    }

    static BigDecimal total(boolean semantic, boolean inPerson, BigDecimal s, BigDecimal e,
            BigDecimal a, BigDecimal d, BigDecimal m, BigDecimal v) {
        BigDecimal result = BigDecimal.ZERO;
        BigDecimal[] components = semantic ? new BigDecimal[]{s,e,a,d,m,v} : new BigDecimal[]{e,a,d,m,v};
        String[] weights = semantic
                ? (inPerson ? new String[]{".40",".15",".15",".10",".15",".05"}
                            : new String[]{".45",".20",".15","0",".15",".05"})
                : (inPerson ? new String[]{".35",".20",".15",".20",".10"}
                            : new String[]{".40",".25","0",".25",".10"});
        for (int i=0; i<components.length; i++) {
            if (components[i] != null) result = result.add(components[i].multiply(new BigDecimal(weights[i])));
        }
        return result.setScale(6, RoundingMode.HALF_UP);
    }

    static double haversine(double lat1, double lon1, double lat2, double lon2) {
        double lat = Math.toRadians(lat2-lat1), lon = Math.toRadians(lon2-lon1);
        double a = Math.pow(Math.sin(lat/2),2) + Math.cos(Math.toRadians(lat1))
                * Math.cos(Math.toRadians(lat2)) * Math.pow(Math.sin(lon/2),2);
        return 6371.0088 * 2 * Math.asin(Math.sqrt(Math.clamp(a,0,1)));
    }
}
