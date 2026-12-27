/**
 * Orders and products the way a person should read them outside the app. The database keeps a stand-in for an order date
 * or a price that nobody entered. Without its context it would look like a fact, so the export leaves it empty.
 */
export const exportOrder = <T extends { ordered_on: string; ordered_on_known: boolean }>(order: T) => ({
  ...order,
  ordered_on: order.ordered_on_known ? order.ordered_on : null,
});
export const exportItem = <T extends { unit_price_minor: number; price_known: boolean }>(item: T) => ({
  ...item,
  unit_price_minor: item.price_known ? item.unit_price_minor : null,
});
