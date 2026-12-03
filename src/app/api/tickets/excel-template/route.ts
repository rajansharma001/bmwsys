import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireAuth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import {
  BankAccountModel,
  LocationModel,
  StaffModel,
} from "@/models";

const PAYMENT_STATUSES = ["Paid", "Pending", "Partially Paid", "Refund"];
const PAYMENT_METHODS = ["Cash", "Bank Transfer", "QR Payment", "eSewa"];

const COLUMNS = [
  { header: "Date of Booking", key: "dateOfBooking", width: 16 },
  { header: "Ticket Number", key: "ticketNumber", width: 18 },
  { header: "Passenger Name", key: "customerName", width: 22 },
  { header: "From", key: "fromLocation", width: 18 },
  { header: "To", key: "toLocation", width: 18 },
  { header: "Rate", key: "rate", width: 13 },
  { header: "Payment Status", key: "paymentStatus", width: 16 },
  { header: "Paid Amount", key: "paidAmount", width: 14 },
  { header: "Payment Method", key: "paymentMethod", width: 16 },
  { header: "Bank / eSewa", key: "bankAccountName", width: 24 },
  { header: "Who Booked", key: "whoBooked", width: 18 },
  { header: "Who Received", key: "whoReceivedPayment", width: 18 },
  { header: "Contact Number", key: "contactNumber", width: 16 },
  { header: "Paying Name", key: "payingName", width: 20 },
  { header: "Payment Date", key: "dateOfPayment", width: 15 },
  { header: "Remarks", key: "remarks", width: 24 },
];

