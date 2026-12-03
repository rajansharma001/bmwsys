# Best Mid-West Tours & Travels — Ticket Sales, Bank & Daily Cash Ledger

Full-stack **Next.js (App Router, TypeScript, Vanilla CSS) + MongoDB Atlas** accounting and operations desk for **Best Mid-West Tours & Travels Pvt. Ltd**.

## Core Modules

- **Ticket Management (`/tickets`)**: 6–15 digit unique ticket numbers, `Paid` / `Pending` / `Partially Paid` / `Refund` statuses, native `<select>` dropdowns backed by a multi-staff MongoDB directory (`Manage Staff` + inline `+ Add Staff`), printable receipts, and CSV export.
- **Payment & Refund Management (`/payments`)**: Collect pending/partial balances (posting only the newly received delta) and process refunds (auto-posting `Customer Refund` Cash Out / Bank Withdrawal vouchers).
- **Accounting Ledger (`/transactions`)**: Double-column **Dr. (In) / Cr. (Out) / Running Balance** ledger with sequential `VCH-XXXX` vouchers for Cash Counter, Bank & eSewa, and Combined Daybook with contra `Cash to Bank Transfer` (zero double-counting).
- **Bank, eSewa & System Balances (`/balances`)**: Default **Muktinath Bikas Bank Ltd.** + add extra Banks, **eSewa**, **Khalti**, or wallets, plus a strictly separate **Daily Manual System Balance** with permanent Edit History and SVG trend chart.
- **Daily Opening / Closing Cash (`/daily-cash`)**: Single office counter cash book, automatic Opening Cash carry-forward, physical cash count variance alerts (`Balanced` / `Short` / `Excess`), and inline Cash In/Out vouchers.
- **Reports, Audit Trail & Backup (`/reports`)**: Daily (printable PDF), Monthly, Route Sales, Employee-wise Collection, Audit Log, and MongoDB JSON Backup Export/Restore.
- **Security**: Single Admin login (`bcryptjs` cost 12, HS256 JWT `HttpOnly` cookie, brute-force rate limiting, Zod validation, and Mongoose filter sanitization).

## Local Setup Instructions

### 1. Prerequisites
- **Node.js 20+** (recommended: Node.js 22)
- **MongoDB Atlas** cluster (or local MongoDB instance)

### 2. Install Dependencies
```bash
cd ticket-sales-app
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your credentials:
```bash
cp .env.example .env.local
```

Update `.env.local`:
```env
MONGODB_URI="mongodb+srv://<username>:<password>@<cluster>.mongodb.net/bmwt_tickets?retryWrites=true&w=majority&appName=BestMidWest"
JWT_SECRET="replace-with-a-64-char-random-hex-secret"
```

> Generate a secure `JWT_SECRET` with: `openssl rand -hex 32`
> All user credentials (email + bcrypt password hashes) are stored exclusively in MongoDB (`bmwt_tickets.users`), never in environment variables or frontend code.

### 4. Run Locally
Development mode:
```bash
npm run dev
```

Production build & run:
```bash
npm run build
npm run start
```

Open the app in your browser on port `3000` and sign in with your configured Admin email and password.

## Push to GitHub from Your Computer
If you downloaded this archive locally and want to push to GitHub:
```bash
git init -b main
git add .
git commit -m "feat: Best Mid-West Ticket Sales, Bank/eSewa & Daily Cash Ledger"
git remote add origin https://github.com/rajansharma001/bmwsys.git
git push -u origin main
```
