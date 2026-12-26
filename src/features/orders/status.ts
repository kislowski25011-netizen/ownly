export const ORDER_STATUSES = ["ordered", "shipped", "delivered", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_LABELS: Record<OrderStatus, string> = {
  ordered: "Ordered",
  shipped: "On the way",
  delivered: "Delivered",
  cancelled: "Cancelled",
};
export const isOrderStatus = (value: unknown): value is OrderStatus => ORDER_STATUSES.includes(value as OrderStatus);
