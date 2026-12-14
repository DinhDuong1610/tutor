import { formatDateTime } from "@tutorbridge/shared";
import { Fragment } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useUnreadNotifications } from "@/features/notifications/api";
import { eventDescription, eventTitle, type InboxRole } from "@/features/notifications/eventTitle";
import { type IconName } from "@/shared/ui/Icon";
import { IconTileRow, type IconTileRowProps } from "@/shared/ui/IconTileRow";
import { colors, fonts, minTouchSize, spacing } from "@/shared/ui/theme";
import { formatInboxMeta } from "../format";
import { PaperSheet, SectionHeading, SheetDivider } from "./v2Primitives";

const LIMIT = 3;

export function notificationTileStyle(eventType: string): {
  icon: IconName;
  tileTone: IconTileRowProps["tileTone"];
} {
  if (eventType === "OFFER_SENT" || eventType === "OFFER_REJECTED" || eventType === "OFFER_CANCELLED") {
    return { icon: "mark_email_unread", tileTone: "accent" };
  }
  if (
    eventType === "CLASS_CREATED" ||
    eventType === "LESSON_LOG_PUBLISHED" ||
    eventType === "LESSON_LOG_CONFIRMATION_REMINDER" ||
    eventType === "CLASS_GOAL_EFFECTIVE"
  ) {
    return { icon: "check_circle", tileTone: "success" };
  }
  if (
    eventType.startsWith("SCHEDULE_CHANGE_") ||
    eventType === "SESSION_CANCELLED" ||
    eventType.startsWith("CLASS_GOAL_") ||
    eventType.startsWith("MATERIAL_")
  ) {
    return { icon: "event", tileTone: "info" };
  }
  if (eventType.startsWith("SUPPORT_")) {
    return { icon: "info", tileTone: "info" };
  }
  return { icon: "schedule", tileTone: "neutral" };
}

type Props = {
  role: InboxRole;
  onNotifications: () => void;
  now?: Date;
};

/**
 * PH01 "CẬP NHẬT MỚI NHẤT" block (Figma `88:28`, `screens.md` lines 25-29):
 * displays up to 3 unread notifications inside an `InboxSheet` (`IconTileRow` items + dividers),
 * without marking anything read on home.
 */
export function HomeInboxSection({ role, onNotifications, now = new Date() }: Props) {
  const unread = useUnreadNotifications(LIMIT);
  if (unread === undefined || unread.length === 0) return null;

  return (
    <View style={styles.section}>
      <SectionHeading
        label="CẬP NHẬT MỚI NHẤT"
        accessibilityLabel="Cập nhật mới nhất"
        right={{ kind: "badge", text: `${unread.length} mới`, tone: "accent" }}
      />
      <PaperSheet style={styles.sheet}>
        {unread.map((notification, index) => {
          const title = eventTitle(role, notification.eventType);
          const { icon, tileTone } = notificationTileStyle(notification.eventType);
          const subtitle = `Chưa đọc, ${formatDateTime(notification.createdAt)}`;
          return (
            <Fragment key={notification.id}>
              {index > 0 ? <SheetDivider /> : null}
              <IconTileRow
                icon={icon}
                tileTone={tileTone}
                title={title}
                subtitle={eventDescription(notification.eventType)}
                meta={formatInboxMeta(notification.createdAt, now)}
                unread
                accessibilityLabel={`${title}, ${subtitle}`}
                onPress={onNotifications}
              />
            </Fragment>
          );
        })}
        <SheetDivider />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Xem tất cả thông báo"
          onPress={onNotifications}
          style={({ pressed }) => [styles.allLinkRow, pressed && styles.allLinkPressed]}
        >
          <Text style={styles.allLinkText}>Xem tất cả thông báo ›</Text>
        </Pressable>
      </PaperSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  sheet: { paddingVertical: 6 },
  allLinkRow: {
    minHeight: minTouchSize,
    justifyContent: "center",
    paddingVertical: 6,
  },
  allLinkPressed: { opacity: 0.7 },
  allLinkText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.primary,
  },
});
