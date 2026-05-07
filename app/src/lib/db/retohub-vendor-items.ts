import { getRetohubVendorClient } from "./clients";
import { loadExcludedPartnerIds } from "../vendor-exclude-partners";
import { loadProjectMappings, resolveProject } from "./retohub-api-items";
import type { SalesBreakdownItem, SalesBreakdownFilter } from "./retohub-api-items";

/**
 * Fetch retohub-vendor partner_transactions as SalesBreakdownItem[] so they
 * merge directly into the existing computeMonthlySummary pipeline.
 *
 * - Only COMPLETED status (= paid).
 * - Excludes partner IDs from config/vendor-exclude-partners.json to avoid
 *   double-counting retohub-api UID items.
 * - retohub-vendor timestamps are `timestamp without time zone` stored in
 *   UTC → double AT TIME ZONE conversion (same as gmo-gateway).
 * - GMV = amount, commission = amount (100% to platform), sellerPayout = 0.
 */
export async function fetchVendorSalesItems(
  filter?: SalesBreakdownFilter,
): Promise<SalesBreakdownItem[]> {
  const client = getRetohubVendorClient();
  const excludedIds = await loadExcludedPartnerIds();

  const mode = filter?.timeMode ?? "localbank";
  const reportDateExpr =
    mode === "utc"
      ? `DATE(pt.created_at)`
      : mode === "local"
      ? `DATE(pt.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Bangkok')`
      : `DATE((pt.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Bangkok') + INTERVAL '60 minutes')`;

  // Exclude payment_method='credit' rows: those are paid from the partner's
  // internal credit balance (no fresh money in), and were already counted when
  // the credit was originally topped up. Including them would double-count the
  // sale in the Monthly Summary.
  let sql = `
    SELECT pt.id, pt.amount, pt.status::text AS status,
           pt.partner_id, pt.product_id, pt.partner_tx_id,
           pt.created_at,
           ${reportDateExpr} AS reporting_date,
           vt.vendor,
           p.name AS partner_name
    FROM partner_transactions pt
    LEFT JOIN vendor_transactions vt ON vt.partner_transaction_id = pt.id
      AND vt.id = (SELECT MIN(vt2.id) FROM vendor_transactions vt2 WHERE vt2.partner_transaction_id = pt.id)
    LEFT JOIN partners p ON p.id = pt.partner_id
    WHERE pt.status::text = 'COMPLETED'
      AND COALESCE(LOWER(pt.payment_method::text), '') <> 'credit'
  `;
  const params: unknown[] = [];
  let paramIdx = 1;

  if (excludedIds.size > 0) {
    const idList = [...excludedIds].join(",");
    sql += ` AND pt.partner_id NOT IN (${idList})`;
  }

  if (filter?.dateRange) {
    const fromStr = filter.dateRange.from instanceof Date
      ? filter.dateRange.from.toISOString().slice(0, 10)
      : String(filter.dateRange.from);
    const toStr = filter.dateRange.to instanceof Date
      ? filter.dateRange.to.toISOString().slice(0, 10)
      : String(filter.dateRange.to);
    sql += ` AND ${reportDateExpr} >= $${paramIdx}::date AND ${reportDateExpr} <= $${paramIdx + 1}::date`;
    params.push(fromStr, toStr);
    paramIdx += 2;
  }

  if (filter?.search) {
    sql += ` AND pt.partner_tx_id ILIKE $${paramIdx}`;
    params.push(`%${filter.search}%`);
    paramIdx++;
  }

  sql += ` ORDER BY pt.created_at DESC, pt.id`;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(sql, ...params);

  const mappings = await loadProjectMappings();

  return rows.map((r): SalesBreakdownItem => {
    const amount = Number(r.amount ?? 0);
    const vendor = (r.vendor ?? "vendor").toLowerCase();
    const partnerName: string | null = r.partner_name ?? null;
    return {
      id: Number(r.id),
      type: vendor,
      category: "vendor",
      project: resolveProject(mappings, vendor, null, null, partnerName),
      baseAmount: amount,
      retoFee: 0,
      gmv: amount,
      commission: amount,
      sellerPayout: 0,
      quantity: 1,
      itemStatus: "completed",
      itemDisplayId: r.partner_tx_id ?? null,
      transactionId: Number(r.id),
      transactionDisplayId: r.partner_tx_id ?? null,
      txStatus: "completed",
      // Use negative IDs to avoid collisions with retohub-api payment IDs
      // in the payment-fee deduplication logic
      paymentId: -(Number(r.id) + 1_000_000),
      paymentDisplayId: r.partner_tx_id ?? null,
      paymentStatus: "paid",
      paymentType: null,
      paymentFee: 0,
      paymentFeeDiscount: 0,
      paidDate: r.created_at ?? null,
      createdAt: r.created_at ?? new Date(),
      reportingDate:
        r.reporting_date instanceof Date
          ? r.reporting_date.toISOString().slice(0, 10)
          : String(r.reporting_date ?? ""),
    };
  });
}
