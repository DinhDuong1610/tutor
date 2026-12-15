package com.tutorbridge.identity.internal;

import com.tutorbridge.identity.api.TeachingArea;
import com.tutorbridge.platform.api.ApiException;
import com.tutorbridge.platform.api.ApiException.FieldProblem;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;

/** CR-017 self-declared fields; never use this private projection as a public tutor DTO. */
public record ProfileAttributes(String teachingMode, String baseWardCode, TeachingArea teachingArea, Integer travelBufferMinutes, String genderSelfDeclared, List<String> learningGoalsTaught, List<String> curricula, List<String> teachingStyles, List<String> onlineTools, LocalDate availableUntil, Integer maxActiveClasses, String occupation) {
    public ProfileAttributes {
        teachingMode = teachingMode == null ? "ONLINE" : teachingMode;
        travelBufferMinutes = travelBufferMinutes == null ? 30 : travelBufferMinutes;
        learningGoalsTaught = copy(learningGoalsTaught);
        curricula = copy(curricula);
        teachingStyles = copy(teachingStyles);
        onlineTools = copy(onlineTools);
    }
    private static List<String> copy(List<String> values) {
        if (values != null && values.stream().anyMatch(java.util.Objects::isNull)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"VALIDATION_FAILED","Danh sách có giá trị chưa hợp lệ.");
        }
        return values == null ? List.of() : List.copyOf(values);
    }
    static ProfileAttributes defaults() {
        return new ProfileAttributes(null,null,null,null,null,null,null,null,null,null,null,null);
    }
    /** The four FK-24 logistics fields may change without asserting new professional verification. */
    boolean sameProfessionalFields(ProfileAttributes other) {
        return java.util.Objects.equals(genderSelfDeclared,other.genderSelfDeclared)
                && learningGoalsTaught.equals(other.learningGoalsTaught) && curricula.equals(other.curricula)
                && teachingStyles.equals(other.teachingStyles) && onlineTools.equals(other.onlineTools)
                && java.util.Objects.equals(availableUntil,other.availableUntil)
                && java.util.Objects.equals(maxActiveClasses,other.maxActiveClasses)
                && java.util.Objects.equals(occupation,other.occupation);
    }
    void validate(boolean submitting) {
        List<FieldProblem> errors = new ArrayList<>();
        if (!Set.of("ONLINE","IN_PERSON","BOTH").contains(teachingMode)) bad(errors,"teachingMode");
        if (baseWardCode != null && !baseWardCode.matches("[0-9]{5}")) bad(errors,"baseWardCode");
        if (travelBufferMinutes < 0 || travelBufferMinutes > 120) bad(errors,"travelBufferMinutes");
        if (genderSelfDeclared != null && !Set.of("FEMALE","MALE").contains(genderSelfDeclared)) bad(errors,"genderSelfDeclared");
        if (maxActiveClasses != null && (maxActiveClasses < 1 || maxActiveClasses > 20)) bad(errors,"maxActiveClasses");
        if (occupation != null && !Set.of("UNIVERSITY_STUDENT","SCHOOL_TEACHER","RETIRED_TEACHER","OTHER").contains(occupation)) bad(errors,"occupation");
        choices(errors,"learningGoalsTaught",learningGoalsTaught,5,Set.of("FOUNDATION","CONSOLIDATE","ADVANCED","GIFTED_EXAM","GRADE10_ENTRANCE"));
        choices(errors,"curricula",curricula,4,Set.of("KET_NOI_TRI_THUC","CHAN_TROI_SANG_TAO","CANH_DIEU","INTERNATIONAL"));
        choices(errors,"teachingStyles",teachingStyles,3,Set.of("PATIENT_EXPLAINING","PRACTICE_FOCUSED","ENCOURAGING","STRUCTURED_STRICT","INTERACTIVE"));
        choices(errors,"onlineTools",onlineTools,4,Set.of("DRAWING_TABLET","CAMERA","WHITEBOARD_APP","SCREEN_SHARING"));
        if (teachingArea != null) {
            var area=teachingArea;
            if (!Set.of("RADIUS","LIST").contains(area.kind() == null ? "" : area.kind())) bad(errors,"teachingArea.kind");
            if (area.radiusKm()!=null && (area.radiusKm()<1 || area.radiusKm()>30)) bad(errors,"teachingArea.radiusKm");
            if ("RADIUS".equals(area.kind()) && area.radiusKm()==null) bad(errors,"teachingArea.radiusKm");
            if ("LIST".equals(area.kind()) && area.divisionCodes().isEmpty()) bad(errors,"teachingArea.divisionCodes");
            if (area.divisionCodes().size()>50 || area.divisionCodes().stream().distinct().count()!=area.divisionCodes().size()
                    || area.divisionCodes().stream().anyMatch(c -> c == null || !c.matches("[0-9]{2}|[0-9]{5}"))) bad(errors,"teachingArea.divisionCodes");
        }
        if (submitting && !"ONLINE".equals(teachingMode)) {
            if (baseWardCode==null) bad(errors,"baseWardCode");
            if (teachingArea==null) bad(errors,"teachingArea");
        }
        if (!errors.isEmpty()) throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"VALIDATION_FAILED","Dữ liệu chưa hợp lệ.",errors);
    }
    private static void choices(List<FieldProblem> errors,String field,List<String> values,int max,Set<String> allowed) {
        if (values.size()>max || values.stream().distinct().count()!=values.size() || !allowed.containsAll(values)) bad(errors,field);
    }
    private static void bad(List<FieldProblem> errors,String field) {
        errors.add(new FieldProblem(field,"Giá trị chưa hợp lệ hoặc còn thiếu. Vui lòng kiểm tra lại."));
    }
    static ProfileAttributes read(ResultSet rs) throws SQLException {
        String kind=rs.getString("teaching_area_kind");
        return new ProfileAttributes(rs.getString("teaching_mode"),rs.getString("base_ward_code"),
                kind==null ? null : new TeachingArea(kind,rs.getObject("radius_km",Integer.class),strings(rs,"teaching_division_codes")),
                rs.getInt("travel_buffer_minutes"),rs.getString("gender_self_declared"),strings(rs,"learning_goals_taught"),
                strings(rs,"curricula"),strings(rs,"teaching_styles"),strings(rs,"online_tools"),rs.getObject("available_until",LocalDate.class),
                rs.getObject("max_active_classes",Integer.class),rs.getString("occupation"));
    }
    static List<String> strings(ResultSet rs,String column) throws SQLException {
        return List.copyOf(Arrays.asList((String[])rs.getArray(column).getArray()));
    }
}
