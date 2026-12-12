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
 * The tutor uploads material bytes to the backend (Issue #326, Đính 04/12/2026: like #159): one PUT per
 * reserved version, only PDF or DOCX, with an Idempotency-Key (INV-20), answering with the version and never
 * a public URL. The 60 s ticket is checked when the PUT arrives (Đính, 09/12/2026).
 */
class MaterialContentContractTest {

    private static final String PATH = "/api/v1/material-versions/5f0c2b9e-2a51-4a8e-9a43-6d1f0c2b9e10/content";
    private static final String UPLOADING = """
            {"id":"5f0c2b9e-2a51-4a8e-9a43-6d1f0c2b9e10","classId":"6a1d3c0f-3b62-4b9f-8b54-7e2a1d3c0f21",
             "materialId":"7b2e4d1a-4c73-4ca0-9c65-8f3b2e4d1a32","version":1,"revision":1,"accessEpoch":1,
             "title":"Bài 1","state":"UPLOADING",
             "capabilities":{"viewOriginal":false,"downloadOriginal":false,"useAi":false,"readDerivative":false},
             "failureCode":null,"mediaType":"application/pdf","pageCount":null,"segmentCount":null,"lowTextPages":[]}""";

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
            response.setHeader("ETag", "\"1\"");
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
    private static Map<String, Object> operation() throws IOException {
        var paths = (Map<String, Object>) yaml().get("paths");
        var path = (Map<String, Object>) paths.get("/material-versions/{materialVersionId}/content");
        return (Map<String, Object>) path.get("put");
    }

    private static String description() throws IOException {
        return ((String) operation().get("description")).replaceAll("\\s+", " ");
    }

    @Test
    void stored_bytes_answer_with_the_version_still_uploading() throws IOException {
        assertThat(check(200, "application/json", UPLOADING)).isEmpty();
    }

    @Test
    void the_answer_never_carries_a_url_or_the_object_key() throws IOException {
        assertThat(check(200, "application/json",
                UPLOADING.replace("\"failureCode\":null", "\"failureCode\":null,\"url\":\"https://files.invalid/m/1\"")))
                .isNotEmpty();
        assertThat(check(200, "application/json",
                UPLOADING.replace("\"failureCode\":null", "\"failureCode\":null,\"objectKey\":\"materials/1\"")))
                .isNotEmpty();
    }

    @Test
    void an_expired_or_closed_upload_is_a_conflict() throws IOException {
        assertThat(check(409, "application/problem+json", problem(409, "MATERIAL_UPLOAD_EXPIRED"))).isEmpty();
        assertThat(check(409, "application/problem+json", problem(409, "MATERIAL_UPLOAD_CLOSED"))).isEmpty();
        assertThat(check(422, "application/problem+json", problem(422, "VALIDATION_FAILED"))).isEmpty();
        assertThat(check(404, "application/problem+json", problem(404, "ACCESS_UNAVAILABLE"))).isEmpty();
    }

    @Test
    void there_is_no_version_precondition() throws IOException {
        assertThat(check(412, "application/problem+json", problem(412, "VERSION_CONFLICT"))).isNotEmpty();
        assertThat(check(428, "application/problem+json", problem(428, "PRECONDITION_REQUIRED"))).isNotEmpty();
    }

    @Test
    @SuppressWarnings("unchecked")
    void the_upload_needs_an_idempotency_key_and_the_declared_hash() throws IOException {
        var parameters = (List<Map<String, Object>>) operation().get("parameters");
        assertThat(parameters).extracting(p -> p.get("$ref"))
                .contains("#/components/parameters/IdempotencyKey");
        assertThat(parameters).filteredOn(p -> "x-content-sha256".equals(p.get("name")))
                .singleElement()
                .satisfies(p -> {
                    assertThat(p.get("in")).isEqualTo("header");
                    assertThat(p.get("required")).isEqualTo(true);
                });
    }

    @Test
    @SuppressWarnings("unchecked")
    void storing_bytes_keeps_the_revision_and_answers_with_its_etag() throws IOException {
        // Review on #350: completeMaterialUpload needs If-Match, so the PUT must say which revision to send.
        var ok = (Map<String, Object>) ((Map<String, Object>) operation().get("responses")).get("200");
        assertThat(((Map<String, Object>) ok.get("headers")).keySet()).contains("ETag");
        assertThat(description()).contains("Storing the bytes does not change the version revision");
    }

    @Test
    @SuppressWarnings("unchecked")
    void completing_does_not_check_the_ticket_and_cleanup_waits_fifteen_minutes() throws IOException {
        var paths = (Map<String, Object>) yaml().get("paths");
        var complete = (Map<String, Object>) ((Map<String, Object>) paths
                .get("/material-versions/{materialVersionId}/complete-upload")).get("post");
        assertThat(((String) complete.get("description")).replaceAll("\\s+", " "))
                .contains("Does not check expiresAt")
                .contains("only when it is still UPLOADING 15 minutes after expiresAt");
    }

    @Test
    void the_ticket_is_checked_when_the_request_arrives() throws IOException {
        assertThat(description())
                .contains("the request must arrive before expiresAt (at most 60 s after createMaterialUpload, F04)")
                .contains("A body that started in time is not cut off when the ticket expires during the transfer");
    }

    @Test
    void the_receipt_fingerprint_names_the_version_and_the_bytes() throws IOException {
        // Same lesson as #163: one key and one file sent to two versions must not replay the first version.
        assertThat(description()).contains("the receipt payload is {materialVersionId, bodySha256}")
                .contains("same key with another materialVersionId or other bytes is 409");
    }

    @Test
    void the_body_must_hash_to_the_declared_sha256() throws IOException {
        // Same lesson as #163: a PUT racing completeMaterialUpload must not swap checked bytes for unchecked ones.
        assertThat(description()).contains("the SHA-256 of the body must equal the sha256 declared by"
                + " createMaterialUpload, else 422 VALIDATION_FAILED");
    }

    @Test
    @SuppressWarnings("unchecked")
    void the_session_goes_only_to_an_upload_url_on_the_api_origin() throws IOException {
        var schemas = (Map<String, Object>) ((Map<String, Object>) yaml().get("components")).get("schemas");
        var ticket = (Map<String, Object>) schemas.get("UploadTicket");
        var uploadUrl = (Map<String, Object>) ((Map<String, Object>) ticket.get("properties")).get("uploadUrl");
        String description = ((String) uploadUrl.get("description")).replaceAll("\\s+", " ");
        assertThat(description)
                .contains("In R0 it is uploadMaterialContent on this API")
                .contains("only when uploadUrl has the same origin as the API")
                .contains("must never receive the session credentials");
    }

    @Test
    @SuppressWarnings("unchecked")
    void only_pdf_and_docx_bytes_are_accepted() throws IOException {
        var body = (Map<String, Object>) operation().get("requestBody");
        assertThat(body.get("required")).isEqualTo(true);
        assertThat(((Map<String, Object>) body.get("content")).keySet()).containsExactlyInAnyOrder(
                "application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    }
}
