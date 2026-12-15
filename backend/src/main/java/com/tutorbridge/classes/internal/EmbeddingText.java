package com.tutorbridge.classes.internal;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.text.Normalizer;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/** The sole text/hash builder for enqueue, schedule, input and commit-time freshness checks (K14). */
final class EmbeddingText {
    record Content(String text, String sha) {}
    private static final Pattern EMAIL = Pattern.compile("[\\p{L}\\p{N}._%+\\-]+@[\\p{L}\\p{N}.\\-]+\\.[\\p{L}]{2,}");
    private static final Pattern PHONE = Pattern.compile("(?<!\\p{N})\\+?\\d(?:[\\s().-]*\\d){8,14}(?!\\p{N})");
    private static final List<Pattern> HEALTH = keywords();

    private EmbeddingText() {}

    static Content build(String kind, String raw, List<String> names) {
        String text = Normalizer.normalize(raw, Normalizer.Form.NFC);
        text = EMAIL.matcher(text).replaceAll(" ");
        text = PHONE.matcher(text).replaceAll(" ");
        // Remove entire health sentences first, so deleting a name cannot hide a keyword.
        // Preserve separators until names are removed: names themselves may contain a period.
        text = Pattern.compile("[^.!?;\\r\\n]+[.!?;\\r\\n]*").matcher(text).replaceAll(match ->
                HEALTH.stream().anyMatch(p -> p.matcher(match.group()).find()) ? " " : java.util.regex.Matcher.quoteReplacement(match.group()));
        for (String name : names.stream().filter(n -> n != null && !n.isBlank())
                .sorted(Comparator.comparingInt(String::length).reversed()).toList()) {
            String normalized = Normalizer.normalize(name.strip(), Normalizer.Form.NFC);
            // Word boundaries avoid deleting the syllable 'An' inside unrelated words.
            String namePattern = String.join("(?U)\\s+", List.of(normalized.split("(?U)\\s+")).stream().map(Pattern::quote).toList());
            text = Pattern.compile("(?<![\\p{L}\\p{N}])" + namePattern
                    + "(?![\\p{L}\\p{N}])", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE)
                    .matcher(text).replaceAll(" ");
        }
        text = EMAIL.matcher(text).replaceAll(" ");
        text = PHONE.matcher(text).replaceAll(" ");
        text = text.replaceAll("[.!?;\\r\\n]+", " ");
        text = (kind.equals("NEED_VERSION") ? "query: " : "passage: ")
                + text.replaceAll("(?U)\\s+", " ").strip();
        if (text.codePointCount(0, text.length()) > 8000) text = text.substring(0, text.offsetByCodePoints(0, 8000));
        return new Content(text, sha(text));
    }

    static String sha(String text) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) { throw new IllegalStateException(ex); }
    }

    private static List<Pattern> keywords() {
        try (var stream = EmbeddingText.class.getResourceAsStream("/embedding-health-keywords.txt")) {
            if (stream == null) throw new IllegalStateException("Missing embedding health keywords");
            try (var reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                return reader.lines().map(String::strip).filter(s -> !s.isEmpty() && !s.startsWith("#"))
                        .map(s -> Pattern.compile("(?<!\\p{L})" + Pattern.quote(s.toLowerCase(Locale.ROOT))
                                + "(?!\\p{L})", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE)).toList();
            }
        } catch (IOException ex) { throw new UncheckedIOException(ex); }
    }
}
