# Changelog

All notable changes to QuotePilot will be documented in this file.

## [Unreleased]

### Phase 6 - Order Management
- Added SQL migration `0010_order_management.sql` with `business_order_counters`, `orders`, `order_items`, `order_status_history`, atomic `ORD-YYYY-XXXX` numbering, composite tenant FKs, `convert_quotation_to_order` transactional RPC (enforcing one order per accepted quotation), product-deletion snapshot preservation trigger, and strict RLS policies
- Added order domain types (`OrderDbStatus`, `OrderPriority`, `OrderRecord`, `OrderItemRecord`, `OrderStatusHistoryRecord`)
- Implemented order validation (`src/lib/orders/validation.ts`), calculation reuse (`src/lib/orders/calculations.ts`), customer-facing Order PDF export (`src/lib/orders/pdf.ts` excluding internal notes and using ASCII-safe `INR ` formatting), and service layer (`src/lib/orders/service.ts`)
- Built `/api/orders`, `/api/orders/[id]`, `/api/orders/[id]/status`, and `/api/quotations/[id]/convert-to-order` API routes
- Built Orders management dashboard (`/orders`), Order Detail modal with status timeline and operational editing rules, Manual Order modal, and Convert Quotation to Order modal
- Wired "Create Order" into `QuotationDetailModal`, real Order History into `CustomerDetailModal`, and real order metrics/recent orders into `Dashboard`

### Phase 5 - Quotation Builder & Professional PDF Generation
- Added SQL migration `0007_quotation_management.sql` with `quotations`, `quotation_items`, `quotation_status_history`, `business_quotation_counters`, atomic `QP-YYYY-XXXX` numbering trigger/RPC, strict RLS policies, and explicit table/function grants
- Added `0008_quotation_tenant_integrity.sql` and `0009_fix_product_delete_with_variant_snapshot.sql` for database-level composite tenant foreign keys and product-with-variant deletion snapshot preservation
- Implemented decimal-safe paise rounding, quantity-based pricing integration, item/customer/additional discount calculation, and configurable CGST+SGST / IGST calculations
- Built 4-step Quotation Builder modal, Quotation Preview, Quotations Management dashboard, Quotation Detail modal, and multi-page B2B PDF generation via `jsPDF` + `jspdf-autotable`

### Phase 4 - Customer Management & Wholesale Terms
- Added SQL migration `0006_customer_management.sql` with `customers`, `customer_activity`, `business_customer_counters`, atomic `next_customer_code` sequence generator, constraints, indexes, RLS policies, and explicit table/function grants
- Implemented Indian mobile, email, GSTIN syntax, PAN syntax, PIN code, discount, and payment terms validation and normalization
- Built Customers dashboard UI with individual/business conditional fields, billing/shipping address handling, and activity timeline

### Phase 3 - Multi-Industry Product Catalogue & Variants
- Added SQL migration `0005_product_catalogue.sql` with `products`, `product_variants`, `product_pricing_tiers`, `product-images` storage bucket, indexes, strict RLS policies, and explicit table grants
- Built Product CRUD, Variant editor, Quantity-based pricing tier editor, Product Detail view, Supabase Storage image upload, and CSV import

### Phase 2 - Supabase, Authentication & Multi-Tenant Architecture
- Added versioned SQL migrations (`0001`–`0004`) with `profiles`, `businesses`, `business_memberships`, `business_settings`, RLS, and `create_business_workspace` RPC
- Wired Supabase Auth, route protection, onboarding, and settings persistence

### Phase 1 - Project Initialization & Application Shell
- Initialized Next.js App Router project with TypeScript, Tailwind CSS, and B2B dashboard shell
