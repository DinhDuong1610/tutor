package com.tutorbridge.classes.internal;

import static org.assertj.core.api.Assertions.assertThat;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import org.junit.jupiter.api.Test;

class EmbeddingTextTest {
    @Test void K14_hash_is_sha256_of_exact_prefixed_filtered_utf8_text() throws Exception {
        var content = EmbeddingText.build("NEED_VERSION", "  Củng cố đại số\nLuyện phương trình. ", List.of());
        assertThat(content.text()).isEqualTo("query: Củng cố đại số Luyện phương trình");
        assertThat(content.sha()).isEqualTo(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest(content.text().getBytes(StandardCharsets.UTF_8))));
        assertThat(EmbeddingText.build("TUTOR_PROFILE", "Đại số", List.of()).text()).isEqualTo("passage: Đại số");
    }

    @Test void K15_removes_family_names_contact_and_whole_health_sentences() {
        var content = EmbeddingText.build("NEED_VERSION", "NGUYỄN MINH AN cần luyện đại số với Lê Thu Hà. "
                + "Email phuhuynh@example.test; gọi +84 (912) 345 678 hoặc 0901.234.567. "
                + "Con có chẩn đoán ADHD cần theo dõi. Muốn nắm phương trình.", List.of("Nguyễn Minh An", "Lê Thu Hà"));
        assertThat(content.text()).contains("luyện đại số", "Muốn nắm phương trình")
                .doesNotContain("NGUYỄN", "MINH AN", "Lê Thu Hà", "example", "phuhuynh", "84", "912", "0901", "chẩn đoán", "ADHD", "theo dõi");
    }

    @Test void K15_every_resource_keyword_removes_its_sentence_and_retains_other_sentences() throws Exception {
        try (var stream = getClass().getResourceAsStream("/embedding-health-keywords.txt")) {
            var keywords = new String(stream.readAllBytes(), StandardCharsets.UTF_8).lines()
                    .map(String::strip).filter(s -> !s.isEmpty() && !s.startsWith("#")).toList();
            assertThat(keywords).isNotEmpty();
            for (String keyword : keywords) {
                assertThat(EmbeddingText.build("NEED_VERSION", "Nội dung " + keyword.toUpperCase(java.util.Locale.ROOT)
                        + " nhạy cảm. Học đại số.", List.of()).text()).isEqualTo("query: Học đại số");
            }
        }
    }

    @Test void K15_normalizes_unicode_and_limits_codepoints_without_cutting_surrogates() {
        var nfd = java.text.Normalizer.normalize("Nguyễn Minh An", java.text.Normalizer.Form.NFD);
        assertThat(EmbeddingText.build("NEED_VERSION", nfd + " cần học đại số", List.of("Nguyễn Minh An")).text())
                .isEqualTo("query: cần học đại số");
        var text = EmbeddingText.build("TUTOR_PROFILE", "𝑥".repeat(9000), List.of()).text();
        assertThat(text.codePointCount(0, text.length())).isEqualTo(8000);
        assertThat(Character.isHighSurrogate(text.charAt(text.length() - 1))).isFalse();
    }

    @Test void K15_names_with_periods_or_extra_whitespace_are_removed_before_sentence_separators() {
        assertThat(EmbeddingText.build("NEED_VERSION", "Nguyễn T. An học với Lê  Thu\tHà, luyện đại số.",
                List.of("Nguyễn T. An", "Lê Thu Hà")).text())
                .isEqualTo("query: học với , luyện đại số");
    }
}
