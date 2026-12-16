package com.tutorbridge.classes.web;

import com.tutorbridge.classes.internal.AdminDivisions;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class AdminDivisionController {
    private final AdminDivisions divisions;
    AdminDivisionController(AdminDivisions divisions) { this.divisions = divisions; }

    @GetMapping("/api/v1/admin-divisions")
    AdminDivisions.DivisionPage list(
            @RequestParam(required=false) @Size(max=2) String provinceCode,
            @RequestParam(required=false) @Size(max=500) String cursor,
            @RequestParam(required=false) Integer limit,
            @RequestParam(required=false) java.util.List<String> codes) {
        return divisions.list(provinceCode, cursor, limit, codes);
    }
}
