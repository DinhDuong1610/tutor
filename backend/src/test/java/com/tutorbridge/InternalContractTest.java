package com.tutorbridge;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;

/** {@link Contract} on contracts/internal-openapi.yaml, the API of the Python worker (#327). */
class InternalContractTest {

    private static final String TASK_ID = "5f0d6c3a-8e21-4b7a-9c44-1a2b3c4d5e6f";
    private static final String VERSION_ID = "7a9e2b10-3c4d-4e5f-8a6b-0c1d2e3f4a5b";
    private static final String CLAIMED = """
            {"taskId":"%s","kind":"EXTRACTION","fencingToken":3,
             "leaseUntil":"2026-12-21T11:30:00Z","deadlineAt":"2026-12-21T11:35:00Z",
             "extraction":{"materialVersionId":"%s","mediaType":"application/pdf","sizeBytes":20480,
              "sha256":"%s","limits":{"maxPdfPages":100,"maxCharacters":200000}},"planDraft":null}"""
            .formatted(TASK_ID, VERSION_ID, "ab".repeat(32));
    private static final String PROBLEM = """
            {"type":"urn:tutorbridge:problem:STALE_FENCING","title":"Tác vụ đã được giao lại.","status":409,
             "code":"STALE_FENCING","detail":"Tác vụ đã được giao lại.","traceId":"0123456789abcdef0123456789abcdef"}""";

    private final Contract contract = Contract.load(Contract.INTERNAL_FILE, Contract.INTERNAL_PREFIX);

    private static MockHttpServletResponse response(int status, String contentType, byte[] body) throws IOException {
        var response = new MockHttpServletResponse();
        response.setStatus(status);
        if (contentType != null) {
            response.setContentType(contentType);
        }
        if (body != null) {
            response.getOutputStream().write(body);
        }
        return response;
    }

    private List<String> check(String method, String path, int status, String contentType, String body)
            throws IOException {
        return contract.violations(method, path, response(status, contentType,
                body == null ? null : body.getBytes(StandardCharsets.UTF_8)));
    }

    @Test
    void a_claim_that_follows_the_contract_passes() throws IOException {
        assertThat(check("POST", "/internal/v1/tasks/claim", 200, "application/json", CLAIMED)).isEmpty();
        assertThat(check("POST", "/internal/v1/tasks/claim", 204, null, null)).isEmpty();
    }

    /** INV-48: the claim carries identifiers and file facts only, never a title, class or family field. */
    @Test
    void a_claim_with_a_field_outside_the_schema_is_a_violation() throws IOException {
        String leaky = CLAIMED.replace("\"sizeBytes\"", "\"title\":\"Đề kiểm tra\",\"sizeBytes\"");
        // extraction is a oneOf (object or null), so the validator also reports the branches that fail.
        assertThat(check("POST", "/internal/v1/tasks/claim", 200, "application/json", leaky))
                .anySatisfy(violation -> assertThat(violation).contains("'title' is not defined"));
    }

    @Test
    void a_claim_without_its_fencing_token_is_a_violation() throws IOException {
        String noToken = CLAIMED.replace("\"fencingToken\":3,", "");
        assertThat(check("POST", "/internal/v1/tasks/claim", 200, "application/json", noToken))
                .singleElement().asString().contains("fencingToken");
    }

    @Test
    void a_stale_fencing_answer_follows_the_problem_shape() throws IOException {
        String heartbeat = "/internal/v1/tasks/" + TASK_ID + "/heartbeat";
        assertThat(check("POST", heartbeat, 409, "application/problem+json", PROBLEM)).isEmpty();
        assertThat(check("POST", heartbeat, 409, "application/problem+json",
                PROBLEM.replace(",\"traceId\":\"0123456789abcdef0123456789abcdef\"", "")))
                .singleElement().asString().contains("traceId");
    }

    @Test
    void the_task_file_is_declared_bytes_of_a_pdf_or_docx() throws IOException {
        String file = "/internal/v1/tasks/" + TASK_ID + "/file";
        byte[] pdf = "%PDF-1.7".getBytes(StandardCharsets.US_ASCII);
        assertThat(contract.violations("GET", file, response(200, "application/pdf", pdf))).isEmpty();
        assertThat(contract.violations("GET", file, response(200, "text/plain", pdf)))
                .singleElement().asString().contains("does not declare content type");
    }

    /** Like the public contract (#243): an unexpected error is a typed 500 on every operation. */
    @Test
    void every_operation_declares_the_500_problem() throws IOException {
        String task = "/internal/v1/tasks/" + TASK_ID;
        for (String call : List.of("POST /internal/v1/tasks/claim", "POST " + task + "/heartbeat",
                "GET " + task + "/file", "PUT " + task + "/extraction", "PUT " + task + "/failure")) {
            String[] parts = call.split(" ");
            assertThat(check(parts[0], parts[1], 500, "application/problem+json",
                    PROBLEM.replace("409", "500"))).as(call).isEmpty();
        }
    }

    @Test
    void a_public_path_is_outside_the_internal_contract() throws IOException {
        assertThat(check("GET", "/api/v1/students", 200, "application/json", "{}"))
                .singleElement().asString().contains("outside /internal/v1");
        assertThat(check("DELETE", "/internal/v1/tasks/" + TASK_ID, 204, null, null))
                .singleElement().asString().contains("No operation");
    }
}
