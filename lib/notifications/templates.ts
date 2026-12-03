type Kind = "receipt" | "restaurant_notification";
export const templates: Record<Kind, { subject: string; text: string }> = {
  receipt: {
    subject: "Group inquiry received",
    text: "We received your group dining inquiry. The restaurant will review it. Your reservation is not yet confirmed.",
  },
  restaurant_notification: {
    subject: "New group dining inquiry",
    text: "A new group dining inquiry is ready for review. Sign in to GroupFlow to see the details.",
  },
};
