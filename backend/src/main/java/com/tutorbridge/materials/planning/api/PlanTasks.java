package com.tutorbridge.materials.planning.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.*;

/** Internal worker routing port; HTTP authentication remains in materials.worker. */
public interface PlanTasks {
    record Subject(UUID jobId,String provider,String model,long maxCostVnd) {}
    record Claimed(UUID taskId,String kind,long fencingToken,Instant leaseUntil,Instant deadlineAt,Object extraction,Subject planDraft) {}
    record Lease(Instant leaseUntil,Instant deadlineAt) {}
    record Segment(UUID materialVersionId,UUID segmentId,String locator,String text) {}
    record Context(String sessionTopic,Integer gradeLevel,String subject,int durationMinutes,String classGoal,
            List<String> confirmedLogSummaries,List<Segment> sources) {}
    record Activity(@NotNull @Pattern(regexp="REVIEW|DISCOVERY|PRACTICE|APPLICATION|SUMMARY") String kind,
            @NotBlank @Size(max=20000) String content,@Min(0) @Max(120) int minutes,
            @NotNull @Size(min=1,max=20) List<@NotNull UUID> citedSegmentIds) {}
    record Result(@NotNull @Min(1) Long fencingToken,@NotNull @Size(max=200) String providerRequestId,
            @NotNull @Min(0) Long costVnd,@NotBlank @Size(max=200) String title,@NotBlank @Size(max=2000) String goal,
            @NotNull @Size(min=1,max=50) List<@Valid Activity> activities) {}
    record Failure(@NotNull @Min(1) Long fencingToken,
            @NotNull @Pattern(regexp="PROVIDER_ERROR|PROVIDER_TIMEOUT|SOURCE_REVOKED|INVALID_OUTPUT") String code,
            @Size(max=200) String providerRequestId,@Min(0) Long costVnd) {}
    Claimed claim(String workerId);
    boolean owns(UUID id);
    Lease heartbeat(UUID id,long token);
    Context context(UUID id,long token);
    void submit(UUID id,Result result);
    void fail(UUID id,Failure failure);
    int sweep();
}
