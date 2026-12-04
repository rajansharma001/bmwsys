import { DailyCashClosingModel } from "@/models";
import { formatDDMMYYYY } from "@/lib/format";

/**
 * Checks if the cash book for a given YYYY-MM-DD date is locked.
 * Returns an error message if locked, or null if open/editable.
 */
export async function checkCashDayLocked(date: string): Promise<string | null> {
  if (!date) return null;
  const closing = await DailyCashClosingModel.findOne({ date }).lean();
  if (closing?.isLocked) {
    return `Cash book for ${formatDDMMYYYY(date)} is locked. Unlock it in Daily Cash before modifying cash entries for that date.`;
  }
  return null;
}
