package com.tutorbridge.classes.web;

import com.tutorbridge.classes.internal.MatchingRunService;
import com.tutorbridge.classes.internal.OfferService;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.Etag;
import com.tutorbridge.platform.api.IdempotencyKey;
import com.tutorbridge.platform.api.Page;
import com.tutorbridge.platform.api.Receipted;
import com.tutorbridge.platform.api.WritePrecondition;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * sendOffer, listOffers, getOffer, rejectOffer, cancelOffer (UC06, TX04, TX06, TB-18). The service checks
 * the owner and the recipient.
 */
@RestController
class OfferController {

    /** {@code Window}. */
    record WindowInput(@NotNull Instant start, @NotNull Instant end) {}

    /** {@code OfferInput}: {@code acceptUnchangedTerms} is the constant true, the parent's agreement (BR05). */
    record OfferInput(@NotNull UUID needVersionId, @NotNull UUID matchingRunId, @NotNull UUID tutorId,
            @NotNull UUID profileVersionId, @NotNull UUID tutorCalendarVersionId,
            @NotNull UUID studentCalendarVersionId,
            @NotNull @Size(min = 4, max = 12) List<@NotNull @Valid WindowInput> schedule,
            @NotNull @AssertTrue Boolean acceptUnchangedTerms,
            @Pattern(regexp="ONLINE|IN_PERSON|BOTH") String teachingMode) {

        OfferService.Input input() {
            return new OfferService.Input(needVersionId, matchingRunId, tutorId, profileVersionId,
                    tutorCalendarVersionId, studentCalendarVersionId,
                    schedule.stream().map(w -> new MatchingRunService.Window(w.start(), w.end())).toList(), teachingMode);
        }
    }

    /**
     * {@code ReasonInput}: the code only. Free text was dropped from the contract (Đính, #231): before an
     * agreement it may carry contacts (BR07). A body that still sends {@code reason} is an unknown property,
     * refused as any other (422).
     */
    record ReasonInput(@NotNull @Pattern(regexp = "NOT_AVAILABLE|DECLINED|PARENT_CANCELLED|OTHER") String reasonCode) {}

    private final OfferService offers;

    OfferController(OfferService offers) {
        this.offers = offers;
    }

    @PostMapping("/api/v1/needs/{needId}/offers")
    ResponseEntity<OfferService.Offer> send(@AuthenticationPrincipal Actor actor, @PathVariable UUID needId,
            IdempotencyKey key, WritePrecondition.Expected expected, @Valid @RequestBody OfferInput input) {
        return written(HttpStatus.CREATED, offers.send(actor, needId, key, expected, input.input()));
    }

    @GetMapping("/api/v1/me/offers")
    Page<OfferService.Offer> list(@AuthenticationPrincipal Actor actor,
            @RequestParam(required = false) @Size(max = 500) String cursor,
            @RequestParam(required = false) Integer limit) {
        return offers.list(actor, cursor, limit);
    }

    @GetMapping("/api/v1/offers/{offerId}")
    ResponseEntity<OfferService.Offer> get(@AuthenticationPrincipal Actor actor, @PathVariable UUID offerId) {
        return withEtag(HttpStatus.OK, offers.get(actor, offerId));
    }

    @PostMapping("/api/v1/offers/{offerId}/reject")
    ResponseEntity<OfferService.Offer> reject(@AuthenticationPrincipal Actor actor, @PathVariable UUID offerId,
            IdempotencyKey key, WritePrecondition.Expected expected, @Valid @RequestBody ReasonInput input) {
        return respond(actor, OfferService.Response.REJECT, offerId, key, expected, input);
    }

    @PostMapping("/api/v1/offers/{offerId}/cancel")
    ResponseEntity<OfferService.Offer> cancel(@AuthenticationPrincipal Actor actor, @PathVariable UUID offerId,
            IdempotencyKey key, WritePrecondition.Expected expected, @Valid @RequestBody ReasonInput input) {
        return respond(actor, OfferService.Response.CANCEL, offerId, key, expected, input);
    }

    private ResponseEntity<OfferService.Offer> respond(Actor actor, OfferService.Response response, UUID offerId,
            IdempotencyKey key, WritePrecondition.Expected expected, ReasonInput input) {
        return written(HttpStatus.OK,
                offers.respond(actor, response, offerId, key, expected, input.reasonCode()));
    }

    private static ResponseEntity<OfferService.Offer> withEtag(HttpStatus status, OfferService.Offer offer) {
        return ResponseEntity.status(status).header(HttpHeaders.ETAG, Etag.of(offer.revision())).body(offer);
    }

    /** A write's answer: the offer with its ETag and the receipt id in X-Operation-Id (#221). */
    private static ResponseEntity<OfferService.Offer> written(HttpStatus status,
            Receipted<OfferService.Offer> written) {
        OfferService.Offer offer = written.value();
        return ResponseEntity.status(status).header(HttpHeaders.ETAG, Etag.of(offer.revision()))
                .header(Receipted.HEADER, written.operationId().toString()).body(offer);
    }
}
