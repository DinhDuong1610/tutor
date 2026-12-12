package com.tutorbridge.platform.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * The worker's own door, {@code /internal/v1} (contracts/internal-openapi.yaml, serviceAuth). It is
 * checked before the user chain and shares nothing with it: no session, no cookie, no CSRF. Spring keeps
 * only the lowercase hex SHA-256 of each valid token (TB_INTERNAL_TOKEN_HASHES, two during rotation).
 * No hash configured means every request is a 401, never an open door.
 */
@Configuration(proxyBeanMethods = false)
class InternalSecurityConfig {

    static final String PATH = "/internal/v1/**";
    static final String SERVICE_ROLE = "ROLE_INTERNAL_SERVICE";
    private static final Pattern HASH = Pattern.compile("[0-9a-f]{64}");

    @Bean
    @Order(1)
    SecurityFilterChain internal(HttpSecurity http, ProblemWriter problems,
            @Value("${tutorbridge.internal.token-hashes:}") List<String> tokenHashes) throws Exception {
        List<byte[]> hashes = parse(tokenHashes);
        http
                .securityMatcher(PATH)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .requestCache(c -> c.disable())
                .formLogin(f -> f.disable())
                .httpBasic(b -> b.disable())
                .logout(l -> l.disable())
                .csrf(c -> c.disable())
                .headers(h -> h.cacheControl(c -> c.disable()))
                .addFilterBefore(new ServiceTokenFilter(hashes), AnonymousAuthenticationFilter.class)
                .exceptionHandling(e -> e
                        .authenticationEntryPoint((request, response, failure) -> problems.write(response,
                                HttpStatus.UNAUTHORIZED.value(), "SERVICE_AUTHENTICATION_REQUIRED",
                                "Service token missing or not accepted."))
                        .accessDeniedHandler((request, response, denied) -> problems.write(response,
                                HttpStatus.FORBIDDEN.value(), "ACCESS_DENIED", "Service access denied.")))
                .authorizeHttpRequests(a -> a.anyRequest().hasAuthority(SERVICE_ROLE));
        return http.build();
    }

    static List<byte[]> parse(List<String> configured) {
        return configured.stream()
                .map(h -> h.strip().toLowerCase(Locale.ROOT))
                .filter(h -> !h.isEmpty())
                .map(h -> {
                    if (!HASH.matcher(h).matches()) {
                        throw new IllegalStateException(
                                "tutorbridge.internal.token-hashes must be lowercase hex SHA-256 values");
                    }
                    return HexFormat.of().parseHex(h);
                })
                .toList();
    }

    static byte[] sha256(String token) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    /** Accepts a bearer token whose SHA-256 equals one configured hash; compares in constant time. */
    static final class ServiceTokenFilter extends OncePerRequestFilter {

        private final List<byte[]> hashes;

        ServiceTokenFilter(List<byte[]> hashes) {
            this.hashes = hashes;
        }

        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                throws ServletException, IOException {
            SecurityConfig.bearerToken(request).ifPresent(token -> {
                byte[] seen = sha256(token);
                boolean accepted = false;
                for (byte[] hash : hashes) {
                    accepted |= MessageDigest.isEqual(seen, hash);
                }
                if (accepted) {
                    SecurityContextHolder.getContext().setAuthentication(new ServiceAuthentication());
                }
            });
            chain.doFilter(request, response);
        }
    }

    static final class ServiceAuthentication extends AbstractAuthenticationToken {

        ServiceAuthentication() {
            super(AuthorityUtils.createAuthorityList(SERVICE_ROLE));
            setAuthenticated(true);
        }

        @Override
        public Object getCredentials() {
            return "";
        }

        @Override
        public Object getPrincipal() {
            return "ai-worker";
        }
    }
}
