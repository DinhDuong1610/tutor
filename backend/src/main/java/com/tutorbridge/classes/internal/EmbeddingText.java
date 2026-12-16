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

    static Content build(com.tutorbridge.classes.api.EmbeddingsIdentity.Profile profile) {
        var parts=new java.util.ArrayList<String>();
        if (profile.text()!=null && !profile.text().isBlank()) parts.add(profile.text());
        if (!profile.learningGoalsTaught().isEmpty()) parts.add(String.join(", ",profile.learningGoalsTaught()));
        if (!profile.curricula().isEmpty()) parts.add(String.join(", ",profile.curricula()));
        if (!profile.teachingStyles().isEmpty()) parts.add(String.join(", ",profile.teachingStyles()));
        return build("TUTOR_PROFILE",String.join(". ",parts),profile.privateNames());
    }

    private static String fold(String value) {
        return Normalizer.normalize(value.toLowerCase(Locale.ROOT),Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "").replace('đ','d');
    }
    private static String namePattern(String value) {
        var result=new StringBuilder();
        for (char c:fold(value).toCharArray()) {
            result.append(switch(c) {
                case 'a' -> "[aàáảãạăằắẳẵặâầấẩẫậ]";
                case 'e' -> "[eèéẻẽẹêềếểễệ]";
                case 'i' -> "[iìíỉĩị]";
                case 'o' -> "[oòóỏõọôồốổỗộơờớởỡợ]";
                case 'u' -> "[uùúủũụưừứửữự]";
                case 'y' -> "[yỳýỷỹỵ]";
                case 'd' -> "[dđ]";
                case ' ' -> "(?U)\\s+";
                default -> Pattern.quote(String.valueOf(c));
            });
        }
        return result.toString();
    }

    static Content build(String kind, String raw, List<String> names) {
        String text = Normalizer.normalize(raw, Normalizer.Form.NFC);
        text = EMAIL.matcher(text).replaceAll(" ");
        text = PHONE.matcher(text).replaceAll(" ");
        // Remove entire health sentences first, so deleting a name cannot hide a keyword.
        // Preserve separators until names are removed: names themselves may contain a period.
        text = Pattern.compile("[^.!?;\\r\\n]+[.!?;\\r\\n]*").matcher(text).replaceAll(match ->
                HEALTH.stream().anyMatch(p -> p.matcher(match.group()).find()) ? " " : java.util.regex.Matcher.quoteReplacement(match.group()));
        var surnames=java.util.Set.of("nguyen","tran","le","pham","hoang","huynh","phan","vu","vo","dang","bui","do","ho","ngo","duong","ly");
        var privateNames=new java.util.LinkedHashSet<String>();
        names.stream().filter(n -> n!=null && !n.isBlank())
                .sorted(Comparator.comparingInt(String::length).reversed()).forEach(name -> {
                    String normalized=Normalizer.normalize(name.strip(),Normalizer.Form.NFC).replaceAll("(?U)\\s+"," ");
                    privateNames.add(normalized);
                });
        for (String name:List.copyOf(privateNames)) {
            for (String token:name.split("(?U)[\\s\\p{Pd}]+")) if (!token.isEmpty() && !surnames.contains(fold(token))) privateNames.add(token);
        }
        for (String name:privateNames) {
            text=Pattern.compile("(?<![\\p{L}\\p{N}])"+namePattern(name)+"(?![\\p{L}\\p{N}])",
                    Pattern.CASE_INSENSITIVE|Pattern.UNICODE_CASE).matcher(text).replaceAll(" ");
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