export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    await connectDB();

    const mode =
      request.nextUrl.searchParams.get("mode") === "blank" ? "blank" : "sample";
    const dateParam = request.nextUrl.searchParams.get("date");
    const todayIso =
      dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
        ? dateParam
        : new Date().toISOString().slice(0, 10);

    const [locationsDocs, staffDocs, bankDocs] = await Promise.all([
      LocationModel.find({ isActive: true }).sort({ name: 1 }).lean(),
      StaffModel.find({ isActive: true }).sort({ name: 1 }).lean(),
      BankAccountModel.find({ isActive: true })
        .sort({ isDefault: -1, createdAt: 1 })
        .lean(),
    ]);

    const locations = locationsDocs
      .map((l) => l.name.trim())
      .filter((n) => n.length > 0);
    const staff = staffDocs
      .map((s) => s.name.trim())
      .filter((n) => n.length > 0 && n.toLowerCase() !== "admin");
    const banks = bankDocs
      .map((b) => b.name.trim())
      .filter((n) => n.length > 0);

    const wb = new ExcelJS.Workbook();
    wb.creator = "Best Mid-West Tours & Travels";
    wb.created = new Date();

    // ==================== SHEET 1: TICKET ENTRY ====================
    const ws = wb.addWorksheet("Ticket Entry", {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    ws.columns = COLUMNS;

    // Style header row
    const headerRow = ws.getRow(1);
    headerRow.height = 28;
    headerRow.eachCell((cell, colNumber) => {
      const isRequired = [2, 3, 4, 5, 6, 11].includes(colNumber);
      cell.font = {
        bold: true,
        size: 11,
        color: { argb: "FFFFFFFF" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: isRequired ? "FF0F2547" : "FF1E3A6D" },
      };
      cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
      cell.border = {
        top: { style: "thin", color: { argb: "FF0A1830" } },
        bottom: { style: "medium", color: { argb: "FF0A1830" } },
        left: { style: "thin", color: { argb: "FF2C4A7E" } },
        right: { style: "thin", color: { argb: "FF2C4A7E" } },
      };
    });

    // ==================== SHEET 2: DROPDOWN LISTS ====================
    const listsSheet = wb.addWorksheet("Lists");
    listsSheet.columns = [
      { header: "Destinations (From / To)", key: "loc", width: 26 },
      { header: "Staff Members", key: "staff", width: 24 },
      { header: "Payment Status", key: "status", width: 18 },
      { header: "Payment Method", key: "method", width: 18 },
      { header: "Bank & eSewa Accounts", key: "bank", width: 30 },
    ];

    const listHeader = listsSheet.getRow(1);
    listHeader.height = 24;
    listHeader.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10.5 };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF1A63E0" },
      };
      cell.alignment = { vertical: "middle", horizontal: "left" };
    });

    const maxListRows = Math.max(
      locations.length,
      staff.length,
      PAYMENT_STATUSES.length,
      PAYMENT_METHODS.length,
      banks.length,
      1
    );

    for (let i = 0; i < maxListRows; i++) {
      listsSheet.addRow({
        loc: locations[i] ?? "",
        staff: staff[i] ?? "",
        status: PAYMENT_STATUSES[i] ?? "",
        method: PAYMENT_METHODS[i] ?? "",
        bank: banks[i] ?? "",
      });
    }

    // Open-ended ranges allow users to also add extra entries in the Lists sheet if needed
    const locEndRow = Math.max(locations.length + 1, 25);
    const staffEndRow = Math.max(staff.length + 1, 25);
    const bankEndRow = Math.max(banks.length + 1, 15);

    // Optional sample rows (using live MongoDB lists when present; zero hardcoded cities)
    if (mode === "sample") {
      const dateCompact = todayIso.replace(/-/g, "");
      const loc1 = locations[0] || "";
      const loc2 = locations[1] || loc1;
      const staff1 = staff[0] || "";
      const staff2 = staff[1] || staff1;
      const defaultBankName = banks[0] || "";
      const esewaBank =
        bankDocs.find((b) => b.accountType === "eSewa")?.name || defaultBankName;

      const sampleData = [
        {
          dateOfBooking: todayIso,
          ticketNumber: `${dateCompact}01`,
          customerName: "Sample Passenger 1",
          fromLocation: loc1,
          toLocation: loc2,
          rate: 4500,
          paymentStatus: "Paid",
          paidAmount: 4500,
          paymentMethod: "Cash",
          bankAccountName: "",
          whoBooked: staff1,
          whoReceivedPayment: staff1,
          contactNumber: "9800000001",
          payingName: "Sample Passenger 1",
          dateOfPayment: todayIso,
          remarks: "Sample paid cash row (replace with real data)",
        },
        {
          dateOfBooking: todayIso,
          ticketNumber: `${dateCompact}02`,
          customerName: "Sample Passenger 2",
          fromLocation: loc2,
          toLocation: loc1,
          rate: 6000,
          paymentStatus: "Partially Paid",
          paidAmount: 3000,
          paymentMethod: "eSewa",
          bankAccountName: esewaBank,
          whoBooked: staff1,
          whoReceivedPayment: staff2,
          contactNumber: "9800000002",
          payingName: "Sample Passenger 2",
          dateOfPayment: todayIso,
          remarks: "Sample partial digital payment row",
        },
        {
          dateOfBooking: todayIso,
          ticketNumber: `${dateCompact}03`,
          customerName: "Sample Passenger 3",
          fromLocation: loc1,
          toLocation: loc2,
          rate: 5200,
          paymentStatus: "Pending",
          paidAmount: 0,
          paymentMethod: "",
          bankAccountName: "",
          whoBooked: staff1,
          whoReceivedPayment: "",
          contactNumber: "9800000003",
          payingName: "Sample Passenger 3",
          dateOfPayment: "",
          remarks: "Sample pending ticket row",
        },
      ];

      for (const s of sampleData) {
        const row = ws.addRow(s);
        row.height = 22;
        row.eachCell({ includeEmpty: true }, (cell) => {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF4F8FF" },
          };
          cell.font = { size: 10.5, color: { argb: "FF0F1F3A" } };
        });
      }
    }

    // Apply formatting & native Excel Dropdown Data Validations to rows 2..201
    const TOTAL_DATA_ROWS = 200;
    for (let r = 2; r <= TOTAL_DATA_ROWS + 1; r++) {
      // Text formats so Excel NEVER converts long ticket numbers, dates, or phones into scientific notation
      ws.getCell(`A${r}`).numFmt = "@";
      ws.getCell(`B${r}`).numFmt = "@";
      ws.getCell(`M${r}`).numFmt = "@";
      ws.getCell(`O${r}`).numFmt = "@";

      // Number formats for currency
      ws.getCell(`F${r}`).numFmt = "#,##0";
      ws.getCell(`H${r}`).numFmt = "#,##0";

      // Ticket Number validation prompt
      ws.getCell(`B${r}`).dataValidation = {
        type: "textLength",
        operator: "between",
        allowBlank: true,
        formulae: [6, 15],
        showInputMessage: true,
        promptTitle: "Ticket Number (6–15 digits)",
        prompt: "Enter 6 to 15 digits only (unique ticket number).",
        showErrorMessage: true,
        errorStyle: "warning",
        errorTitle: "Ticket Number Format",
        error: "Ticket Number should be 6 to 15 digits.",
      };

      // From Location dropdown (warning style allows selecting from list OR typing a brand-new city)
      ws.getCell(`D${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [`Lists!$A$2:$A$${locEndRow}`],
        showInputMessage: true,
        promptTitle: "From (Departure)",
        prompt: "Select a saved destination from the dropdown or type a new city.",
        showErrorMessage: true,
        errorStyle: "warning",
        errorTitle: "New Destination",
        error: "This city is not in the Destinations list yet. You can still keep it and auto-save on paste.",
      };

      // To Location dropdown
      ws.getCell(`E${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [`Lists!$A$2:$A$${locEndRow}`],
        showInputMessage: true,
        promptTitle: "To (Destination)",
        prompt: "Select a saved destination from the dropdown or type a new city.",
        showErrorMessage: true,
        errorStyle: "warning",
        errorTitle: "New Destination",
        error: "This city is not in the Destinations list yet. You can still keep it and auto-save on paste.",
      };

      // Ticket Rate > 0
      ws.getCell(`F${r}`).dataValidation = {
        type: "decimal",
        operator: "greaterThan",
        allowBlank: true,
        formulae: [0],
        showErrorMessage: true,
        errorStyle: "stop",
        errorTitle: "Invalid Rate",
        error: "Ticket Rate must be a number greater than 0.",
      };

      // Payment Status strict dropdown
      ws.getCell(`G${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: ["Lists!$C$2:$C$5"],
        showInputMessage: true,
        promptTitle: "Payment Status",
        prompt: "Choose Paid, Pending, Partially Paid, or Refund.",
        showErrorMessage: true,
        errorStyle: "stop",
        errorTitle: "Invalid Payment Status",
        error: "Please select Paid, Pending, Partially Paid, or Refund.",
      };

      // Paid Amount >= 0
      ws.getCell(`H${r}`).dataValidation = {
        type: "decimal",
        operator: "greaterThanOrEqual",
        allowBlank: true,
        formulae: [0],
        showErrorMessage: true,
        errorStyle: "stop",
        errorTitle: "Invalid Amount",
        error: "Paid / Refund Amount cannot be negative.",
      };

      // Payment Method strict dropdown
      ws.getCell(`I${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: ["Lists!$D$2:$D$5"],
        showInputMessage: true,
        promptTitle: "Payment Method",
        prompt: "Choose Cash, Bank Transfer, QR Payment, or eSewa (leave blank if Pending).",
        showErrorMessage: true,
        errorStyle: "stop",
        errorTitle: "Invalid Payment Method",
        error: "Please select Cash, Bank Transfer, QR Payment, or eSewa.",
      };

      // Bank / eSewa Account dropdown
      ws.getCell(`J${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [`Lists!$E$2:$E$${bankEndRow}`],
        showInputMessage: true,
        promptTitle: "Bank / eSewa Account",
        prompt: "Select Bank/eSewa account for non-Cash payments (leave blank for Cash or Pending).",
        showErrorMessage: true,
        errorStyle: "warning",
        errorTitle: "Bank Account",
        error: "Select one of your configured Bank or eSewa accounts.",
      };

      // Who Booked (Staff) dropdown
      ws.getCell(`K${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [`Lists!$B$2:$B$${staffEndRow}`],
        showInputMessage: true,
        promptTitle: "Who Booked (Staff)",
        prompt: "Select the staff member who booked the ticket.",
        showErrorMessage: true,
        errorStyle: "warning",
        errorTitle: "Staff Member",
        error: "Select a staff member from your Staff Directory.",
      };

      // Who Received (Staff) dropdown
      ws.getCell(`L${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [`Lists!$B$2:$B$${staffEndRow}`],
        showInputMessage: true,
        promptTitle: "Who Received Payment (Staff)",
        prompt: "Select the staff member who received payment (leave blank if Pending).",
        showErrorMessage: true,
        errorStyle: "warning",
        errorTitle: "Staff Member",
        error: "Select a staff member from your Staff Directory.",
      };
    }

    const buffer = await wb.xlsx.writeBuffer();
    const filename =
      mode === "blank"
        ? `ticket-entry-blank-${todayIso}.xlsx`
        : `ticket-entry-sample-with-dropdowns-${todayIso}.xlsx`;

    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
      },
    });
  } catch (err) {
    console.error("GET /api/tickets/excel-template error:", err);
    return NextResponse.json(
      { error: "Failed to generate Excel workbook." },
      { status: 500 }
    );
  }
}
