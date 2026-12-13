package com.tutorbridge.privacy.web;

import com.tutorbridge.privacy.internal.ErasureRestoreGate;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.web.filter.OncePerRequestFilter;

public class ErasureRestoreFilter extends OncePerRequestFilter {
    private final ErasureRestoreGate gate;
    public ErasureRestoreFilter(ErasureRestoreGate gate) { this.gate=gate; }
    @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String path=request.getRequestURI().substring(request.getContextPath().length());
        if (gate.ready() || path.equals("/actuator/health") || path.startsWith("/actuator/health/")) {
            chain.doFilter(request,response); return;
        }
        response.setStatus(503);
        response.setCharacterEncoding(java.nio.charset.StandardCharsets.UTF_8);
        response.setContentType("application/problem+json");
        response.setHeader("Cache-Control","private, no-store");
        response.getWriter().write("{\"type\":\"about:blank\",\"title\":\"Dịch vụ tạm chưa sẵn sàng\",\"status\":503,"
                +"\"code\":\"ERASURE_RESTORE_PENDING\",\"detail\":\"Đang kiểm tra dữ liệu sau khôi phục.\","
                +"\"traceId\":\""+com.tutorbridge.platform.api.TraceContext.current()+"\"}");
    }
}
