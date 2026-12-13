package com.tutorbridge.materials.planning.internal;

import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.classes.api.ClassAccess;
import java.util.*;
import java.util.function.UnaryOperator;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/** Data minimization before context leaves Spring; never logs original free text. */
@Component
class PlanningPrivacy {
    private static final Pattern CONTACT=Pattern.compile(
            "(?iu)[\\w.+-]+@[\\w.-]+\\.[\\p{L}]{2,}|(?<![\\p{L}\\d])(?:\\+?\\d[\\d .()-]{7,}\\d)(?![\\p{L}\\d])");
    private static final Pattern ADDRESS=Pattern.compile("(?imu)^(?:địa chỉ|address|liên hệ|contact)\\s*[:：].*$");
    private final Parties parties;
    PlanningPrivacy(Parties parties) { this.parties=parties; }
    UnaryOperator<String> filter(ClassAccess.ClassInfo classroom) {
        var names=new ArrayList<String>(parties.studentDisplayNames(List.of(classroom.studentId())).values());
        parties.currentPublicTutor(classroom.tutorId()).ifPresent(t->names.add(t.displayName()));
        var patterns=names.stream().filter(n->n!=null && !n.isBlank())
                .map(n->Pattern.compile("(?iu)(?<![\\p{L}\\p{N}])"+Pattern.quote(n)+"(?![\\p{L}\\p{N}])")).toList();
        return text->{
            String value=ADDRESS.matcher(CONTACT.matcher(text).replaceAll("[ẩn liên hệ]")).replaceAll("[ẩn địa chỉ]");
            for(var pattern:patterns) value=pattern.matcher(value).replaceAll("[ẩn tên]");
            return value;
        };
    }
    static String bounded(String text,int max) { return text.substring(0,text.offsetByCodePoints(0,Math.min(max,text.codePointCount(0,text.length())))); }
}
