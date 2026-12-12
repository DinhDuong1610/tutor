package com.tutorbridge;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.snakeyaml.engine.v2.api.Load;
import org.snakeyaml.engine.v2.api.LoadSettings;
import org.springframework.mock.web.MockHttpServletResponse;

/**
 * AC-UC10-02 (Issue #352, Đính 09/12/2026): the owning tutor marks a wrongly extracted segment as not used,
 * only while the version is in REVIEW, with If-Match on the version and an Idempotency-Key (INV-20). A marked
 * segment is never cited, is hidden from grantees, and a version with no usable segment cannot become READY.
 */
class SegmentUsabilityContractTest {

    private static final String PATH = "/api/v1/source-segments/8c3f5e2b-5d84-4db1-8d76-9a4c3f5e2b43/usability";
    private static final String SEGMENT = """
            {"id":"8c3f5e2b-5d84-4db1-8d76-9a4c3f5e2b43","materialVersionId":"5f0c2b9e-2a51-4a8e-9a43-6d1f0c2b9e10",
             "locator":"Mục 1 · Đoạn 2","text":"Bài 2. Rút gọn A.","usable":false}""";

    private final Contract contract = Contract.load(Contract.FILE);

    private static String problem(int status, String code) {
        return """
                {"type":"urn:tutorbridge:problem:%s","title":"Lỗi.","status":%d,"code":"%s","detail":"Lỗi.",
                 "traceId":"0123456789abcdef0123456789abcdef"}""".formatted(code, status, code);
    }

    private List<String> check(int status, String contentType, String body) throws IOException {
        var response = new MockHttpServletResponse();
        response.setStatus(status);
        response.setContentType(contentType);
        if (status == 200) {
            response.setHeader("X-Operation-Id", "1d4a6f3c-6e95-4ec2-9e87-ab5d4a6f3c54");
        }
        response.getOutputStream().write(body.getBytes(StandardCharsets.UTF_8));
        return contract.violations("PUT", PATH, response);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> yaml() throws IOException {
        return (Map<String, Object>) new Load(LoadSettings.builder().setMaxAliasesForCollections(1000).build())
                .loadFromString(Files.readString(Contract.FILE, StandardCharsets.UTF_8));
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> operation(String path, String method) throws IOException {
        var paths = (Map<String, Object>) yaml().get("paths");
        return (Map<String, Object>) ((Map<String, Object>) paths.get(path)).get(method);
    }

    private static String description(String path, String method) throws IOException {
        return ((String) operation(path, method).get("description")).replaceAll("\s+", " ");
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> schema(String name) throws IOException {
        var components = (Map<String, Object>) yaml().get("components");
        return (Map<String, Object>) ((Map<String, Object>) components.get("schemas")).get(name);
    }

    @Test
    void the_answer_is_the_segment_with_its_usability() throws IOException {
        assertThat(check(200, "application/json", SEGMENT)).isEmpty();
        assertThat(check(200, "application/json", SEGMENT.replace(",\"usable\":false", ""))).isNotEmpty();
    }

    @Test
    void outside_review_stale_or_unknown_is_a_problem() throws IOException {
        assertThat(check(409, "application/problem+json", problem(409, "MATERIAL_NOT_IN_REVIEW"))).isEmpty();
        assertThat(check(412, "application/problem+json", problem(412, "VERSION_CONFLICT"))).isEmpty();
        assertThat(check(428, "application/problem+json", problem(428, "PRECONDITION_REQUIRED"))).isEmpty();
        assertThat(check(404, "application/problem+json", problem(404, "ACCESS_UNAVAILABLE"))).isEmpty();
    }

    @Test
    @SuppressWarnings("unchecked")
    void the_change_needs_an_idempotency_key_and_the_version_etag() throws IOException {
        var parameters = (List<Map<String, Object>>) operation("/source-segments/{segmentId}/usability", "put")
                .get("parameters");
        assertThat(parameters).extracting(p -> p.get("$ref")).contains(
                "#/components/parameters/IdempotencyKey", "#/components/parameters/IfMatch");
        assertThat(description("/source-segments/{segmentId}/usability", "put"))
                .contains("Only while the version is REVIEW, else 409 MATERIAL_NOT_IN_REVIEW")
                .contains("If-Match is the material version ETag (its revision)")
                .contains("the receipt payload is {segmentId, usable}; same key with another segment or value is 409");
    }

    @Test
    @SuppressWarnings("unchecked")
    void the_body_is_only_the_usable_flag() throws IOException {
        var input = schema("SegmentUsabilityInput");
        assertThat(input.get("additionalProperties")).isEqualTo(false);
        assertThat((List<String>) input.get("required")).containsExactly("usable");
        assertThat(((Map<String, Object>) input.get("properties")).keySet()).containsExactly("usable");
    }

    @Test
    void grantees_never_see_a_segment_marked_not_used() throws IOException {
        assertThat(description("/material-versions/{materialVersionId}/segments", "get"))
                .contains("a grantee sees only usable segments");
        assertThat(description("/source-segments/{segmentId}", "get"))
                .contains("is 404 to anyone but the owning tutor");
    }

    @Test
    void a_marked_segment_is_never_cited() throws IOException {
        assertThat(description("/plan-versions/{planVersionId}", "patch"))
                .contains("A citation of a segment marked not used is 422 SOURCE_SEGMENT_NOT_USABLE");
        assertThat(description("/plan-versions/{planVersionId}/approve", "post"))
                .contains("A citation of a segment marked not used is 422 SOURCE_SEGMENT_NOT_USABLE");
    }

    @Test
    void manual_drafting_needs_no_use_ai() throws IOException {
        // Đính 09/12/2026 (#351 review, item B): a context for manual drafting sends nothing to AI.
        assertThat(description("/classes/{classId}/preparation-contexts", "post"))
                .contains("READ_DERIVATIVE for publication audience")
                .contains("No USE_AI needed")
                .doesNotContain("USE_AI for tutor");
        assertThat(description("/classes/{classId}/ai-jobs", "post"))
                .contains("The tutor needs USE_AI on every source of the context");
    }

    @Test
    void ready_needs_at_least_one_usable_segment() throws IOException {
        assertThat(description("/material-versions/{materialVersionId}/ready", "post"))
                .contains("Segments marked not used do not block confirmation; when no segment is usable,"
                        + " 422 NO_USABLE_SEGMENT");
    }
}
