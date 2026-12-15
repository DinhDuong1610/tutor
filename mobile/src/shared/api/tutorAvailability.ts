import { useQueryClient } from "@tanstack/react-query";
import type { components } from "@tutorbridge/api-client";
import { useEffect } from "react";
import { api } from "./client";
import { useCommand } from "./command";
import { call } from "./errors";

export type TutorAvailabilityConfirmation = components["schemas"]["TutorAvailabilityConfirmation"];

/**
 * confirmTutorAvailability (CR-017 D8, UC07): confirms that the tutor's saved calendar is still
 * current, updating `confirmedAt`. Uses `Idempotency-Key` so retries on unknown outcomes are safe
 * (INV-20), and refreshes cached tutor calendar/home queries when confirmed.
 */
export function useConfirmTutorAvailability() {
  const queryClient = useQueryClient();
  const command = useCommand<void, TutorAvailabilityConfirmation>(
    (_input, key) =>
      call(
        api.POST("/me/tutor-calendar/confirmation", {
          params: { header: { "Idempotency-Key": key } },
        }),
      ),
    { commandType: "CONFIRM_TUTOR_AVAILABILITY" },
  );

  const confirmed = command.state === "confirmed";
  useEffect(() => {
    if (!confirmed) return;
    void queryClient.invalidateQueries({ queryKey: ["tutor-calendar"] });
    void queryClient.invalidateQueries({ queryKey: ["tutor-home"] });
  }, [confirmed, queryClient]);

  return command;
}
