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
 * GS07 (Issue #352, Đính 09/12/2026): the owning tutor reads who may use a material version, and a version
 * says its file type, PDF pages and number of segments, so GS06 and GS07 can show them.
 */
class MaterialGrantsContractTest {

    private static final String VERSION_ID = "5f0c2b9e-2a51-4a8e-9a43-6d1f0c2b9e10";
    private static final String PATH = "/api/v1/material-versions/" + VERSION_ID + "/grants";
    private static final String PAGE = """
            {"items":[
              {"id":"9d4a6f3c-6e95-4ec2-9e87-ab5d4a6f3c54","materialVersionId":"%1$s","audience":"CLASS_MEMBERS",
               "capability":"VIEW_ORIGINAL","accessEpoch":2,"accountId":null,"expiresAt":null},
              {"id":"ae5b7a4d-7fa6-4fd3-8f98-bc6e5b7a4d65","materialVersionId":"%1$s","audience":"ACCOUNT",
               "capability":"READ_DERIVATIVE","accessEpoch":2,"accountId":"bf6c8b5e-80b7-40e4-9a09-cd7f6c8b5e76",
               "expiresAt":"2027-01-31T00:00:00Z"}],
             "nextCursor":null}""".formatted(VERSION_ID);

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
            response.setHeader("ETag", "\"3\"");
        }
        response.getOutputStream().write(body.getBytes(StandardCharsets.UTF_8));
        return contract.violations("GET", PATH, response);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> schemas() throws IOException {
        var yaml = (Map<String, Object>) new Load(LoadSettings.builder().setMaxAliasesForCollections(1000).build())
                .loadFromString(Files.readString(Contract.FILE, StandardCharsets.UTF_8));
        return (Map<String, Object>) ((Map<String, Object>) yaml.get("components")).get("schemas");
    }

    @SuppressWarnings("unchecked")
    private static String description() throws IOException {
        var yaml = (Map<String, Object>) new Load(LoadSettings.builder().setMaxAliasesForCollections(1000).build())
                .loadFromString(Files.readString(Contract.FILE, StandardCharsets.UTF_8));
        var path = (Map<String, Object>) ((Map<String, Object>) yaml.get("paths"))
                .get("/material-versions/{materialVersionId}/grants");
        return ((String) ((Map<String, Object>) path.get("get")).get("description")).replaceAll("\s+", " ");
    }

    @Test
    void the_owner_reads_the_grants_in_force() throws IOException {
        assertThat(check(200, "application/json", PAGE)).isEmpty();
        assertThat(check(200, "application/json", """
                {"items":[],"nextCursor":null}""")).isEmpty();
        assertThat(description())
                .contains("Owning tutor only")
                .contains("anyone else gets 404")
                .contains("not revoked and not expired")
                .contains("After revokeMaterial the list is empty");
    }

    @Test
    void a_grant_never_carries_the_basis_or_who_granted_it() throws IOException {
        assertThat(check(200, "application/json", PAGE.replace("\"accessEpoch\":2,\"accountId\":null",
                "\"accessEpoch\":2,\"basis\":\"Tự soạn\",\"accountId\":null"))).isNotEmpty();
        assertThat(check(200, "application/json", PAGE.replace("\"accessEpoch\":2,\"accountId\":null",
                "\"accessEpoch\":2,\"grantedBy\":\"bf6c8b5e-80b7-40e4-9a09-cd7f6c8b5e76\",\"accountId\":null")))
                .isNotEmpty();
    }

    @Test
    void someone_else_gets_not_found() throws IOException {
        assertThat(check(404, "application/problem+json", problem(404, "ACCESS_UNAVAILABLE"))).isEmpty();
    }

    @Test
    @SuppressWarnings("unchecked")
    void a_version_says_its_type_pages_and_segments() throws IOException {
        var version = (Map<String, Object>) schemas().get("MaterialVersion");
        assertThat((List<String>) version.get("required"))
                .contains("mediaType", "pageCount", "segmentCount", "lowTextPages");
        var properties = (Map<String, Object>) version.get("properties");
        assertThat((List<String>) ((Map<String, Object>) properties.get("mediaType")).get("enum"))
                .containsExactlyInAnyOrder("application/pdf",
                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
        assertThat(((String) ((Map<String, Object>) properties.get("segmentCount")).get("description"))
                .replaceAll("\s+", " ")).contains("anyone else only the usable ones");
    }
}
